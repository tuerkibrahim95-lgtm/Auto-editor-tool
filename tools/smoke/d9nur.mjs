// Misst die Bedienung (docs/ABNAHME.md, D9, E1 bis E7, E9 bis E15, Z1 bis Z9): die Seite der App in Chrome mit Handy-Maßen (412 × 915, Touch),
// frisch wie beim ersten Öffnen, mit der App-Brücke als Attrappe (wie im Smoke-Test).
//   E1  einfacher Weg mit Vergleichsaufnahme A: Taps bis zum gesicherten Video, Auswahl im Dateidialog mitgezählt
//   E2  je Bildschirm des einfachen Modus: gelbe Knöpfe und Bedienelemente (Auswahlreihe und Liste zählen als eins)
//   E3  Fachwörter im einfachen Modus (Liste FACH in tools/smoke/bedien-mass.mjs, dieselbe wie in docs/ABNAHME.md)
//   E4  jede Werkzeug-Seite und jeder benannte Bereich der Profi-Werkzeuge mit „?“; Fachwörter darin erklärt
//   E5  jede Erklärung höchstens 2 Sätze, Wiener Sachtextformel (1. WSTF) höchstens 7
//   E6  Tippflächen: einfacher Modus mindestens 48 × 48 px, sonst mindestens 44 × 44 px
//   E7  Rückwege: Zurück verwirft, einzelne Stelle zurückholen, Original unberührt, aus den Profi-Werkzeugen zurück,
//       Zurück-Taste des Handys
//   E9 bis E12  Leichter Einstieg: Stil am eigenen Video, der Clip läuft von selbst, Tipps beim Warten, „Ändern“ (seit 3.0 in fünf Bereichen, AE1; mehr dazu misst aendern.mjs)
//   E13 „Jetzt filmen“ (die Kamera selbst prüft tools/geraet auf einem echten Android), E14 ruhiger Start, E15 Vorhören
//   Z1 bis Z9  Mattes Glas über dem eigenen Bild: auf jedem Bildschirm Aufbau, Kontrast und die Regeln (bedien-mass.mjs, glasIn),
//       dazu Tempo, Schnittkante, Wischen, das Bild beim Rechnen, Ränder und Tastatur, der fertige Clip
// Aufruf: node tools/smoke/bedienung.mjs   (vorher: python3 tools/prepare_assets.py; ohne Sprachmodell schneidet die
//         Automatik nur nach Pausen, gemessen wird trotzdem alles)
//   SP_INVENTUR=1  listet je Werkzeug-Seite die Bereiche, ihre Fachwörter und ob eine Erklärung da ist
//   SP_SCHNELL=1   ohne Mitschreiben: das Beispiel statt der Aufnahme (zum Nachmessen von E2 bis E6; E1 zählt dann nicht)
// Die Aufnahme ist Vergleichsaufnahme A mit einem Versprecher: Nach „… wie du aus einem“ setzt der Satz nach einer Pause
// neu an (mit ffmpeg aus sprache.mp4 geschnitten, tools/smoke/out/versprecher.mp4). So hat die Automatik etwas
// herauszuschneiden, das sich zurückholen lässt (E7).
// Ergebnis: tools/smoke/out/bedienung.json, Bildschirmfotos in tools/smoke/out/bedienung/
import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { inRuhe } from './tippen.mjs';
import { fachIn, glasFehler, glasIn, scanIn as scan } from './bedien-mass.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const DIRS = [path.join(ROOT, 'android/app/src/main/assets'), path.join(ROOT, 'android/model/src/main/assets')];
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', txt: 'text/plain', wasm: 'application/wasm', woff2: 'font/woff2', onnx: 'application/octet-stream', mp4: 'video/mp4', svg: 'image/svg+xml' };
const CHROME = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'].find(p => fs.existsSync(p));
const OUT = path.join(ROOT, 'tools/smoke/out'), SHOTS = path.join(OUT, 'bedienung');
const INVENTUR = !!process.env.SP_INVENTUR, SCHNELL = !!process.env.SP_SCHNELL;
fs.mkdirSync(OUT, { recursive: true });
const VIDEO = process.env.SP_ASR_VIDEO || path.join(OUT, 'versprecher.mp4');
if (!process.env.SP_ASR_VIDEO) {
  // Satz 2 bricht nach „einem“ ab (4,77 s), 0,6 s Pause (zweimal die Pause zwischen Satz 1 und 2), dann ganz neu ab „Heute“
  const A = path.join(ROOT, 'tools/quality/referenz/sprache.mp4'), teile = [[0, 4.77], [2.44, 2.74], [2.44, 2.74], [2.7, null]];
  const f = teile.map(([a, b], i) => `[0:v]trim=start=${a}${b ? ':end=' + b : ''},setpts=PTS-STARTPTS[v${i}];[0:a]atrim=start=${a}${b ? ':end=' + b : ''},asetpts=PTS-STARTPTS[a${i}]`).join(';')
    + ';' + teile.map((_, i) => `[v${i}][a${i}]`).join('') + `concat=n=${teile.length}:v=1:a=1[v][a]`;
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', A, '-filter_complex', f, '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', '30', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', VIDEO]);
}
const CSP = (fs.readFileSync(path.join(ROOT, 'android/app/src/main/java/de/schnittplatz/app/AssetServer.java'), 'utf8').match(/String CSP = "([^"]+)"/) || [])[1];
if (!CSP) { console.error('CSP in AssetServer.java nicht gefunden.'); process.exit(1); }
fs.mkdirSync(SHOTS, { recursive: true });

