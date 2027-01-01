// Misst, wie lange das Laden eines Videos dauert und womit die Zeit vergeht (Schritte „Datei lesen“, „Ton lesen“,
// „Ton auswerten“, Vorschaubilder) und wie viel dabei aus der Datei gelesen wird. Seite der App in Chrome mit Handy-Maßen.
// Aufruf: node tools/smoke/ladezeit.mjs <video> [<video> …]      SP_BREMSE=4 bremst den Prozessor (4 ≈ Mittelklasse-Handy)
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { inRuhe } from './tippen.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const DIRS = [path.join(ROOT, 'android/app/src/main/assets'), path.join(ROOT, 'android/model/src/main/assets')];
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', txt: 'text/plain', wasm: 'application/wasm', woff2: 'font/woff2', onnx: 'application/octet-stream', mp4: 'video/mp4', svg: 'image/svg+xml' };
const CHROME = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'].find(p => fs.existsSync(p));
const CSP = (fs.readFileSync(path.join(ROOT, 'android/app/src/main/java/de/schnittplatz/app/AssetServer.java'), 'utf8').match(/String CSP = "([^"]+)"/) || [])[1];
const BREMSE = +(process.env.SP_BREMSE || 1);
const files = process.argv.slice(2);
if (!files.length) { console.error('Aufruf: node tools/smoke/ladezeit.mjs <video> …'); process.exit(2); }

const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'), rel = decodeURIComponent(u.pathname).replace(/^\/assets\//, '');
  if (!u.pathname.startsWith('/assets/www/') || rel.includes('..')) { res.writeHead(404).end(); return; }
  const file = DIRS.map(d => path.join(d, rel)).find(f => fs.existsSync(f) && fs.statSync(f).isFile());
  if (!file) { res.writeHead(404).end(); return; }
  const head = { 'content-type': MIME[path.extname(file).slice(1)] || 'application/octet-stream', 'cache-control': 'no-store' };
  if (file.endsWith('.html')) head['content-security-policy'] = CSP;
  res.writeHead(200, head); fs.createReadStream(file).pipe(res);
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
const out = [];
for (const file of files) {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.6, isMobile: true, hasTouch: true });
  const page = inRuhe(await ctx.newPage());
  page.on('pageerror', e => console.log('Fehler der Seite:', String(e && e.message || e)));
  await page.addInitScript(() => {
    window.SPAppNative = { info: () => JSON.stringify({ version: 'test', build: 0, model: 'x', webview: 'chrome' }), hasKey: () => false, keepScreenOn() {}, immersive() {}, openSettings() {}, saveBegin: () => 's', saveChunk: () => true, saveEnd: () => '', shareLast: () => false, claude() {}, claudeCancel() {}, askKey() {} };
    // Was wird aus der Datei gelesen? (Stücke und Bytes; nur Stücke aus großen Dateien zählen)
    const M = (window.__lese = { n: 0, bytes: 0, ganz: 0 });
    const sl = Blob.prototype.slice, ab = Blob.prototype.arrayBuffer;
    Blob.prototype.slice = function (...a) { const b = sl.apply(this, a); if (this.size > 5e6) b.__teil = true; return b; };
    Blob.prototype.arrayBuffer = function () { const z = this.__teil || this.size > 5e6; if (this.__teil) { M.n++; M.bytes += this.size; } else if (this.size > 5e6) { M.ganz++; M.bytes += this.size; } const t = performance.now(), p = ab.call(this); if (z) p.then(() => { M.ms = (M.ms || 0) + performance.now() - t; }, () => {}); return p; };
  });
  await page.goto(`${base}/assets/www/index.html`);
  await page.waitForFunction(() => window.SP && window.SP.ready === true, null, { timeout: 120000 });
  if (BREMSE > 1) { const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: BREMSE }); }
  await page.evaluate(() => {
    const T = (window.__zeit = { t0: 0, schritte: [], fertig: 0, bilder: 0, nBilder: 0, mobil: window.SP.isMobile() });
    // Nur die gewählte Datei zählt (beim Start lädt die Seite nebenher ihr Beispiel)
    window.SP.on('import', e => { const t = performance.now(); if (e.name === window.__name && !T.id) { T.id = e.id; T.t0 = t; } if (e.id !== T.id) return; if (e.done) T.fertig = t; else if (!T.schritte.length || T.schritte[T.schritte.length - 1].s !== e.step) T.schritte.push({ s: e.step, t }); });
    window.SP.on('thumb', A => { if (A.id !== T.id) return; T.bilder = performance.now(); T.nBilder = A.thumbs.length; });
  });
  await page.evaluate(n => { window.__name = n; }, path.basename(file));
  await page.waitForFunction(() => !(window.SP.importing && window.SP.importing()), null, { timeout: 120000 });
  await page.evaluate(() => { window.__lese.n = 0; window.__lese.bytes = 0; window.__lese.ganz = 0; window.__lese.ms = 0; });
  const chooser = page.waitForEvent('filechooser');
  await page.locator('#ef-waehlen').first().tap();
  const t0 = Date.now();
  await (await chooser).setFiles(file);
  await page.waitForFunction(() => window.__zeit.fertig > 0, null, { timeout: 1800000 });
  const wand = (Date.now() - t0) / 1000;
  // Vorschaubilder laufen danach weiter: warten, bis 3 s lang keines mehr kommt
  for (let last = -1, still = 0; still < 6; ) { const n = await page.evaluate(() => window.__zeit.nBilder); if (n === last) still++; else { still = 0; last = n; } await page.waitForTimeout(500); }
  const r = await page.evaluate(() => {
    const T = window.__zeit, A = window.SP.A.get(T.id);
    return { T, lese: window.__lese, dur: A && A.dur, w: A && A.w, h: A && A.h, ton: A && A.audio ? { rate: A.audio.sampleRate, ch: A.audio.numberOfChannels, sek: A.audio.duration } : null, codecs: A && A.webcodecs };
  });
  const S = r.T.schritte.map((x, i) => ({ schritt: x.s, sek: +(((r.T.schritte[i + 1] ? r.T.schritte[i + 1].t : r.T.fertig) - x.t) / 1000).toFixed(2) }));
  const row = { datei: path.basename(file), MB: +(fs.statSync(file).size / 1e6).toFixed(0), dauer: r.dur && +r.dur.toFixed(1), bild: `${r.w}×${r.h}`, mobil: r.T.mobil, bremse: BREMSE, ladenSek: +((r.T.fertig - r.T.t0) / 1000).toFixed(2), wandSek: +wand.toFixed(2), schritte: S, bilderDanachSek: r.T.bilder ? +((r.T.bilder - r.T.fertig) / 1000).toFixed(2) : 0, nBilder: r.T.nBilder, gelesen: { stuecke: r.lese.n, ganz: r.lese.ganz, MB: +(r.lese.bytes / 1e6).toFixed(1), sek: +((r.lese.ms || 0) / 1000).toFixed(2) }, ton: r.ton };
  console.log(JSON.stringify(row));
  out.push(row);
  await ctx.close();
}
await browser.close(); server.close();
fs.mkdirSync(path.join(ROOT, 'tools/smoke/out'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'tools/smoke/out/ladezeit.json'), JSON.stringify(out, null, 1));
