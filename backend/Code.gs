/**
 * Business English — бэкенд (Apps Script web app). v1.3
 *
 * Свойства скрипта (Настройки проекта → Свойства скрипта):
 *   BOT_TOKEN          — токен бота из @BotFather
 *   ANTHROPIC_API_KEY  — ключ Claude API для разбора предложений
 *   APP_URL            — адрес приложения на GitHub Pages (для кнопки в напоминании)
 * Заполняются сами: APP_KEY (ключ для входа вне Telegram), OWNER_ID (твой Telegram ID,
 * записывается при первом открытии через бота), REMIND_HOURS, LAST_REMIND.
 * Необязательные: SHEET_ID (если скрипт не привязан к таблице), PHRASES_SHEET (имя листа с фразами),
 *   AI_MODEL (модель Claude, по умолчанию самая дешёвая), DAILY_BUDGET_USD (потолок расходов на ИИ в сутки, по умолчанию 0.5).
 *
 * Первый запуск: выполнить setup() из редактора.
 */

const DEFAULT_MODEL = 'claude-haiku-5-5';
/** Цена за миллион токенов [вход, выход], USD. Для модели не из списка берётся самая дорогая строка. */
const PRICES = {
  'claude-haiku-5-5': [0.1, 0.5],
  'claude-sonnet-5-5': [2, 10],
  'claude-opus-5-5': [4, 20]
};
const DEFAULT_DAILY_BUDGET_USD = 0.5;
const EFFORT = 'low';
const SHEETS = { tasks: 'tasks', progress: 'progress', mistakes: 'mistakes', days: 'days' };
const CATS = ['tenses', 'verb_patterns', 'conditionals', 'prepositions', 'articles', 'quantifiers', 'word_order', 'vocabulary', 'other'];
const STATS_DAYS = 14;
const AUTH_MAX_AGE = 7 * 86400;
/** Страховка от лишних трат: больше стольких ИИ-проверок в сутки бэкенд не делает. */
const DAILY_CHECK_LIMIT = 150;

/* ---------- входные точки ---------- */

function doGet() {
  return ContentService.createTextOutput('ok');
}