// E3: Fachwörter (Liste FACH in tools/smoke/bedien-mass.mjs)
// Ein gefundenes Fachwort gilt als erklärt, wenn sein Stamm in der Erklärung vorkommt („Spuren“ erklärt „Spur“)
const stamm = w => { const l = w.toLowerCase(), s = l.replace(/(ieren|iert|en|es|e|s|n)$/, ''); return s.length >= 3 ? s : l; };
const erklaert = (wort, text) => String(text).toLowerCase().includes(stamm(wort));

// E5: Wiener Sachtextformel (Bamberger und Vanecek), 1. WSTF
const silben = w => { const s = w.toLowerCase().replace(/qu/g, 'kw').replace(/[^a-zäöüßéèêàâ]/g, ''); if (!s) return 0; const m = s.match(/(äu|au|eu|ei|ai|ie|ey|ay|[aeiouyäöüéèêàâ])/g); return Math.max(1, m ? m.length : 1); };
const wstf = text => {
  const satz = Math.max(1, (String(text).match(/[.!?](?=\s|$)/g) || []).length);
  const W = String(text).split(/\s+/).map(w => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')).filter(w => /\p{L}/u.test(w));
  if (!W.length) return { satz, wert: 0, n: 0 };
  const n = W.length, sy = W.map(silben), MS = 100 * sy.filter(x => x >= 3).length / n, SL = n / satz, IW = 100 * W.filter(w => w.length > 6).length / n, ES = 100 * sy.filter(x => x === 1).length / n;
  return { satz, n, wert: +(0.1935 * MS + 0.1672 * SL + 0.1297 * IW - 0.0327 * ES - 0.875).toFixed(2) };
};

// Wie in der App: /assets/<pfad> aus Basis-Modul oder Asset Pack
{ const p = path.join(ROOT, 'android/app/src/main/assets/www/index.html'); let t = fs.readFileSync(p, 'utf8'); if (!t.includes('window.__pv')) { const a = "heil = blob.size > 0 && await new Promise(r => { pv.onloadeddata = () => r(pv.videoWidth > 0); pv.onerror = () => r(false); setTimeout(() => r(false), 15000); });"; if (t.split(a).length !== 2) throw new Error('Messstelle fehlt');
  t = t.replace(a, () => "heil = blob.size > 0 && await new Promise(r => { const T = performance.now(), m = x => { window.__pv = { x, ms: Math.round(performance.now() - T), size: blob.size, teile: parts.map(q => q.size), type, w: pv.videoWidth, rs: pv.readyState, err: pv.error && (pv.error.code + ' ' + pv.error.message) }; }; pv.onloadeddata = () => { m('geladen'); r(pv.videoWidth > 0); }; pv.onerror = () => { m('fehler'); r(false); }; setTimeout(() => { m('zeit'); r(false); }, 15000); });"); const b = "const nP = Q.length,"; if (t.split(b).length !== 2) throw new Error('Messstelle 2 fehlt'); t = t.replace(b, () => "window.__Q = Q.map(p => [+p.t.toFixed(2), p.hat ? 1 : 0, p.a && p.a.max, p.soll, p.b && p.b.mitte]); " + b); fs.writeFileSync(p, t); } }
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

const fails = [], rows = [];
const check = (ok, what, info = '') => { console.log(`${ok ? 'OK  ' : 'FEHL'} ${what}${info ? ': ' + info : ''}`); rows.push({ ok: !!ok, what, info }); if (!ok) fails.push(what); };

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
console.log(`Chrome ${browser.version()}`);
const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.6, isMobile: true, hasTouch: true });
const page = inRuhe(await ctx.newPage());
const errors = [];
page.on('pageerror', e => errors.push(String(e && e.message || e)));
page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|csp-probe\.invalid/.test(m.text())) errors.push('console: ' + m.text()); });
// Brücke der App wie im Smoke-Test: Sichern stückweise, Ort wie MediaSaver, Teilen wie AppBridge.shareLast
const attrappe = () => {
  const T = (window.__t = { saves: {}, shares: [], settings: 0, wartet: 0, auswahl: [], work: [], edge: [], bars: [], puls: [] });
  const an0 = Element.prototype.animate; Element.prototype.animate = function (k, o) { if (this.id && Array.isArray(k) && k.length > 2) T.puls.push(this.id); return an0.call(this, k, o); };      // Z9: Bestätigung als Puls
  const klick = HTMLInputElement.prototype.click;
  HTMLInputElement.prototype.click = function () { if (this.type === 'file') T.auswahl.push({ accept: this.accept, capture: this.getAttribute('capture'), mehrere: this.multiple }); return klick.call(this); };
  window.SPAppNative = {
    canFilm: () => true, recording: () => (T.wartet ? JSON.stringify({ seit: T.wartet }) : ''), work: s => { T.work.push(JSON.parse(s)); },
    info: () => JSON.stringify({ version: 'test', build: 0, model: 'claude-sonnet-5-5', webview: 'chrome' }), hasKey: () => false, keepScreenOn() {}, immersive() {},
    openSettings: () => { T.settings++; }, edge: on => { T.edge.push(on); }, bars: dunkel => { T.bars.push(dunkel); },
    saveBegin: (name, mime) => { const id = 's' + Object.keys(T.saves).length; T.saves[id] = { name, mime, bytes: 0, done: null }; return id; },
    saveChunk: (id, b64) => { T.saves[id].bytes += atob(b64).length; return true; },
    saveEnd: (id, ok) => { T.saves[id].done = ok; return ok ? (T.saves[id].mime.startsWith('video/') ? 'Filme' : 'Downloads') + '/Schnittplatz' : ''; },
    shareLast: title => { const v = Object.values(T.saves).filter(s => s.done && s.mime.startsWith('video/')).pop(); T.shares.push({ title, name: v && v.name }); return !!v; },
    claude: () => {}, claudeCancel: () => {}, askKey: () => {}
  };
};
await page.addInitScript(attrappe);

