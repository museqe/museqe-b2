(function(){
"use strict";

const CFG = window.APP_CONFIG || {};
const DAY = 86400000;
const $ = id => document.getElementById(id);
const IS_LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
// На локальном стенде всегда свой /api, чтобы тесты не ходили в боевой бэкенд.
const API = IS_LOCAL ? "/api" : (CFG.api || "");
const TG_LAUNCH = /tgWebAppData=/.test(location.hash);
let tg = null;

const CATS = {
  tenses: "Времена",
  verb_patterns: "Управление глаголов",
  conditionals: "Условные предложения",
  prepositions: "Предлоги",
  articles: "Артикли",
  quantifiers: "Количество: much, few, a few",
  word_order: "Порядок слов",
  vocabulary: "Выбор слова",
  other: "Другое"
};

/* ---------- local helpers ---------- */
function lsGet(k, d){ try{ const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; }catch(e){ return d; } }
function lsSet(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} }
function todayKey(){ const d = new Date(); return d.getFullYear()+"-"+(d.getMonth()+1)+"-"+d.getDate(); }
function dayTime(k){ const p = String(k || "").split("-").map(Number); return p.length === 3 ? new Date(p[0], p[1]-1, p[2]).getTime() : 0; }
function hash(s, prefix){ let h = 5381; for(let i=0;i<s.length;i++) h = ((h<<5)+h+s.charCodeAt(i))|0; return (prefix || "p")+(h>>>0).toString(36); }
function plural(n, one, few, many){
  const a = Math.abs(n) % 100, b = a % 10;
  if(a > 10 && a < 20) return many;
  if(b === 1) return one;
  if(b > 1 && b < 5) return few;
  return many;
}
function emptyProgress(){ return { cards:{}, meta:{ day:"", newToday:0, cardsToday:0, sentToday:0, freeToday:0 } }; }
function normMeta(m){
  m = m || {};
  return { day: m.day || "", newToday: +m.newToday || 0, cardsToday: +m.cardsToday || 0, sentToday: +m.sentToday || 0, freeToday: +m.freeToday || 0 };
}

let settings = Object.assign({ newPerDay: 8, sentPerDay: 5, freePerDay: 2 }, lsGet("settings", {}));
// Вопросы «Свободного ответа» лежат в questions.js; прогресс по ним — в том же progress.cards, id "q…".
const questions = (window.QUESTIONS || []).filter(x => x && x.q).map(x => ({ id: hash(x.q, "q"), q: x.q, ru: x.ru || "", topic: x.topic || "" }));
// Серии «Работа над ошибками» лежат в drills.js. Их предложения — такие же задания тренажёра (id "t…"),
// но в общую очередь не попадают: серия запускается сама, со своего экрана с правилом.
const DRILL_N = 6;
const drills = (window.DRILLS || []).filter(d => d && d.id && d.items && d.items.length).map(d => {
  const o = { id: d.id, title: d.title || d.id, rule: d.rule || [], formula: d.formula || "", mistakes: d.mistakes || [] };
  o.items = d.items.map(x => ({ id: hash(x[0], "t"), ru: x[0], en: x[1], focus: "drill:" + d.id,
    note: o.formula ? "Образец: " + o.formula : "", drill: o }));
  return o;
});
let deck = lsGet("deck", []);
let tasks = lsGet("tasks", []);
let server = lsGet("server", { stats:{}, streak:0, remindHours:"9,14,20" });
let appKey = lsGet("appKey", "");
let progress = lsGet("progress", null) || emptyProgress();
progress.cards = progress.cards || {};
progress.meta = normMeta(progress.meta);

/* ---------- merge: по каждой карточке побеждает более поздняя оценка ---------- */
function merge(a, b){
  a = a || emptyProgress(); b = b || emptyProgress();
  const out = { cards:{}, meta:{} };
  const ac = a.cards || {}, bc = b.cards || {};
  Object.keys(ac).forEach(id => { out.cards[id] = ac[id]; });
  Object.keys(bc).forEach(id => {
    const x = out.cards[id], y = bc[id];
    if(!x || (y.t || 0) > (x.t || 0)) out.cards[id] = y;
  });
  const am = normMeta(a.meta), bm = normMeta(b.meta);
  if(am.day === bm.day){
    out.meta = { day: am.day, newToday: Math.max(am.newToday, bm.newToday),
      cardsToday: Math.max(am.cardsToday, bm.cardsToday), sentToday: Math.max(am.sentToday, bm.sentToday),
      freeToday: Math.max(am.freeToday, bm.freeToday) };
  } else out.meta = dayTime(bm.day) > dayTime(am.day) ? bm : am;
  return out;
}

/* ---------- backend ---------- */
function authObj(){
  if(tg && tg.initData) return { initData: tg.initData };
  if(appKey) return { key: appKey };
  return IS_LOCAL ? { key: "dev" } : null;
}
async function api(body, ms){
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms || 30000);
  try{
    // «Простой» запрос без preflight: Apps Script не отвечает на OPTIONS.
    const r = await fetch(API, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(Object.assign({ auth: authObj() }, body)),
      redirect: "follow",
      signal: ctl.signal
    });
    return await r.json();
  } finally { clearTimeout(timer); }
}
function notice(msg, err){
  const n = $("notice");
  if(!msg){ n.classList.add("hidden"); return; }
  n.textContent = msg; n.classList.toggle("err", !!err); n.classList.remove("hidden");
}
function dayReport(){
  resetDay();
  return { key: progress.meta.day, cards: progress.meta.cardsToday, sentences: progress.meta.sentToday, done: normDone() };
}
function normDone(){
  return sentLeft() === 0 && freeLeft() === 0 && buildQueue(true).length === 0;
}