function doPost(e) {
  let out;
  try {
    const req = JSON.parse(e.postData.contents);
    if (!auth_(req.auth || {})) out = { ok: false, error: 'auth' };
    else if (req.action === 'sync') out = sync_(req);
    else if (req.action === 'check') out = check_(req);
    else if (req.action === 'settings') out = saveSettings_(req);
    else out = { ok: false, error: 'unknown_action' };
  } catch (err) {
    out = { ok: false, error: 'server', message: String((err && err.message) || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

/* ---------- авторизация ---------- */

function props_() { return PropertiesService.getScriptProperties(); }

function auth_(a) {
  const p = props_();
  if (a.initData) {
    const user = verifyInitData_(String(a.initData), p.getProperty('BOT_TOKEN'));
    if (!user || !user.id) return false;
    const owner = p.getProperty('OWNER_ID');
    if (!owner) { p.setProperty('OWNER_ID', String(user.id)); return true; }
    return owner === String(user.id);
  }
  if (a.key) {
    const key = p.getProperty('APP_KEY');
    return !!key && String(a.key) === key;
  }
  return false;
}

/** Проверка подписи Telegram initData. Возвращает объект user или null. */
function verifyInitData_(initData, token) {
  if (!token) return null;
  const map = {};
  const rest = [];
  let hash = '';
  initData.split('&').forEach(function (part) {
    const i = part.indexOf('=');
    if (i < 0) return;
    const k = decodeURIComponent(part.slice(0, i));
    const v = decodeURIComponent(part.slice(i + 1).replace(/\+/g, '%20'));
    map[k] = v;
    if (k === 'hash') hash = v; else rest.push(k + '=' + v);
  });
  if (!hash) return null;
  rest.sort();
  const secret = Utilities.computeHmacSha256Signature(
    Utilities.newBlob(token).getBytes(), Utilities.newBlob('WebAppData').getBytes());
  const sig = Utilities.computeHmacSha256Signature(Utilities.newBlob(rest.join('\n')).getBytes(), secret);
  if (hex_(sig) !== hash.toLowerCase()) return null;
  if (Date.now() / 1000 - Number(map.auth_date || 0) > AUTH_MAX_AGE) return null;
  try { return JSON.parse(map.user); } catch (e) { return null; }
}

function hex_(bytes) {
  return bytes.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}

/* ---------- таблица ---------- */

function ss_() {
  const id = props_().getProperty('SHEET_ID');
  return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
}

function tz_() { return Session.getScriptTimeZone(); }

/** Ключ дня в том же виде, что на клиенте: Y-M-D без ведущих нулей. */
function dayKey_(date) { return Utilities.formatDate(date, tz_(), 'yyyy-M-d'); }

function dayTime_(key) {
  const p = String(key || '').split('-').map(Number);
  return p.length === 3 ? new Date(p[0], p[1] - 1, p[2]).getTime() : 0;
}

function cellDay_(v) { return v instanceof Date ? dayKey_(v) : String(v); }

function readObjects_(sheet) {
  if (!sheet) return [];
  const values = sheet.getDataRange().getValues();
  if (values.length < 2) return [];
  const head = values[0].map(function (h) { return String(h).trim().toLowerCase(); });
  return values.slice(1).map(function (row) {
    const o = {};
    head.forEach(function (h, i) { if (h) o[h] = row[i]; });
    return o;
  });
}

function phrasesSheet_() {
  const ss = ss_();
  const name = props_().getProperty('PHRASES_SHEET');
  if (name) return ss.getSheetByName(name);
  const own = Object.keys(SHEETS).map(function (k) { return SHEETS[k]; });
  const sheets = ss.getSheets();
  for (let i = 0; i < sheets.length; i++) {
    if (own.indexOf(sheets[i].getName()) >= 0 || sheets[i].getLastRow() < 1) continue;
    const head = sheets[i].getRange(1, 1, 1, Math.max(1, sheets[i].getLastColumn())).getValues()[0];
    if (head.some(function (h) { return String(h).trim().toLowerCase() === 'phrase'; })) return sheets[i];
  }
  return null;
}

function str_(v) { return v === null || v === undefined ? '' : String(v).trim(); }

function readDeck_() {
  return readObjects_(phrasesSheet_()).filter(function (r) { return str_(r.phrase); }).map(function (r) {
    return { phrase: str_(r.phrase), translation: str_(r.translation), situation: str_(r.situation),
      example: str_(r.example), topic: str_(r.topic) };
  });
}

function readTasks_() {
  return readObjects_(ss_().getSheetByName(SHEETS.tasks)).filter(function (r) { return str_(r.ru) && str_(r.en); }).map(function (r) {
    return { ru: str_(r.ru), en: str_(r.en), focus: str_(r.focus) || 'other', note: str_(r.note) };
  });
}

/* ---------- прогресс ---------- */

function emptyProgress_() { return { cards: {}, meta: { day: '', newToday: 0, cardsToday: 0, sentToday: 0, freeToday: 0 } }; }

function normMeta_(m) {
  m = m || {};
  return { day: str_(m.day), newToday: Number(m.newToday) || 0, cardsToday: Number(m.cardsToday) || 0,
    sentToday: Number(m.sentToday) || 0, freeToday: Number(m.freeToday) || 0 };
}

function readProgress_() {
  const out = emptyProgress_();
  readObjects_(ss_().getSheetByName(SHEETS.progress)).forEach(function (r) {
    const id = str_(r.id);
    if (!id) return;
    out.cards[id] = { i: Number(r.i) || 0, e: Number(r.e) || 2.3, r: Number(r.r) || 0, due: Number(r.due) || 0, t: Number(r.t) || 0 };
  });
  try { out.meta = normMeta_(JSON.parse(props_().getProperty('META') || '{}')); } catch (e) {}
  return out;
}

function writeProgress_(p) {
  const sh = ss_().getSheetByName(SHEETS.progress);
  const ids = Object.keys(p.cards);
  const rows = ids.map(function (id) {
    const c = p.cards[id];
    return [id, c.i, c.e, c.r, c.due, c.t || 0];
  });
  const last = sh.getLastRow();
  if (last > 1) sh.getRange(2, 1, last - 1, 6).clearContent();
  if (rows.length) sh.getRange(2, 1, rows.length, 6).setValues(rows);
  props_().setProperty('META', JSON.stringify(p.meta));
}

/** По каждой карточке побеждает более поздняя оценка (поле t). При равенстве — запись сервера. */
function merge_(a, b) {
  a = a || emptyProgress_();
  if (!b || typeof b.cards !== 'object' || !b.cards) return a;
  const out = { cards: {}, meta: {} };
  Object.keys(a.cards).forEach(function (id) { out.cards[id] = a.cards[id]; });
  Object.keys(b.cards).forEach(function (id) {
    const y = b.cards[id];
    if (!y || typeof y !== 'object') return;
    const x = out.cards[id];
    if (!x || (Number(y.t) || 0) > (Number(x.t) || 0)) {
      out.cards[id] = { i: Number(y.i) || 0, e: Number(y.e) || 2.3, r: Number(y.r) || 0, due: Number(y.due) || 0, t: Number(y.t) || 0 };
    }
  });
  const am = normMeta_(a.meta), bm = normMeta_(b.meta);
  if (am.day === bm.day) {
    out.meta = { day: am.day, newToday: Math.max(am.newToday, bm.newToday),
      cardsToday: Math.max(am.cardsToday, bm.cardsToday), sentToday: Math.max(am.sentToday, bm.sentToday),
      freeToday: Math.max(am.freeToday, bm.freeToday) };
  } else {
    out.meta = dayTime_(bm.day) > dayTime_(am.day) ? bm : am;
  }
  return out;
}

/* ---------- дни, серия, статистика ---------- */

function saveDay_(day) {
  const key = str_(day && day.key);
  if (!dayTime_(key)) return;
  const sh = ss_().getSheetByName(SHEETS.days);
  const values = sh.getDataRange().getValues();
  const cards = Number(day.cards) || 0, sentences = Number(day.sentences) || 0, done = !!day.done;
  for (let i = 1; i < values.length; i++) {
    if (cellDay_(values[i][0]) !== key) continue;
    sh.getRange(i + 1, 2, 1, 3).setValues([[
      Math.max(Number(values[i][1]) || 0, cards), Math.max(Number(values[i][2]) || 0, sentences),
      values[i][3] === true || done]]);
    return;
  }
  sh.appendRow([key, cards, sentences, done]);
}

function doneDays_() {
  const set = {};
  readObjects_(ss_().getSheetByName(SHEETS.days)).forEach(function (r) {
    if (r.done === true) set[cellDay_(r.day)] = true;
  });
  return set;
}

/** Дней подряд с выполненной нормой; сегодняшний незакрытый день серию не рвёт. */
function streak_() {
  const set = doneDays_();
  const d = new Date();
  if (!set[dayKey_(d)]) d.setDate(d.getDate() - 1);
  let n = 0;
  while (set[dayKey_(d)]) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

function stats_() {
  const since = Date.now() - STATS_DAYS * 86400000;
  const out = {};
  readObjects_(ss_().getSheetByName(SHEETS.mistakes)).forEach(function (r) {
    const ts = r.ts instanceof Date ? r.ts.getTime() : Number(r.ts) || 0;
    if (ts < since) return;
    str_(r.categories).split(',').forEach(function (c) {
      c = c.trim();
      if (c) out[c] = (out[c] || 0) + 1;
    });
  });
  return out;
}

/* ---------- действия ---------- */

function sync_(req) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const stored = readProgress_();
    const merged = merge_(stored, req.progress);
    if (JSON.stringify(merged) !== JSON.stringify(stored)) writeProgress_(merged);
    if (req.day) saveDay_(req.day);
    return { ok: true, deck: readDeck_(), tasks: readTasks_(), progress: merged, stats: stats_(),
      streak: streak_(), remindHours: remindHours_().join(',') };
  } finally {
    lock.releaseLock();
  }
}

function remindHours_() {
  const raw = props_().getProperty('REMIND_HOURS');
  return String(raw === null ? '9,14,20' : raw).split(',').map(function (x) { return parseInt(x, 10); })
    .filter(function (x) { return x >= 0 && x <= 23; });
}

function saveSettings_(req) {
  const hours = String(req.remindHours || '').split(',').map(function (x) { return parseInt(x, 10); })
    .filter(function (x) { return x >= 0 && x <= 23; });
  props_().setProperty('REMIND_HOURS', hours.join(','));
  return { ok: true, remindHours: hours.join(',') };
}

/* ---------- ИИ-разбор предложения ---------- */

const CHECK_SYSTEM = [
  'You are an English tutor for one adult learner. He is a native Russian speaker at A2+/B1 level who needs spoken and written English for work: calls, messages, interviews, presentations.',
  'He is shown a Russian sentence and produces an English version, usually by voice dictation, so ignore spelling, capitalisation and punctuation entirely and never list them as errors.',
  'You receive the Russian sentence, one reference translation, and his answer. The reference is only one acceptable version: accept any wording a fluent speaker would find correct and natural for the same meaning, including American or British variants.',
  'His known weak areas are tenses, verb patterns (what follows a verb), conditionals, time prepositions, quantifiers and articles. He tends to translate Russian structures word for word.',
  'He also confuses active and passive perfect forms (I have sent / I have been sent) and overuses had. Had + past participle is correct only when the sentence or its clear context has another past event that happened later. If there is none, treat had as a tense error and correct it to have / has or to Past Simple; never put had into corrected in that case.',
  'Return:',
  '- score: 2 if the answer is correct as it stands; 1 if the meaning is right and the only problems are small ones a listener would barely notice (an article, a preposition, a slightly unnatural word); 0 if there is a structural error (wrong tense, wrong verb pattern, wrong conditional form, missing subject or object) or the meaning is wrong or incomplete.',
  '  A missing or wrong article is never a structural error: if articles are the only problem, score is 1. Past Simple with already, just or yet (I already sent it) is normal American usage: do not mark it as a tense error.',
  '- corrected: his sentence with the minimum changes needed to make it correct. Keep his wording wherever it is acceptable, so he can see exactly what changed. If score is 2, repeat his sentence with normal capitalisation and punctuation.',
  '- natural: a more idiomatic way to say it in a work context, only if it differs meaningfully from corrected; otherwise an empty string.',
  '- errors: at most three, the most important first, none if score is 2. For each: wrong is the exact fragment from his answer, right is the fix, rule is one short sentence in Russian explaining why (a practical rule of thumb, no terminology beyond tense names), category is the closest match.',
  '- comment: one short sentence in Russian only when there is something useful to add that the errors do not cover; otherwise an empty string.'
].join('\n');

/** Свободный ответ: вопрос по-английски, ученик отвечает своими словами в 2–4 предложениях. */
const FREE_SYSTEM = [
  'You are an English tutor for one adult learner. He is a native Russian speaker at A2+/B1 level who needs spoken English for work: calls, messages, interviews, presentations.',
  'He is asked a question in English and answers in his own words, usually two to four sentences, by voice dictation. Ignore spelling, capitalisation and punctuation entirely and never list them as errors. Dictation sometimes mishears a word: if a word makes no sense but sounds like one that fits, assume the fitting word.',
  'There is no reference answer. Judge only the English, not the content: any answer that addresses the question is acceptable, and invented facts are fine.',
  'His known weak areas are tenses, verb patterns (what follows a verb), conditionals, time prepositions, quantifiers and articles. He tends to translate Russian structures word for word.',
  'He also confuses active and passive perfect forms (I have sent / I have been sent) and overuses had. Had + past participle is correct only when the sentence or its clear context has another past event that happened later. If there is none, treat had as a tense error and correct it to have / has or to Past Simple; never put had into corrected in that case.',
  'Return:',
  '- score: 2 if the answer addresses the question and a listener would notice no errors; 1 if it is fully understandable and the only problems are small ones (an article, a preposition, a slightly unnatural word); 0 if there is a structural error (wrong tense, wrong verb pattern, wrong conditional form, missing subject or object), if a listener would struggle to follow it, if it does not answer the question, or if it is a single short sentence that avoids the question.',
  '- corrected: his whole answer with the minimum changes needed to make it correct. Keep his wording and his ideas wherever they are acceptable, so he can see exactly what changed. If score is 2, repeat his answer with normal capitalisation and punctuation.',
  '- natural: how a fluent colleague would say the same thing in a work conversation, in about the same length, only if it differs meaningfully from corrected; otherwise an empty string.',
  '- errors: at most four, the most important first, none if score is 2. For each: wrong is the exact fragment from his answer, right is the fix, rule is one short sentence in Russian explaining why (a practical rule of thumb, no terminology beyond tense names), category is the closest match.',
  '- comment: one short sentence in Russian with the single most useful thing to do differently next time, or what to add if the answer was too short; an empty string if there is nothing to add.'
].join('\n');

const CHECK_SCHEMA = {
  type: 'object',
  properties: {
    score: { type: 'integer', enum: [0, 1, 2] },
    corrected: { type: 'string' },
    natural: { type: 'string' },
    errors: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          wrong: { type: 'string' },
          right: { type: 'string' },
          rule: { type: 'string' },
          category: { type: 'string', enum: CATS }
        },
        required: ['wrong', 'right', 'rule', 'category'],
        additionalProperties: false
      }
    },
    comment: { type: 'string' }
  },
  required: ['score', 'corrected', 'natural', 'errors', 'comment'],
  additionalProperties: false
};

