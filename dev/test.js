// Тесты бэкенда на имитации Apps Script. Запуск: node dev/test.js
const assert = require("assert");
const crypto = require("crypto");
const { load } = require("./gas");

const TOKEN = "123456:TEST-token";
function initData(user, ageSec, token){
  const params = { auth_date: String(Math.floor(Date.now()/1000) - (ageSec || 0)), query_id: "AAE", signature: "abc_-", user: JSON.stringify(user) };
  const check = Object.keys(params).sort().map(k => k + "=" + params[k]).join("\n");
  const secret = crypto.createHmac("sha256", "WebAppData").update(token || TOKEN).digest();
  params.hash = crypto.createHmac("sha256", secret).update(check).digest("hex");
  return Object.keys(params).map(k => encodeURIComponent(k) + "=" + encodeURIComponent(params[k])).join("&");
}
function fresh(extra){
  const g = load(Object.assign({ props: { BOT_TOKEN: TOKEN, ANTHROPIC_API_KEY: "k", APP_URL: "https://example.test/app/" },
    sheets: { Phrases: [["Phrase", "Translation", "situation", "example", "topic"], ["Hello there.", "Привет.", "", "", ""], ["", "пустая", "", "", ""]] } }, extra));
  g.api.setup();
  return g;
}
const today = (() => { const d = new Date(); return d.getFullYear() + "-" + (d.getMonth()+1) + "-" + d.getDate(); })();
let n = 0;
function test(name, fn){ fn(); n++; console.log("ok  " + name); }

test("setup: листы, задания, ключ", () => {
  const g = fresh();
  ["tasks", "progress", "mistakes", "days"].forEach(s => assert(g.sheets[s], s));
  assert.strictEqual(g.sheets.tasks._data.length, g.api.TASKS.length + 1);
  assert.strictEqual(g.api.TASKS.length, 104);
  assert(g.props.APP_KEY.length >= 32);
  assert.strictEqual(g.api.TASKS.slice(0, 4).map(t => t[2]).join(), "tenses,verb_patterns,conditionals,prepositions");
});

test("авторизация: без данных, чужой ключ, свой ключ", () => {
  const g = fresh();
  assert.strictEqual(g.api.post({ action: "sync" }).error, "auth");
  assert.strictEqual(g.api.post({ action: "sync", auth: { key: "nope" } }).error, "auth");
  assert.strictEqual(g.api.post({ action: "sync", auth: { key: g.props.APP_KEY } }).ok, true);
});

test("Telegram initData: подпись, владелец, чужой, просрочка, подделка", () => {
  const g = fresh();
  const me = initData({ id: 777, first_name: "Тест" });
  assert.strictEqual(g.api.post({ action: "sync", auth: { initData: me } }).ok, true);
  assert.strictEqual(g.props.OWNER_ID, "777");
  assert.strictEqual(g.api.post({ action: "sync", auth: { initData: initData({ id: 888 }) } }).error, "auth");
  assert.strictEqual(g.api.post({ action: "sync", auth: { initData: initData({ id: 777 }, 8 * 86400) } }).error, "auth");
  assert.strictEqual(g.api.post({ action: "sync", auth: { initData: initData({ id: 777 }, 0, "999:other") } }).error, "auth");
  assert.strictEqual(g.api.post({ action: "sync", auth: { initData: me.replace("777", "778") } }).error, "auth");
});

test("sync: колода, задания, запись и слияние прогресса", () => {
  const g = fresh();
  const auth = { key: g.props.APP_KEY };
  const a = g.api.post({ action: "sync", auth, progress: { cards: { p1: { i: 1, e: 2.3, r: 1, due: 100, t: 10 }, p2: { i: 3, e: 2.35, r: 2, due: 200, t: 20 } },
    meta: { day: today, newToday: 2, cardsToday: 2, sentToday: 0 } } });
  assert.strictEqual(a.deck.length, 1);
  assert.strictEqual(a.deck[0].phrase, "Hello there.");
  assert.strictEqual(a.tasks.length, 104);
  assert.strictEqual(g.sheets.progress._data.length, 3);
  // второй клиент: p1 новее, p2 старее, p3 новая
  const b = g.api.post({ action: "sync", auth, progress: { cards: { p1: { i: 0, e: 2.1, r: 0, due: 300, t: 30 }, p2: { i: 1, e: 2, r: 1, due: 50, t: 5 }, p3: { i: 1, e: 2.3, r: 1, due: 400, t: 40 } },
    meta: { day: today, newToday: 1, cardsToday: 5, sentToday: 3 } } });
  assert.strictEqual(b.progress.cards.p1.t, 30);
  assert.strictEqual(b.progress.cards.p2.t, 20);
  assert.strictEqual(b.progress.cards.p3.due, 400);
  assert.deepStrictEqual(b.progress.meta, { day: today, newToday: 2, cardsToday: 5, sentToday: 3, freeToday: 0 });
  // пустой клиент (очищенное хранилище iOS) получает всё обратно и ничего не стирает
  const c = g.api.post({ action: "sync", auth, progress: { cards: {}, meta: { day: "", newToday: 0 } } });
  assert.strictEqual(Object.keys(c.progress.cards).length, 3);
  assert.strictEqual(g.sheets.progress._data.length, 4);
});