let syncing = false, dirty = false, syncTimer = null, lastSync = 0;
function saveProgress(){
  lsSet("progress", progress);
  dirty = true;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(sync, 1500);
}
async function sync(){
  clearTimeout(syncTimer);
  if(!API){ $("syncText").textContent = "Бэкенд не подключён"; notice("Не задан адрес бэкенда в config.js — работаю только с сохранённой копией.", true); return; }
  if(!authObj()){ $("syncText").textContent = "Нет ключа доступа"; notice("Откройте приложение через бота в Telegram или введите ключ доступа в настройках.", true); return; }
  if(syncing) return;
  syncing = true;
  $("syncText").textContent = "Синхронизация…";
  try{
    const res = await api({ action: "sync", progress: progress, day: dayReport() });
    if(!res || !res.ok) throw res || {};
    deck = (res.deck || []).filter(c => c.phrase).map(c => ({
      id: hash(c.phrase), phrase: c.phrase, translation: c.translation || "", situation: c.situation || "",
      example: c.example || "", topic: c.topic || "Без темы" }));
    tasks = (res.tasks || []).filter(t => t.ru && t.en).map(t => ({
      id: hash(t.ru, "t"), ru: t.ru, en: t.en, focus: t.focus || "other", note: t.note || "" }));
    server = { stats: res.stats || {}, streak: res.streak || 0, remindHours: res.remindHours || "" };
    // локальные оценки, поставленные пока шёл запрос, не теряем
    const merged = merge(res.progress, progress);
    dirty = JSON.stringify(merged.cards) !== JSON.stringify((res.progress || {}).cards || {});
    progress = merged;
    lsSet("deck", deck); lsSet("tasks", tasks); lsSet("server", server); lsSet("progress", progress);
    lastSync = Date.now();
    notice("");
    const t = new Date();
    $("syncText").textContent = "Обновлено в " + t.toLocaleTimeString("ru-RU",{hour:"2-digit",minute:"2-digit"});
    render();
  }catch(e){
    const code = e && e.error;
    $("syncText").textContent = deck.length ? "Показана сохранённая копия" : "Не удалось загрузить";
    if(code === "auth") notice(tg ? "Бэкенд не узнал этот аккаунт Telegram." : "Ключ доступа не подошёл. Проверьте его в настройках.", true);
    else if(code) notice("Ошибка бэкенда: " + (e.message || code), true);
    else if(!deck.length) notice("Нет связи с бэкендом. Проверьте интернет и нажмите «Обновить».", true);
  }
  syncing = false;
  if(dirty){ clearTimeout(syncTimer); syncTimer = setTimeout(sync, 1500); }
}
document.addEventListener("visibilitychange", () => {
  if(document.hidden){
    if(dirty && API && authObj() && navigator.sendBeacon){
      navigator.sendBeacon(API, JSON.stringify({ auth: authObj(), action: "sync", progress: progress, day: dayReport() }));
    }
  } else if(Date.now() - lastSync > 5*60000) sync();
});