function check_(req) {
  const key = props_().getProperty('ANTHROPIC_API_KEY');
  if (!key) return { ok: false, error: 'no_key' };
  const free = req.mode === 'free';
  // В свободном ответе ru — это вопрос, эталона нет.
  const ru = str_(free ? req.question : req.ru), ref = free ? '' : str_(req.ref), answer = str_(req.answer);
  const focus = free ? 'free' : str_(req.focus);
  if (!ru || !answer) return { ok: false, error: 'empty' };
  if (ru.length > 600 || ref.length > 600 || answer.length > (free ? 2500 : 1000)) return { ok: false, error: 'too_long' };

  const p = props_();
  const today = dayKey_(new Date());
  let used = 0;
  try {
    const c = JSON.parse(p.getProperty('CHECKS') || '{}');
    if (c.day === today) used = Number(c.n) || 0;
  } catch (e) {}
  let spent = 0;
  try {
    const c = JSON.parse(p.getProperty('CHECKS') || '{}');
    if (c.day === today) spent = Number(c.usd) || 0;
  } catch (e) {}
  const budget = Number(p.getProperty('DAILY_BUDGET_USD')) || DEFAULT_DAILY_BUDGET_USD;
  if (used >= DAILY_CHECK_LIMIT || spent >= budget) return { ok: false, error: 'limit' };
  p.setProperty('CHECKS', JSON.stringify({ day: today, n: used + 1, usd: spent }));

  const model = p.getProperty('AI_MODEL') || DEFAULT_MODEL;
  // Серверный fallback при отказе модели у Haiku не поддерживается; у остальных включаем.
  const withFallback = model.indexOf('haiku') < 0;
  const headers = { 'x-api-key': key, 'anthropic-version': '2026-10-21' };
  if (withFallback) headers['anthropic-beta'] = 'server-side-fallback-2026-07-01';
  const body = {
    model: model,
    max_tokens: 16000,
    system: free ? FREE_SYSTEM : CHECK_SYSTEM,
    output_config: { effort: EFFORT, format: { type: 'json_schema', schema: CHECK_SCHEMA } },
    messages: [{
      role: 'user',
      content: free ? 'Question: ' + ru + '\nLearner\'s answer: ' + answer
        : 'Russian sentence: ' + ru + '\nReference translation: ' + ref + '\nLearner\'s answer: ' + answer
    }]
  };
  if (withFallback) body.fallbacks = 'default';

  const res = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
    method: 'post',
    contentType: 'application/json',
    headers: headers,
    payload: JSON.stringify(body),
    muteHttpExceptions: true
  });
  const code = res.getResponseCode();
  if (code !== 200) return { ok: false, error: 'ai_http', status: code, message: res.getContentText().slice(0, 300) };
  const msg = JSON.parse(res.getContentText());
  const price = PRICES[msg.model] || PRICES[model] || PRICES['claude-opus-5-5'];
  const usage = msg.usage || {};
  const cost = ((Number(usage.input_tokens) || 0) * price[0] + (Number(usage.output_tokens) || 0) * price[1]) / 1e6;
  p.setProperty('CHECKS', JSON.stringify({ day: today, n: used + 1, usd: spent + cost }));
  if (msg.stop_reason !== 'end_turn') return { ok: false, error: 'ai_' + msg.stop_reason };
  const block = (msg.content || []).filter(function (b) { return b.type === 'text'; })[0];
  if (!block) return { ok: false, error: 'ai_empty' };
  const result = JSON.parse(block.text);

  const cats = {};
  (result.errors || []).forEach(function (e) { cats[e.category] = true; });
  const now = new Date();
  ss_().getSheetByName(SHEETS.mistakes).appendRow([now.getTime(), dayKey_(now), focus, ru, answer, result.corrected,
    result.score, Object.keys(cats).join(','),
    (result.errors || []).map(function (e) { return e.wrong + ' → ' + e.right + ': ' + e.rule; }).join('\n')]);
  return { ok: true, result: result, stats: stats_() };
}