test("дни и серия", () => {
  const g = fresh();
  const auth = { key: g.props.APP_KEY };
  const key = back => { const d = new Date(); d.setDate(d.getDate() - back); return d.getFullYear() + "-" + (d.getMonth()+1) + "-" + d.getDate(); };
  g.sheets.days._data.push([key(3), 5, 5, true], [key(2), 5, 5, true], [key(1), 9, 5, true]);
  assert.strictEqual(g.api.post({ action: "sync", auth, day: { key: today, cards: 1, sentences: 2, done: false } }).streak, 3);
  assert.strictEqual(g.api.post({ action: "sync", auth, day: { key: today, cards: 8, sentences: 5, done: true } }).streak, 4);
  // более старый отчёт не откатывает день
  g.api.post({ action: "sync", auth, day: { key: today, cards: 1, sentences: 1, done: false } });
  assert.strictEqual(g.sheets.days._data[g.sheets.days._data.length - 1].join(), [today, 8, 5, true].join());
  g.sheets.days._data.splice(2, 1); // пропуск позавчера
  assert.strictEqual(g.api.post({ action: "sync", auth }).streak, 2);
});

test("check: запрос к Claude, журнал ошибок, статистика", () => {
  const g = fresh();
  const auth = { key: g.props.APP_KEY };
  const bad = g.api.post({ action: "check", auth, ru: "Я уже отправил отчёт.", ref: "I've already sent the report.", focus: "tenses", answer: "I already send report" });
  assert.strictEqual(bad.ok, true);
  assert.strictEqual(bad.result.score, 0);
  assert.strictEqual(bad.stats.tenses, 1);
  const call = g.sent[g.sent.length - 1];
  assert.strictEqual(call.url, "https://api.anthropic.com/v1/messages");
  assert.strictEqual(call.headers["x-api-key"], "k");
  assert.strictEqual(call.body.model, "claude-haiku-5-5");
  assert(!("fallbacks" in call.body) && !call.headers["anthropic-beta"], "у Haiku без fallback");
  assert.strictEqual(call.body.output_config.format.type, "json_schema");
  assert.strictEqual(call.body.output_config.effort, "low");
  assert(!("thinking" in call.body) && !("temperature" in call.body));
  assert.strictEqual(g.sheets.mistakes._data.length, 2);
  const good = g.api.post({ action: "check", auth, ru: "Я уже отправил отчёт.", ref: "I've already sent the report.", focus: "tenses", answer: "i've already sent the report" });
  assert.strictEqual(good.result.score, 2);
  assert.strictEqual(good.stats.tenses, 1);
  assert.strictEqual(g.api.post({ action: "check", auth, ru: "x", ref: "y", answer: "a".repeat(1001) }).error, "too_long");
});

test("check: свободный ответ", () => {
  const g = fresh();
  const auth = { key: g.props.APP_KEY };
  const q = "What did you do at work last week?";
  const bad = g.api.post({ action: "check", auth, mode: "free", question: q, answer: "I work." });
  assert.strictEqual(bad.ok, true);
  assert.strictEqual(bad.result.score, 0);
  assert.strictEqual(bad.stats.verb_patterns, 1);
  const call = g.sent[g.sent.length - 1];
  assert(call.body.system.indexOf("There is no reference answer") > 0, "свой системный промпт");
  assert.strictEqual(call.body.messages[0].content, "Question: " + q + "\nLearner's answer: I work.");
  const row = g.sheets.mistakes._data[1];
  assert.strictEqual(row[2], "free");
  assert.strictEqual(row[3], q);
  const good = g.api.post({ action: "check", auth, mode: "free", question: q, answer: "Last week I finished the report and sent it to the client on Friday." });
  assert.strictEqual(good.result.score, 2);
  assert.strictEqual(g.api.post({ action: "check", auth, mode: "free", question: q, answer: "a".repeat(2000) }).ok, true);
  assert.strictEqual(g.api.post({ action: "check", auth, mode: "free", question: q, answer: "a".repeat(2501) }).error, "too_long");
  assert.strictEqual(g.api.post({ action: "check", auth, mode: "free", answer: "hi" }).error, "empty");
  const m = g.api.post({ action: "sync", auth, progress: { cards: {}, meta: { day: today, freeToday: 2 } } });
  assert.strictEqual(m.progress.meta.freeToday, 2);
});