/* ---------- scheduling (упрощённый SM-2, как в эталоне) ---------- */
function resetDay(){
  if(progress.meta.day !== todayKey()){ progress.meta = { day: todayKey(), newToday:0, cardsToday:0, sentToday:0, freeToday:0 }; }
}
function nextState(s, g){
  const now = Date.now();
  s = Object.assign({ i:0, e:2.3, r:0, due:0 }, s || {});
  if(g === 0){ s.e = Math.max(1.3, s.e - .2); s.i = 0; s.r = 0; s.due = now + 10*60000; }
  else if(g === 1){ s.e = Math.max(1.3, s.e - .15); s.i = s.r === 0 ? 1 : Math.max(1, Math.round(s.i*1.2)); s.r++; s.due = now + s.i*DAY; }
  else { s.i = s.r === 0 ? 1 : s.r === 1 ? 3 : Math.round(s.i * s.e); s.r++; s.e = Math.min(3, s.e + .05); s.due = now + s.i*DAY; }
  s.t = now;
  return s;
}
function label(s){
  if(!s.i) return "через 10 мин";
  if(s.i === 1) return "завтра";
  if(s.i < 5) return "через " + s.i + " дня";
  return "через " + s.i + " дн.";
}
function filtered(all){
  const t = all ? "" : $("topic").value;
  return deck.filter(c => !t || c.topic === t);
}
function buildQueue(all){
  resetDay();
  const now = Date.now(), cards = filtered(all);
  const due = cards.filter(c => progress.cards[c.id] && progress.cards[c.id].due <= now)
                   .sort((a,b) => progress.cards[a.id].due - progress.cards[b.id].due);
  const slots = Math.max(0, settings.newPerDay - progress.meta.newToday);
  const fresh = cards.filter(c => !progress.cards[c.id]).slice(0, slots);
  return due.concat(fresh);
}
function sentLeft(){ resetDay(); return Math.max(0, settings.sentPerDay - progress.meta.sentToday); }
function freeLeft(){ resetDay(); return questions.length ? Math.max(0, settings.freePerDay - progress.meta.freeToday) : 0; }
// Очередь тренажёра: до 40% просроченных (минимум одно), остальное — новые; если новых не хватает,
// добираем просроченными, затем теми, чей срок ещё не подошёл. Иначе проваленные задания
// занимают все места и новые не появляются никогда. Сессия начинается с нового и чередуется
// со старым: одно и то же проваленное предложение первым номером отбивает желание продолжать.
function pickQueue(list, n){
  const now = Date.now();
  const seen = list.filter(t => progress.cards[t.id]).sort((a,b) => progress.cards[a.id].due - progress.cards[b.id].due);
  const due = seen.filter(t => progress.cards[t.id].due <= now);
  const fresh = list.filter(t => !progress.cards[t.id]);
  const later = seen.filter(t => progress.cards[t.id].due > now);
  const k = Math.max(1, Math.floor(n * 0.4));
  const old = due.slice(0, k), pool = fresh.concat(due.slice(k), later), out = [];
  while(out.length < n && (pool.length || old.length)){
    if(pool.length) out.push(pool.shift());
    if(out.length < n && old.length) out.push(old.shift());
  }
  return out;
}
// Серия: сначала предложения, которых ещё не было, затем самые слабые.
function buildDrillQueue(d){
  const seen = d.items.filter(t => progress.cards[t.id]).sort((a,b) => {
    const x = progress.cards[a.id], y = progress.cards[b.id];
    return (x.i - y.i) || ((x.t || 0) - (y.t || 0));
  });
  return d.items.filter(t => !progress.cards[t.id]).concat(seen).slice(0, DRILL_N);
}
// Сколько предложений серии в последний раз сказаны без грубой ошибки.
function drillRight(d){ return d.items.filter(t => { const s = progress.cards[t.id]; return s && s.r > 0; }).length; }
function buildTrainQueue(){ return pickQueue(tasks, sentLeft() || settings.sentPerDay); }
function buildFreeQueue(){ return pickQueue(questions, freeLeft() || settings.freePerDay || 2); }
function leftParts(){
  const a = [], s = sentLeft(), f = freeLeft(), c = buildQueue(true).length;
  if(s) a.push(s + " " + plural(s, "предложение", "предложения", "предложений"));
  if(f) a.push(f + " " + plural(f, "свободный ответ", "свободных ответа", "свободных ответов"));
  if(c) a.push(c + " " + plural(c, "фраза", "фразы", "фраз"));
  return a.join(", ");
}