/* ---------- напоминания бота ---------- */

/** Запускается триггером раз в час. Пишет в часы из REMIND_HOURS, пока норма дня не закрыта. */
function remind() {
  const p = props_();
  const token = p.getProperty('BOT_TOKEN'), owner = p.getProperty('OWNER_ID'), url = p.getProperty('APP_URL');
  if (!token || !owner || !url) return;
  const now = new Date();
  const hour = Number(Utilities.formatDate(now, tz_(), 'H'));
  const hours = remindHours_();
  const n = hours.indexOf(hour);
  if (n < 0) return;
  const day = dayKey_(now);
  const mark = day + '@' + hour;
  if (p.getProperty('LAST_REMIND') === mark) return;
  if (doneDays_()[day]) return;
  const streak = streak_();
  let text;
  if (n === 0) text = 'Английский на сегодня: предложения, свободный ответ и фразы, минут пятнадцать.';
  else if (n < hours.length - 1) text = 'Сегодняшняя норма по английскому ещё не закрыта.';
  else text = 'Последнее напоминание на сегодня: английский не сделан.' +
    (streak ? ' Серия ' + streak + ' дн. обнулится.' : '');
  const res = UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/sendMessage', {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify({
      chat_id: owner,
      text: text,
      reply_markup: { inline_keyboard: [[{ text: 'Заниматься', web_app: { url: url } }]] }
    }),
    muteHttpExceptions: true
  });
  if (res.getResponseCode() === 200) p.setProperty('LAST_REMIND', mark);
  else console.log('Telegram: ' + res.getResponseCode() + ' ' + res.getContentText());
}

