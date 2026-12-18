// Локальный стенд: статика + /api, за которым работает настоящий код backend/*.gs с поддельной таблицей.
// Запуск: node dev/server.js  →  http://localhost:8787
const http = require("http");
const fs = require("fs");
const path = require("path");
const { load } = require("./gas");

const PORT = process.env.PORT || 8787;
const ROOT = path.join(__dirname, "..");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json" };

const gas = load({
  props: { APP_KEY: "dev", ANTHROPIC_API_KEY: "test", BOT_TOKEN: "test", APP_URL: "http://localhost:" + PORT },
  sheets: { Phrases: [
    ["phrase", "translation", "situation", "example", "topic"],
    ["Let's circle back to this later.", "Давайте вернёмся к этому позже.", "Обсуждение зашло в тупик", "Let's circle back to this later, once we have the numbers.", "Созвоны"],
    ["Could you walk me through it?", "Не могли бы вы объяснить по шагам?", "Нужно понять процесс", "Could you walk me through the onboarding flow?", "Созвоны"],
    ["I'll get back to you by Friday.", "Я вернусь с ответом до пятницы.", "Нужно время на ответ", "I'll get back to you by Friday with a full estimate.", "Переписка"],
    ["Just a quick follow-up on my last email.", "Коротко напоминаю о своём прошлом письме.", "Нет ответа на письмо", "", "Переписка"],
    ["That's a fair point.", "Справедливое замечание.", "Соглашаетесь с возражением", "That's a fair point, let me rethink the timeline.", ""]
  ] }
});
gas.api.setup();

http.createServer((req, res) => {
  if(req.url === "/api" && req.method === "POST"){
    let raw = "";
    req.on("data", c => { raw += c; });
    req.on("end", () => {
      const out = gas.api.doPost({ postData: { contents: raw } })._text;
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(out);
    });
    return;
  }
  const rel = decodeURIComponent(req.url.split("?")[0]);
  const file = path.normalize(path.join(ROOT, rel === "/" ? "index.html" : rel));
  if(!file.startsWith(ROOT + path.sep) || /[\\/](\.git|dev|backend)[\\/]/.test(file)){ res.writeHead(403); res.end(); return; }
  fs.readFile(file, (err, buf) => {
    if(err){ res.writeHead(404); res.end("not found"); return; }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-store" });
    res.end(buf);
  });
}).listen(PORT, () => console.log("http://localhost:" + PORT));