/* ---------- render ---------- */
function render(){
  const cur = $("topic").value;
  const topics = [...new Set(deck.map(c => c.topic))];
  $("topic").innerHTML = "";
  const all = document.createElement("option"); all.value = ""; all.textContent = "Все темы"; $("topic").appendChild(all);
  topics.forEach(t => { const o = document.createElement("option"); o.value = t; o.textContent = t; $("topic").appendChild(o); });
  if(topics.includes(cur)) $("topic").value = cur;
  updateStats();
}
function updateStats(){
  const cards = filtered();
  let n=0, l=0, k=0;
  cards.forEach(c => { const s = progress.cards[c.id]; if(!s) n++; else if(s.i >= 21) k++; else l++; });
  const q = buildQueue().length;
  $("dueBig").textContent = q;
  $("dueText").textContent = plural(q, "фраза", "фразы", "фраз") + " на сегодня";
  $("sNew").textContent = n; $("sLearning").textContent = l; $("sKnown").textContent = k;
  $("start").disabled = q === 0;
  $("start").textContent = q ? "Начать" : "Всё повторено";

  const done = progress.meta.sentToday, left = sentLeft();
  $("sentDone").textContent = done;
  $("sentGoal").textContent = settings.sentPerDay;
  $("sentText").textContent = plural(done, "предложение", "предложения", "предложений") + " сегодня";
  $("startTrain").disabled = !tasks.length;
  $("startTrain").textContent = !tasks.length ? "Нет заданий" : left ? "Строить предложения" : "Ещё " + settings.sentPerDay;
  $("startTrain").classList.toggle("alt", !left && !!tasks.length);

  $("drillBlock").classList.toggle("hidden", !drills.length);
  $("drills").innerHTML = "";
  drills.forEach(d => {
    const li = document.createElement("li"), b = document.createElement("button");
    const a = document.createElement("span"), n2 = document.createElement("span");
    const right = drillRight(d);
    a.textContent = d.title; n2.textContent = "верно " + right + " из " + d.items.length;
    b.classList.toggle("ok", right === d.items.length);
    b.appendChild(a); b.appendChild(n2); b.onclick = () => openLesson(d);
    li.appendChild(b); $("drills").appendChild(li);
  });

  const fDone = progress.meta.freeToday, fLeft = freeLeft();
  $("freeBlock").classList.toggle("hidden", !questions.length);
  $("freeDone").textContent = fDone;
  $("freeGoal").textContent = settings.freePerDay;
  $("freeText").textContent = plural(fDone, "ответ", "ответа", "ответов") + " сегодня";
  $("startFree").textContent = fLeft ? "Отвечать на вопросы" : "Ещё вопрос";
  $("startFree").classList.toggle("alt", !fLeft);

  const st = $("streak"); st.textContent = "";
  const b = document.createElement("b");
  const streak = server.streak || 0;
  b.textContent = streak ? "Серия: " + streak + " " + plural(streak, "день", "дня", "дней") : "Серии пока нет";
  st.appendChild(b);
  const rest = leftParts();
  st.appendChild(document.createTextNode(rest ? " · осталось: " + rest : " · норма на сегодня выполнена"));

  const stats = server.stats || {};
  const top = Object.keys(stats).filter(c => stats[c] > 0).sort((a,b) => stats[b] - stats[a]).slice(0, 4);
  $("weakBlock").classList.toggle("hidden", !top.length);
  $("weak").innerHTML = "";
  top.forEach(c => {
    const li = document.createElement("li"), a = document.createElement("span"), n2 = document.createElement("span");
    a.textContent = CATS[c] || c; n2.textContent = stats[c] + " " + plural(stats[c], "ошибка", "ошибки", "ошибок");
    li.appendChild(a); li.appendChild(n2); $("weak").appendChild(li);
  });
}
$("topic").addEventListener("change", updateStats);

/* ---------- screens ---------- */
let screen = "home";
function show(id){
  screen = id;
  ["home","lesson","study","train","done"].forEach(s => $(s).classList.toggle("hidden", s !== id));
  if(tg && tg.BackButton){ if(id === "home") tg.BackButton.hide(); else tg.BackButton.show(); }
  window.scrollTo(0, 0);
}
function goHome(){ speechStop(); tDrill = null; show("home"); updateStats(); if(dirty) sync(); }