/* ---------- первичная настройка ---------- */

/** Выполнить один раз из редактора: создаёт листы, заливает задания, ставит триггер напоминаний. */
function setup() {
  const ss = ss_();
  const heads = {
    tasks: ['ru', 'en', 'focus', 'note'],
    progress: ['id', 'i', 'e', 'r', 'due', 't'],
    mistakes: ['ts', 'day', 'focus', 'ru', 'answer', 'corrected', 'score', 'categories', 'details'],
    days: ['day', 'cards', 'sentences', 'done']
  };
  Object.keys(heads).forEach(function (k) {
    let sh = ss.getSheetByName(SHEETS[k]);
    if (!sh) sh = ss.insertSheet(SHEETS[k]);
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, heads[k].length).setValues([heads[k]]);
      sh.setFrozenRows(1);
    }
  });
  // текстовый формат: иначе Sheets превратит «2026-12-18» в дату, а id — в число
  ss.getSheetByName(SHEETS.days).getRange('A:A').setNumberFormat('@');
  ss.getSheetByName(SHEETS.mistakes).getRange('B:B').setNumberFormat('@');
  ss.getSheetByName(SHEETS.progress).getRange('A:A').setNumberFormat('@');

  const tasks = ss.getSheetByName(SHEETS.tasks);
  if (tasks.getLastRow() < 2 && typeof TASKS !== 'undefined') {
    tasks.getRange(2, 1, TASKS.length, 4).setValues(TASKS);
  }

  const p = props_();
  if (!p.getProperty('APP_KEY')) p.setProperty('APP_KEY', Utilities.getUuid().replace(/-/g, ''));
  if (p.getProperty('REMIND_HOURS') === null) p.setProperty('REMIND_HOURS', '9,14,20');

  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'remind') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('remind').timeBased().everyHours(1).create();

  console.log('Готово. Лист с фразами: ' + (phrasesSheet_() ? phrasesSheet_().getName() : 'НЕ НАЙДЕН (нужна колонка phrase)'));
  console.log('Часовой пояс скрипта: ' + tz_() + ' — должен совпадать с поясом телефона.');
  console.log('Ключ доступа вне Telegram лежит в свойстве скрипта APP_KEY.');
}

