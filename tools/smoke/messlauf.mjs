// Werkbank für den Messlauf: lässt die Seite der App in Chrome beide Prüfmuster rechnen (Zahnrad → Messlauf), ohne den
// ganzen Smoke-Test, und legt die Dateien ab:
//   tools/smoke/out/muster-export.mp4     Bild, Farbe, Ton      → python3 tools/quality/measure.py … --muster
//   tools/smoke/out/uebergang-export.mp4  Übergänge an Schnitten → python3 tools/quality/measure_transitions.py …
//
//   node tools/smoke/messlauf.mjs                       beide messen lassen (wie auf GitHub)
//   SP_VARIANTE=datei.js node tools/smoke/messlauf.mjs  mit eigenem Code, der vor dem Messlauf in der Seite läuft
//   SP_NAME=vorher node tools/smoke/messlauf.mjs        Dateien als muster-export-vorher.mp4 und uebergang-export-vorher.mp4
//   SP_DEBUG=1 …                                        zeigt am Ende window.__dbg (was eine SP_VARIANTE mitgeschrieben hat)
//   SP_MESSEN=0 …                                       nur rechnen, nicht messen
//
// Vorher: python3 tools/prepare_assets.py --no-model (das Sprachmodell braucht der Messlauf nicht)
import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const OUT = path.join(ROOT, 'tools/smoke/out');
const DIR = path.join(ROOT, 'android/app/src/main/assets');
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', wasm: 'application/wasm', woff2: 'font/woff2', mp4: 'video/mp4', svg: 'image/svg+xml' };
const CHROME = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'].find(p => fs.existsSync(p));
const variant = process.env.SP_VARIANTE ? fs.readFileSync(process.env.SP_VARIANTE, 'utf8') : '';
const tag = process.env.SP_NAME ? '-' + process.env.SP_NAME.replace(/[^\w-]/g, '') : '';

const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/assets\//, '');
  const file = path.join(DIR, rel);
  if (rel.includes('..') || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(file).slice(1)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(file).pipe(res);
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
console.log(`Chrome ${browser.version()}`);
const page = await browser.newPage({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.6, isMobile: true, hasTouch: true });
const errors = [];
page.on('pageerror', e => errors.push(String(e && e.message || e)));
page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|csp-probe\.invalid/.test(m.text())) errors.push('console: ' + m.text()); });
// Brücke der App wie im Smoke-Test: Sichern stückweise, Ort wie MediaSaver
await page.addInitScript(() => {
  try { localStorage.setItem('sp-einfach', JSON.stringify({ aussehen: 2, modus: 'profi' })); } catch (e) { /* ohne Speicher */ }
  const T = (window.__t = { saves: {} });
  window.SPAppNative = {
    info: () => '{}', hasKey: () => false, keepScreenOn() {}, immersive() {}, openSettings() {},
    saveBegin: (name, mime) => { const id = 's' + Object.keys(T.saves).length; T.saves[id] = { name, mime, bytes: 0, done: null }; return id; },
    saveChunk: (id, b64) => { T.saves[id].bytes += atob(b64).length; return true; },
    saveEnd: (id, ok) => { T.saves[id].done = ok; return ok ? 'Filme/Schnittplatz' : ''; },
  };
});
await page.goto(`${base}/assets/www/index.html`);
await page.waitForFunction(() => window.SP && window.SP.ready === true, null, { timeout: 120000 });
if (variant) await page.evaluate(variant);

const t0 = Date.now();
const m = await page.evaluate(async () => {
  const run = window.__spApp.measure();
  for (let i = 0; i < 50 && !document.querySelector('.ask .primary'); i++) await new Promise(r => setTimeout(r, 20));
  document.querySelector('.ask .primary').click();
  const r = await run;
  if (!r.ok) return { ok: false, why: r.why };
  window.__blobs = [r.blob, r.ueb.blob];
  const done = document.querySelector('.ask'); const told = done ? done.textContent : ''; if (done) document.querySelector('.ask .primary').click();
  return { ok: true, told, sec: [r.sec, r.ueb.sec], names: [r.name, r.ueb.name], check: [r.check, r.ueb.check], report: r.ueb.report, segs: window.SP.tl.segs.length };
});
if (!m.ok) { console.error('Messlauf gescheitert:', m.why, errors.join(' | ')); await browser.close(); server.close(); process.exit(1); }
console.log(`Messlauf in ${((Date.now() - t0) / 1000).toFixed(1)} s: Muster ${m.sec[0].toFixed(1)} s, Übergänge ${m.sec[1].toFixed(1)} s (${m.segs} Abschnitte)`);
console.log('Hinweis der App:', m.told.slice(0, 260));
for (const [i, c] of m.check.entries()) if (c.length) console.log(`Dateiprüfung der App (${i ? 'Übergänge' : 'Muster'}):`, c.join(' | '));
fs.mkdirSync(OUT, { recursive: true });
for (const [i, file] of [`muster-export${tag}.mp4`, `uebergang-export${tag}.mp4`].entries()) {
  const size = await page.evaluate(i => window.__blobs[i].size, i), fd = fs.openSync(path.join(OUT, file), 'w');
  for (let o = 0; o < size; o += 3 << 20) {
    const b64 = await page.evaluate(async ([i, a, b]) => { const u = new Uint8Array(await window.__blobs[i].slice(a, b).arrayBuffer()); let s = ''; for (let k = 0; k < u.length; k += 32768) s += String.fromCharCode.apply(null, u.subarray(k, k + 32768)); return btoa(s); }, [i, o, Math.min(size, o + (3 << 20))]);
    fs.writeSync(fd, Buffer.from(b64, 'base64'));
  }
  fs.closeSync(fd);
  console.log(`  ${file}: ${(size / 1e6).toFixed(2)} MB`);
}
if (errors.length) console.log('Fehler in der Seite:', errors.join(' | '));
if (process.env.SP_DEBUG) console.log(JSON.stringify(await page.evaluate(() => window.__dbg || null)));   // was eine SP_VARIANTE mitgeschrieben hat
await browser.close();
server.close();
if (process.env.SP_MESSEN !== '0') {
  const py = (args, name) => { try { console.log(execFileSync('python3', args, { cwd: ROOT, encoding: 'utf8' })); } catch (e) { console.log(e.stdout || ''); console.log(`${name}: nicht bestanden`); process.exitCode = 1; } };
  py(['tools/quality/measure_transitions.py', path.join(OUT, `uebergang-export${tag}.mp4`), '--opus-erlaubt', '--name', `Übergänge (Chrome)${tag}`], 'Übergänge');
}