function speechStop(){ try{ if("speechSynthesis" in window) speechSynthesis.cancel(); }catch(e){} }
function speak(text){
  try{
    if(!("speechSynthesis" in window) || !text) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-US"; u.rate = .95;
    const v = speechSynthesis.getVoices().find(v => /en[-_]US/i.test(v.lang));
    if(v) u.voice = v;
    speechSynthesis.speak(u);
  }catch(e){}
}

/* ---------- cards session ---------- */
let queue = [], total = 0, doneCount = 0, current = null;
function startSession(){
  queue = buildQueue(); total = queue.length; doneCount = 0;
  if(!total) return;
  show("study"); nextCard();
}
function nextCard(){
  if(!queue.length){ finish("cards"); return; }
  current = queue.shift();
  $("cSituation").textContent = current.situation || current.topic;
  $("cPrompt").textContent = current.translation || "—";
  $("cPhrase").textContent = current.phrase;
  $("cExample").textContent = current.example || "";
  $("cExample").classList.toggle("hidden", !current.example);
  $("cAnswer").classList.add("hidden");
  $("rate").classList.add("hidden");
  $("revealBox").classList.remove("hidden");
  const st = progress.cards[current.id];
  [0,1,2].forEach(g => $("t"+g).textContent = label(nextState(st, g)));
  $("count").textContent = doneCount + " / " + total;
  $("bar").style.width = (total ? doneCount/total*100 : 0) + "%";
  $("reveal").focus();
}
function reveal(){
  $("cAnswer").classList.remove("hidden");
  $("revealBox").classList.add("hidden");
  $("rate").classList.remove("hidden");
  speak(current.phrase);
}
function rate(g){
  resetDay();
  const wasNew = !progress.cards[current.id];
  progress.cards[current.id] = nextState(progress.cards[current.id], g);
  if(wasNew) progress.meta.newToday++;
  progress.meta.cardsToday++;
  saveProgress();
  if(g === 0) queue.push(current); else doneCount++;
  if(g === 0) total = Math.max(total, doneCount + queue.length);
  nextCard();
}
function finish(kind){
  speechStop();
  const rest = leftParts();
  let title, head, tail;
  if(kind === "cards"){
    $("bar").style.width = "100%";
    title = "Фразы повторены"; head = "Пройдено карточек: " + doneCount + ".";
    tail = " Следующее повторение появится само, когда подойдёт срок.";
  } else if(tDrill){
    $("tBar").style.width = "100%";
    title = "Серия пройдена"; head = "«" + tDrill.title + "»: верно с первого раза " + tRight + " из " + tDone + ".";
    head += tRight >= tDone - 1 ? " Правило держится — вернись к серии через пару дней." : " Пройди серию ещё раз, пока не будет чисто.";
    tail = " Норма на сегодня выполнена.";
  } else if(tMode === "free"){
    $("tBar").style.width = "100%";
    title = "Ответы разобраны"; head = "Разобрано ответов: " + tDone + ".";
    tail = " Вопросы с ошибками вернутся на повторение сами.";
  } else {
    $("tBar").style.width = "100%";
    title = "Предложения готовы"; head = "Разобрано предложений: " + tDone + ".";
    tail = " Ошибочные вернутся на повторение сами.";
  }
  const drill = kind === "train" && tDrill;
  $("again").classList.toggle("hidden", !drill);
  $("back").classList.toggle("alt", !!drill);
  $("doneTitle").textContent = rest || drill ? title : "На сегодня всё";
  $("doneText").textContent = head + (rest ? " Осталось на сегодня: " + rest + "." : tail);
  show("done");
  sync();
}
$("start").onclick = startSession;
$("reveal").onclick = reveal;
$("speak").onclick = () => speak(current.phrase + ". " + (current.example || ""));
document.querySelectorAll("#rate button").forEach(b => b.onclick = () => rate(+b.dataset.g));
$("exit").onclick = goHome;
$("back").onclick = goHome;