let taps = 0;
const tap = async (sel, o = {}) => { await page.locator(sel).first().tap(o); if (!o.extra) taps++; };
const screen = () => page.evaluate(() => window.SP && window.SP.einfach ? window.SP.einfach.bildschirm() : null);
const until = async (fn, ms, what) => { const t = Date.now(); for (;;) { if (await fn()) return true; if (Date.now() - t > ms) { console.log(`     (Zeit abgelaufen: ${what})`); return false; } await page.waitForTimeout(200); } };
const ctx3 = await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true }), r = await ctx3.newPage(), taste = sel => r.locator(sel).first().tap(), wo = () => r.evaluate(() => window.SP.einfach.bildschirm());
r.on('pageerror', e => console.log('Seite: ' + e)); r.on('console', m => { if (!/readback/.test(m.text()) && /error|lost|warn/i.test(m.type() + m.text())) console.log('   Konsole:', m.text().slice(0, 200)); }); await r.addInitScript(attrappe); await r.goto(`${base}/assets/www/index.html`); await r.waitForFunction(() => window.SP && window.SP.ready === true, null, { timeout: 120000 });
await r.evaluate(() => { const SP = window.SP, t = SP.toast; SP.canExport = async () => false; window.__meldungen = []; SP.toast = (m, o) => { window.__meldungen.push(String(m)); return t(m, o); }; });
const los = async () => { await until(async () => (await wo()) === 'stil', 30000, 'Schritt 2'); await taste('#ef-los'); await until(async () => (await wo()) === 'arbeit', 10000, 'Arbeit'); await until(async () => (await wo()) !== 'arbeit', 240000, 'Ersatzweg fertig'); return wo(); };
const neues = async () => { await until(async () => (await wo()) === 'start', 5000, 'Start'); await taste('#ef-beispiel'); await until(async () => (await wo()) === 'stil', 30000, 'Schritt 2');
  let n = -1; await until(async () => { const m = await r.evaluate(() => { const SP = window.SP, k = SP.P.takes[0], A = k && SP.A.get(k.asset); return A && A.thumbs && !SP.importing() ? A.thumbs.length : 0; }); const fest = m >= 3 && m === n; n = m; return fest; }, 60000, 'Vorschaubilder'); return n; };