test("check: нет ключа, ошибка API, отказ модели", () => {
  const noKey = fresh({ props: { BOT_TOKEN: TOKEN } });
  assert.strictEqual(noKey.api.post({ action: "check", auth: { key: noKey.props.APP_KEY }, ru: "а", ref: "a", answer: "a" }).error, "no_key");
  const http = fresh({ fetch: () => ({ code: 529, body: { error: "overloaded" } }) });
  assert.strictEqual(http.api.post({ action: "check", auth: { key: http.props.APP_KEY }, ru: "а", ref: "a", answer: "a" }).error, "ai_http");
  const refusal = fresh({ fetch: () => ({ body: { stop_reason: "refusal", content: [] } }) });
  assert.strictEqual(refusal.api.post({ action: "check", auth: { key: refusal.props.APP_KEY }, ru: "а", ref: "a", answer: "a" }).error, "ai_refusal");
});

test("напоминания: час, норма, повтор, кнопка", () => {
  const g = fresh();
  const hour = new Date().getHours();
  g.api.remind();
  assert.strictEqual(g.sent.length, 0, "без OWNER_ID не пишет");
  g.props.OWNER_ID = "777";
  g.props.REMIND_HOURS = String((hour + 1) % 24);
  g.api.remind();
  assert.strictEqual(g.sent.length, 0, "не тот час");
  g.props.REMIND_HOURS = String(hour);
  g.api.remind();
  assert.strictEqual(g.sent.length, 1);
  assert(g.sent[0].url.endsWith("/bot" + TOKEN + "/sendMessage"));
  assert.strictEqual(g.sent[0].body.chat_id, "777");
  assert.strictEqual(g.sent[0].body.reply_markup.inline_keyboard[0][0].web_app.url, "https://example.test/app/");
  g.api.remind();
  assert.strictEqual(g.sent.length, 1, "второй раз в тот же час не пишет");
  delete g.props.LAST_REMIND;
  g.sheets.days._data.push([today, 8, 5, true]);
  g.api.remind();
  assert.strictEqual(g.sent.length, 1, "норма закрыта — молчит");
});

test("настройки: часы напоминаний", () => {
  const g = fresh();
  const auth = { key: g.props.APP_KEY };
  assert.strictEqual(g.api.post({ action: "settings", auth, remindHours: "8, 25, x, 21" }).remindHours, "8,21");
  assert.strictEqual(g.api.post({ action: "sync", auth }).remindHours, "8,21");
  assert.strictEqual(g.api.post({ action: "settings", auth, remindHours: "" }).remindHours, "");
  assert.strictEqual(g.api.post({ action: "sync", auth }).remindHours, "");
});

test("check: дневной лимит", () => {
  const g = fresh();
  const auth = { key: g.props.APP_KEY };
  const req = { action: "check", auth, ru: "а", ref: "a", answer: "a" };
  g.props.CHECKS = JSON.stringify({ day: today, n: 149 });
  assert.strictEqual(g.api.post(req).ok, true);
  const calls = g.sent.length;
  assert.strictEqual(g.api.post(req).error, "limit");
  assert.strictEqual(g.sent.length, calls, "к Claude не ходит");
  g.props.CHECKS = JSON.stringify({ day: "2020-1-1", n: 999 });
  assert.strictEqual(g.api.post(req).ok, true, "новый день — счётчик с нуля");
  assert.strictEqual(g.api.post({ action: "check", auth: { key: "x" }, ru: "а", ref: "a", answer: "a" }).error, "auth");
});

test("check: бюджет в долларах и выбор модели", () => {
  const g = fresh();
  const auth = { key: g.props.APP_KEY };
  const req = { action: "check", auth, ru: "а", ref: "a", answer: "a" };
  assert.strictEqual(g.api.post(req).ok, true);
  // 800 входных и 400 выходных токенов на Haiku: 0.00008 + 0.0002
  assert(Math.abs(JSON.parse(g.props.CHECKS).usd - 0.00028) < 1e-9);
  g.props.AI_MODEL = "claude-opus-5-5";
  assert.strictEqual(g.api.post(req).ok, true);
  const call = g.sent[g.sent.length - 1];
  assert.strictEqual(call.body.model, "claude-opus-5-5");
  assert.strictEqual(call.body.fallbacks, "default");
  assert.strictEqual(call.headers["anthropic-beta"], "server-side-fallback-2026-07-01");
  assert(Math.abs(JSON.parse(g.props.CHECKS).usd - (0.00028 + 0.0112)) < 1e-9);
  g.props.DAILY_BUDGET_USD = "0.01";
  const calls = g.sent.length;
  assert.strictEqual(g.api.post(req).error, "limit");
  assert.strictEqual(g.sent.length, calls, "бюджет исчерпан — к Claude не ходит");
  g.props.DAILY_BUDGET_USD = "0.5";
  assert.strictEqual(g.api.post(req).ok, true);
});

console.log("\n" + n + " тестов пройдено");