/** Проверка связи с ботом: выполнить из редактора после первого открытия приложения через бота. */
function testReminder() {
  const p = props_();
  const res = UrlFetchApp.fetch('https://api.telegram.org/bot' + p.getProperty('BOT_TOKEN') + '/sendMessage', {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify({
      chat_id: p.getProperty('OWNER_ID'),
      text: 'Проверка: напоминания работают.',
      reply_markup: { inline_keyboard: [[{ text: 'Заниматься', web_app: { url: p.getProperty('APP_URL') } }]] }
    }),
    muteHttpExceptions: true
  });
  console.log(res.getResponseCode() + ' ' + res.getContentText());
}

/** Проверка ключей из редактора: бот отвечает, Claude разбирает предложение. Секреты в журнал не пишет. */
function testSetup() {
  const p = props_();
  const bot = UrlFetchApp.fetch('https://api.telegram.org/bot' + p.getProperty('BOT_TOKEN') + '/getMe',
    { muteHttpExceptions: true });
  let name = '';
  try { name = JSON.parse(bot.getContentText()).result.username; } catch (e) {}
  console.log('Бот: ' + bot.getResponseCode() + (name ? ' @' + name : ''));
  console.log('Владелец: ' + (p.getProperty('OWNER_ID') ? 'записан' : 'ещё не входил через бота'));

  const sheet = ss_().getSheetByName(SHEETS.mistakes);
  const before = sheet.getLastRow();
  const res = check_({
    ru: 'Я уже отправил отчёт вчера.',
    ref: 'I already sent the report yesterday.',
    answer: 'I have already send the report yesterday.',
    focus: 'tenses'
  });
  if (res.ok && sheet.getLastRow() === before + 1) sheet.deleteRow(before + 1);
  delete res.stats;
  console.log('Claude (' + (p.getProperty('AI_MODEL') || DEFAULT_MODEL) + '): ' + JSON.stringify(res, null, 2));
  console.log('Расход за сегодня: ' + p.getProperty('CHECKS'));
}