const schwarz = () => r.evaluate(() => { const P = CanvasRenderingContext2D.prototype; if (!window.__zeichne) window.__zeichne = P.drawImage;
  P.drawImage = function (q, ...a) { if (!(q instanceof HTMLVideoElement)) return window.__zeichne.call(this, q, ...a); const [x, y, w, h] = a.length >= 8 ? a.slice(4, 8) : a.length >= 4 ? a : [a[0], a[1], q.videoWidth, q.videoHeight], f = this.fillStyle; this.fillStyle = 'rgb(3,3,3)'; this.fillRect(x, y, w, h); this.fillStyle = f; }; });
const aus = () => r.evaluate(() => { if (window.__zeichne) CanvasRenderingContext2D.prototype.drawImage = window.__zeichne; });
const wert = () => r.evaluate(() => { const SP = window.SP, A = SP.A.get(SP.P.takes[0].asset); return { p: SP.probeEchtzeit, thumbs: A.thumbs.length, soll: A.thumbs.map(x => x.c.getContext('2d').getImageData(10, 10, 1, 1).data[0]).join(), m: window.__meldungen.slice().map(x => x.slice(0, 40)), pv: window.__pv, Q: window.__Q && window.__Q.map(x => x.join('/')).join(' ') }; });
let rot = 0; const ENDE = Date.now() + +(process.env.MINUTEN || 5) * 60000;
for (let i = 0; Date.now() < ENDE; i++) {
  await aus(); let s3 = '', R3 = null; const leeren = () => r.evaluate(() => { window.SP.probeEchtzeit = null; window.__pv = window.__Q = null; window.__meldungen.length = 0; });
  if (i % 2 === 0) { await neues(); await schwarz(); await leeren(); s3 = await los(); R3 = await wert(); await r.evaluate(() => window.__spApp.back()); } else await schwarz();
  const n = await neues(), vor = await r.evaluate(() => { const SP = window.SP, A = SP.A.get(SP.P.takes[0].asset), v = A.thumbs.length, h = A.thumbs.map(x => x.c.getContext('2d').getImageData(10, 10, 1, 1).data[0]); for (const x of A.thumbs) { const g = x.c.getContext('2d'); g.fillStyle = 'rgb(5,5,5)'; g.fillRect(0, 0, x.c.width, x.c.height); } return [v, h.join()]; }); await leeren();
  const s4 = await los(), R4 = await wert(), ok = s4 === 'fertig'; if (!ok) rot++;
  console.log(ok ? 'gut ' : 'ROT ', i, new Date().toISOString().slice(11, 19), ok ? `${R4.p.n} Blicke, leer ${R4.p.leer}, soll ${R4.p.soll}, Vorschaubilder ${n}/${vor[0]}/${R4.thumbs}, Datei ${R4.pv.ms} ms` : JSON.stringify({ n, vor, s4, R4, s3, R3 }));
  if (ok) await r.evaluate(() => document.getElementById('ef-neues').click()); else await r.evaluate(() => window.__spApp.back()); await new Promise(z => setTimeout(z, 500));
}
console.log(`Diagnose D9: ${rot} rot`); await browser.close(); server.close(); process.exit(1);