/* ---------- sentence trainer ---------- */
// Один экран на два упражнения: tMode "sent" — перевод предложения, "free" — свободный ответ на вопрос.
// tDrill — серия «Работы над ошибками», если предложения идут из неё, а не из общей очереди.
let tQueue = [], tTotal = 0, tDone = 0, tCur = null, tGrade = null, tBusy = false, tSeen = {}, tSpeakText = "", tMode = "sent";
let tDrill = null, tRight = 0, lesson = null;
function openLesson(d){
  lesson = d;
  $("lTitle").textContent = d.title;
  $("lFormula").textContent = d.formula; $("lFormula").classList.toggle("hidden", !d.formula);
  $("lRule").innerHTML = "";
  d.rule.forEach(r => { const li = document.createElement("li"); li.textContent = r; $("lRule").appendChild(li); });
  $("lMineHead").classList.toggle("hidden", !d.mistakes.length);
  $("lMistakes").innerHTML = "";
  d.mistakes.forEach(m => {
    const li = document.createElement("li"), fix = document.createElement("div"), s = document.createElement("s");
    fix.className = "fix"; fix.lang = "en"; s.textContent = m[0];
    fix.appendChild(s); fix.appendChild(document.createElement("br")); fix.appendChild(document.createTextNode(m[1]));
    li.appendChild(fix); $("lMistakes").appendChild(li);
  });
  const n = buildDrillQueue(d).length;
  $("lStart").textContent = "Тренировать: " + n + " " + plural(n, "предложение", "предложения", "предложений");
  $("lHint").textContent = "Предложения короткие, говори вслух. Они идут в счёт дневной нормы.";
  show("lesson");
}
function startTrain(mode, drill){
  tMode = mode === "free" ? "free" : "sent";
  tDrill = tMode === "sent" && drill ? drill : null; tRight = 0;
  tQueue = tDrill ? buildDrillQueue(tDrill) : tMode === "free" ? buildFreeQueue() : buildTrainQueue(); tTotal = tQueue.length; tDone = 0; tSeen = {};
  if(!tTotal) return;
  show("train"); nextTask();
}
function nextTask(){
  if(!tQueue.length){ finish("train"); return; }
  tCur = tQueue.shift(); tGrade = null;
  const free = tMode === "free";
  $("tFocus").textContent = free ? "Ответь по-английски, 2–4 предложения" + (tCur.topic ? " · " + tCur.topic : "")
    : "Переведи на английский · " + (tCur.drill ? tCur.drill.title : CATS[tCur.focus] || CATS.other);
  $("tPrompt").textContent = free ? tCur.q : tCur.ru;
  $("tPrompt").lang = free ? "en" : "ru";
  $("tSub").textContent = free ? tCur.ru : "";
  $("tSub").classList.toggle("hidden", !free || !tCur.ru);
  $("tListen").classList.toggle("hidden", !free);
  $("tAnswerLabel").textContent = free ? "Твой ответ по-английски" : "Твой вариант по-английски";
  $("tAnswer").rows = free ? 6 : 3;
  $("tHintText").textContent = free ? "Говори вслух, своими словами: микрофон на английской клавиатуре" : "Скажи вслух: микрофон на английской клавиатуре";
  $("tSkip").textContent = free ? "Другой вопрос" : "Не знаю";
  $("tAnswer").value = "";
  $("tInputBox").classList.remove("hidden");
  ["tResult","tNextBox","tRate"].forEach(id => $(id).classList.add("hidden"));
  $("tCheck").disabled = false; $("tCheck").textContent = "Проверить";
  $("tCount").textContent = tDone + " / " + tTotal;
  $("tBar").style.width = (tTotal ? tDone/tTotal*100 : 0) + "%";
  if(free) speak(tCur.q);
}
function showResult(o){
  // o: { score, verdict, mine, corrected, natural, errors, note, self, quiet }
  $("tInputBox").classList.add("hidden");
  const v = $("tVerdict"); v.textContent = o.verdict; v.className = "verdict v" + o.score;
  $("tMine").textContent = o.mine || ""; $("tMine").classList.toggle("hidden", !o.mine);
  $("tCorrected").textContent = o.corrected;
  $("tCorrected").classList.toggle("long", tMode === "free");
  $("tNatural").textContent = o.natural ? "Естественнее: " + o.natural : "";
  $("tNatural").classList.toggle("hidden", !o.natural);
  const ul = $("tErrors"); ul.innerHTML = "";
  (o.errors || []).forEach(e => {
    const li = document.createElement("li");
    const cat = document.createElement("div"); cat.className = "cat"; cat.textContent = CATS[e.category] || CATS.other;
    const fix = document.createElement("div"); fix.className = "fix"; fix.lang = "en";
    const s = document.createElement("s"); s.textContent = e.wrong;
    fix.appendChild(s); fix.appendChild(document.createTextNode(" → " + e.right));
    const rule = document.createElement("div"); rule.className = "rule"; rule.textContent = e.rule;
    li.appendChild(cat); li.appendChild(fix); li.appendChild(rule); ul.appendChild(li);
  });
  $("tNote").textContent = o.note || ""; $("tNote").classList.toggle("hidden", !o.note);
  $("tResult").classList.remove("hidden");
  tSpeakText = o.corrected;
  if(o.self){
    const st = progress.cards[tCur.id];
    [0,1,2].forEach(g => $("tt"+g).textContent = label(nextState(st, g)));
    $("tRate").classList.remove("hidden");
  } else {
    tGrade = o.score;
    $("tNextBox").classList.remove("hidden");
    $("tNext").focus();
  }
  if(!o.quiet) speak(o.corrected);
}
function selfCheck(answer, why){
  // У свободного ответа эталона нет: без ИИ засчитываем попытку и не делаем вид, что проверили.
  if(tMode === "free"){
    showResult({ score: 1, verdict: why + " — засчитано без разбора", corrected: answer, quiet: true,
      note: "Разбор не получен. Вопрос вернётся позже." });
    return;
  }
  showResult({ score: 1, verdict: why + " — сверь сам", mine: answer, corrected: tCur.en, note: tCur.note, self: true });
}
async function checkAnswer(){
  if(tBusy) return;
  const answer = $("tAnswer").value.trim();
  if(!answer){ $("tAnswer").focus(); return; }
  if(!API || !authObj() || navigator.onLine === false){ selfCheck(answer, "Нет связи"); return; }
  tBusy = true; $("tCheck").disabled = true; $("tCheck").textContent = "Проверяю…";
  const task = tCur;
  let res = null;
  try{
    res = await api(tMode === "free" ? { action: "check", mode: "free", question: task.q, answer: answer }
      : { action: "check", ru: task.ru, ref: task.en, focus: task.focus, answer: answer }, tMode === "free" ? 60000 : 45000);
  }catch(e){}
  tBusy = false;
  if(task !== tCur || screen !== "train") return;
  if(!res || !res.ok || !res.result){
    selfCheck(answer, res && res.error === "no_key" ? "Ключ ИИ не задан" : res && res.error === "limit" ? "Дневной лимит ИИ исчерпан"
      : res && res.error === "too_long" ? "Ответ слишком длинный" : "ИИ недоступен");
    return;
  }
  const r = res.result;
  const score = r.score === 2 || r.score === 1 ? r.score : 0;
  showResult({
    score: score,
    verdict: score === 2 ? "Верно" : score === 1 ? "Почти — мелкие ошибки" : "Есть ошибки",
    mine: score === 2 && r.corrected.trim() === answer ? "" : answer,
    corrected: r.corrected, natural: r.natural && r.natural.trim() !== r.corrected.trim() ? r.natural : "",
    errors: r.errors, note: r.comment
  });
  if(res.stats){ server.stats = res.stats; lsSet("server", server); }
}
function applyGrade(g){
  resetDay();
  const first = !tSeen[tCur.id];
  tSeen[tCur.id] = (tSeen[tCur.id] || 0) + 1;
  progress.cards[tCur.id] = nextState(progress.cards[tCur.id], g);
  const free = tMode === "free";
  if(first){ if(free) progress.meta.freeToday++; else progress.meta.sentToday++; if(g === 2) tRight++; }
  saveProgress();
  // ошибочное предложение возвращается в конец очереди один раз; свободный ответ — нет, он вернётся по сроку
  if(!free && g === 0 && tSeen[tCur.id] < 2){ tQueue.push(tCur); tTotal = Math.max(tTotal, tDone + tQueue.length); }
  else tDone++;
  speechStop();
  nextTask();
}
$("startTrain").onclick = () => startTrain("sent");
$("startFree").onclick = () => startTrain("free");
$("lStart").onclick = () => { if(lesson) startTrain("sent", lesson); };
$("lExit").onclick = goHome;
$("again").onclick = () => { if(tDrill) startTrain("sent", tDrill); };
$("tCheck").onclick = checkAnswer;
$("tSkip").onclick = () => {
  if(tMode === "free"){
    // вопрос без оценки уходит в конец; если других нет — сессия заканчивается
    speechStop();
    const next = questions.find(q => q.id !== tCur.id && !tQueue.includes(q) && !tSeen[q.id] && !progress.cards[q.id])
      || questions.find(q => q.id !== tCur.id && !tQueue.includes(q) && !tSeen[q.id]);
    tSeen[tCur.id] = (tSeen[tCur.id] || 0) + 1;
    if(next) tQueue.unshift(next);
    nextTask();
    return;
  }
  showResult({ score: 0, verdict: "Запомни и повтори вслух", corrected: tCur.en, note: tCur.note });
};
$("tListen").onclick = () => speak(tCur.q);
$("tNext").onclick = () => applyGrade(tGrade === null ? 0 : tGrade);
$("tSpeak").onclick = () => speak(tSpeakText);
document.querySelectorAll("#tRate button").forEach(b => b.onclick = () => applyGrade(+b.dataset.g));
$("tExit").onclick = goHome;
$("tAnswer").addEventListener("keydown", e => { if(e.key === "Enter" && !e.shiftKey && tMode !== "free"){ e.preventDefault(); checkAnswer(); } });

