// Локальная имитация среды Apps Script: загружает backend/*.gs как есть и подменяет сервисы Google.
// Нужна только для разработки и тестов; в продакшене не используется.
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const crypto = require("crypto");

function signed(buf){ return Array.from(buf).map(b => (b > 127 ? b - 256 : b)); }
function unsigned(arr){ return Buffer.from(arr.map(b => b & 255)); }

function makeSheet(name, rows){
  const data = rows || [];
  const range = (r, c, nr, nc) => ({
    getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => (data[r-1+i] || [])[c-1+j] ?? "")),
    setValues: v => v.forEach((row, i) => { data[r-1+i] = data[r-1+i] || []; row.forEach((x, j) => { data[r-1+i][c-1+j] = x; }); }),
    clearContent: () => { for(let i = 0; i < nr; i++){ if(data[r-1+i]) for(let j = 0; j < nc; j++) data[r-1+i][c-1+j] = ""; }
      while(data.length && data[data.length-1].every(x => x === "")) data.pop(); },
    setNumberFormat: () => {}
  });
  return {
    _data: data,
    getName: () => name,
    getLastRow: () => data.length,
    getLastColumn: () => data.reduce((m, r) => Math.max(m, r.length), 0),
    getDataRange: () => ({ getValues: () => data.map(r => r.slice()) }),
    getRange: (r, c, nr, nc) => typeof r === "string" ? { setNumberFormat: () => {} } : range(r, c, nr || 1, nc || 1),
    appendRow: row => { data.push(row.slice()); },
    setFrozenRows: () => {}
  };
}

function load(opts){
  opts = opts || {};
  const sheets = {};
  const order = [];
  const addSheet = (name, rows) => { sheets[name] = makeSheet(name, rows); order.push(name); return sheets[name]; };
  Object.keys(opts.sheets || {}).forEach(n => addSheet(n, opts.sheets[n]));
  const store = Object.assign({}, opts.props);
  const sent = [];
  const pad = n => String(n);
  const ss = {
    getSheetByName: n => sheets[n] || null,
    getSheets: () => order.map(n => sheets[n]),
    insertSheet: n => addSheet(n, [])
  };
  const props = {
    getProperty: k => (k in store ? store[k] : null),
    setProperty: (k, v) => { store[k] = String(v); }
  };
  const sandbox = {
    console,
    SpreadsheetApp: { getActiveSpreadsheet: () => ss, openById: () => ss },
    PropertiesService: { getScriptProperties: () => props },
    LockService: { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) },
    Session: { getScriptTimeZone: () => "local" },
    ScriptApp: { getProjectTriggers: () => [], deleteTrigger: () => {},
      newTrigger: () => ({ timeBased: () => ({ everyHours: () => ({ create: () => {} }) }) }) },
    ContentService: { MimeType: { JSON: "json" },
      createTextOutput: t => ({ _text: t, setMimeType(){ return this; } }) },
    Utilities: {
      newBlob: s => ({ getBytes: () => signed(Buffer.from(String(s), "utf8")) }),
      computeHmacSha256Signature: (value, key) => signed(crypto.createHmac("sha256", unsigned(key)).update(unsigned(value)).digest()),
      formatDate: (d, tz, f) => f === "H" ? pad(d.getHours()) : d.getFullYear() + "-" + (d.getMonth()+1) + "-" + d.getDate(),
      getUuid: () => crypto.randomUUID()
    },
    UrlFetchApp: { fetch: (url, o) => {
      const body = JSON.parse(o.payload);
      sent.push({ url, headers: o.headers, body });
      const reply = (opts.fetch || defaultFetch)(url, body);
      return { getResponseCode: () => reply.code || 200, getContentText: () => JSON.stringify(reply.body) };
    } }
  };
  vm.createContext(sandbox);
  const dir = path.join(__dirname, "..", "backend");
  // const/let верхнего уровня в vm не попадают в глобальный объект — собираем файлы в один скрипт
  const src = ["Tasks.gs", "Code.gs"].map(f => fs.readFileSync(path.join(dir, f), "utf8")).join("\n") +
    "\n;({ doPost, doGet, setup, remind, merge_, verifyInitData_, streak_, TASKS });";
  const api = vm.runInContext(src, sandbox, { filename: "backend.gs" });
  api.post = body => JSON.parse(api.doPost({ postData: { contents: JSON.stringify(body) } })._text);
  return { api, sheets, props: store, sent };
}

// Заглушка Claude: «верно», если ответ совпал с эталоном без учёта регистра и пунктуации.
function defaultFetch(url, body){
  if(url.indexOf("api.telegram.org") >= 0) return { body: { ok: true } };
  const text = body.messages[0].content;
  if(text.indexOf("Question: ") === 0){
    const a = (/Learner's answer: ([\s\S]*)/.exec(text) || [])[1] || "";
    const ok = a.split(/\s+/).length >= 8;
    const r = ok ? { score: 2, corrected: a, natural: "", errors: [], comment: "" }
      : { score: 0, corrected: a, natural: "", comment: "Тестовая заглушка: ответ слишком короткий.",
          errors: [{ wrong: a, right: a, rule: "Тестовое правило.", category: "verb_patterns" }] };
    return { body: { model: body.model, usage: { input_tokens: 900, output_tokens: 600 }, stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify(r) }] } };
  }
  const ref = (/Reference translation: (.*)/.exec(text) || [])[1] || "";
  const ans = (/Learner's answer: ([\s\S]*)/.exec(text) || [])[1] || "";
  const norm = s => s.toLowerCase().replace(/[^a-z0-9' ]/g, "").replace(/\s+/g, " ").trim();
  const same = norm(ref) === norm(ans);
  const result = same
    ? { score: 2, corrected: ref, natural: "", errors: [], comment: "" }
    : { score: 0, corrected: ref, natural: "", comment: "Тестовая заглушка: сравниваю с эталоном.",
        errors: [{ wrong: ans.split(" ").slice(0, 3).join(" "), right: ref.split(" ").slice(0, 3).join(" "),
          rule: "Тестовое правило: так звучит эталон.", category: "tenses" }] };
  return { body: { model: body.model, usage: { input_tokens: 800, output_tokens: 400 }, stop_reason: "end_turn", content: [{ type: "thinking", thinking: "" }, { type: "text", text: JSON.stringify(result) }] } };
}

module.exports = { load };