document.addEventListener("keydown", e => {
  if(e.target && /^(TEXTAREA|INPUT|SELECT)$/.test(e.target.tagName)) return;
  if(screen === "study"){
    if(e.key === " " && !$("revealBox").classList.contains("hidden")){ e.preventDefault(); reveal(); }
    else if(["1","2","3"].includes(e.key) && !$("rate").classList.contains("hidden")) rate(+e.key - 1);
  } else if(screen === "train"){
    if(["1","2","3"].includes(e.key) && !$("tRate").classList.contains("hidden")) applyGrade(+e.key - 1);
  }
});

/* ---------- settings ---------- */
$("openSettings").onclick = () => {
  $("sentPerDay").value = settings.sentPerDay;
  $("newPerDay").value = settings.newPerDay;
  $("freePerDay").value = settings.freePerDay;
  $("remindHours").value = server.remindHours || "";
  $("appKey").value = appKey;
  $("keyRow").classList.toggle("hidden", !!tg);
  $("settings").classList.remove("hidden");
};
$("closeSettings").onclick = () => $("settings").classList.add("hidden");
$("saveSettings").onclick = async () => {
  const s = parseInt($("sentPerDay").value, 10);
  if(s > 0 && s <= 30) settings.sentPerDay = s;
  const n = parseInt($("newPerDay").value, 10);
  if(n > 0 && n <= 50) settings.newPerDay = n;
  const f = parseInt($("freePerDay").value, 10);
  if(f >= 0 && f <= 10) settings.freePerDay = f;
  lsSet("settings", settings);
  const key = $("appKey").value.trim();
  const keyChanged = !tg && key !== appKey;
  if(keyChanged){ appKey = key; lsSet("appKey", appKey); }
  const hours = $("remindHours").value.split(",").map(x => parseInt(x, 10)).filter(x => x >= 0 && x <= 23);
  const hoursStr = [...new Set(hours)].sort((a,b) => a-b).join(",");
  $("settings").classList.add("hidden");
  updateStats();
  if(API && authObj() && hoursStr !== (server.remindHours || "")){
    try{
      const res = await api({ action: "settings", remindHours: hoursStr });
      if(res && res.ok){ server.remindHours = res.remindHours; lsSet("server", server); }
    }catch(e){ notice("Часы напоминаний не сохранились: нет связи.", true); }
  }
  sync();
};
$("syncBtn").onclick = () => sync();

/* ---------- Telegram / PWA ---------- */
function loadScript(src){
  return new Promise(res => {
    const s = document.createElement("script");
    s.src = src; s.onload = () => res(true); s.onerror = () => res(false);
    document.head.appendChild(s);
  });
}
function setupTelegram(){
  const root = document.documentElement;
  const paint = () => {
    root.dataset.theme = tg.colorScheme === "dark" ? "dark" : "light";
    const bg = getComputedStyle(root).getPropertyValue("--bg").trim();
    try{ tg.setHeaderColor(bg); tg.setBackgroundColor(bg); }catch(e){}
  };
  paint();
  tg.onEvent("themeChanged", paint);
  tg.BackButton.onClick(goHome);
  try{ if(tg.disableVerticalSwipes) tg.disableVerticalSwipes(); }catch(e){}
  ["exit","tExit","lExit"].forEach(id => $(id).classList.add("hidden"));
  tg.ready(); tg.expand();
}
async function boot(){
  render();
  if(TG_LAUNCH){
    await loadScript("https://telegram.org/js/telegram-web-app.js");
    const w = window.Telegram && window.Telegram.WebApp;
    if(w && w.initData){ tg = w; setupTelegram(); }
  }
  if(!tg && "serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  if(deck.length || tasks.length) $("syncText").textContent = "Сохранённая копия";
  sync();
}
boot();
})();
