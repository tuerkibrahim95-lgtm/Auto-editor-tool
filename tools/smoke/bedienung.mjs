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
const shot = n => page.screenshot({ path: path.join(SHOTS, n + '.png') });

// Im Browser: Bedienelemente, gelbe Knöpfe, Fachwörter, Tippflächen eines Bereichs (tools/smoke/bedien-mass.mjs)
const scanIn = (sel, min) => scan(page, sel, min);
// Ändern (AE1): einen der fünf Bereiche antippen
const bereich = async k => { await tap('#ef-r-' + k, { extra: true }); await page.waitForTimeout(450); };
// „Zurück, nichts ändern“ aus „Ändern“ (AE13): Ist etwas geändert, fragt die App erst; „Verwerfen“ bestätigt
const nichtsAendern = async () => {
  await tap('#einfach .ef-oben .ef-ib', { extra: true }); await page.waitForTimeout(250);
  const fragt = await page.evaluate(() => { const d = document.querySelector('.ask .ask-box'); return d ? d.getAttribute('aria-label') : ''; });
  if (fragt) await page.locator('.ask .btn.primary').tap();
  return fragt;
};
const simple = async (label) => {
  await page.waitForTimeout(250);
  const s = await scanIn('#einfach', 48); await shot('einfach-' + label);
  const f = fachIn(s.text);
  check(s.gelb.length <= 1 && s.n <= 8, `E2 ${label}: höchstens 1 gelber Knopf und 8 Bedienelemente`, `${s.gelb.length} gelb, ${s.n} Bedienelemente`);
  check(!f.length, `E3 ${label}: keine Fachwörter`, f.join(', '));
  check(!s.klein.length, `E6 ${label}: Tippflächen mindestens 48 × 48`, s.klein.slice(0, 6).join('; ') + (s.klein.length > 6 ? ` … (${s.klein.length})` : ''));
  await glasPruefen(page, label);
  return s;
};
// Z1, Z2, Z6: ein Bild, ein Blatt aus mattem Glas, der Hauptknopf ohne Rollen zu sehen; jeder Text mindestens 4,5 : 1; keine Verläufe,
// keine Linien, eine Kartenart, Zeichen gleich stark, Titel in einer Zeile, Schrift links
const Z = { kontrast: 99, wo: '', schirme: 0 };
const glasPruefen = async (pg, label) => {
  const g = await glasIn(pg), f = glasFehler(g); if (g) { Z.schirme++; if (g.kontrast < Z.kontrast) { Z.kontrast = g.kontrast; Z.wo = `${label}: „${g.wo}“`; } }
  check(!f.length, `Z1/Z2/Z6 ${label}: ein Bild, davor ein Blatt aus mattem Glas; Schrift gut lesbar; keine Verläufe, keine Linien, eine Kartenart`, f.length ? f.join('; ') : `Kontrast mindestens ${g.kontrast} : 1 (${g.texte} Texte)`);
};

await page.goto(`${base}/assets/www/index.html`);
await page.waitForFunction(() => window.SP && window.SP.ready === true, null, { timeout: 120000 });
const hash = crypto.createHash('sha256').update(fs.readFileSync(VIDEO)).digest('hex');

// ---------- E1, E2, E3, E6 auf dem einfachen Weg ----------
check(await page.evaluate(() => !document.getElementById('einfach').hidden), 'Die App startet im einfachen Modus');
await simple('start');
// E14: Der Start ist ruhig: zwei Knöpfe, darunter zwei kleine Wege; die Regie steht jetzt vor dem Filmen
{
  const R14 = await page.evaluate(() => { const f = document.querySelector('#einfach .ef-fuss'), l = document.querySelector('#einfach .ef-links'); return { knoepfe: [...f.children].filter(b => b.matches('.ef-btn')).map(b => b.id), klein: l ? [...l.children].map(b => b.id) : [], lose: [...f.childNodes].filter(n => n.nodeType === 3 && n.textContent.trim()).length, regie: /Regie/.test(document.getElementById('einfach').innerText), unten: l ? Math.round(l.getBoundingClientRect().bottom) : 0, sicht: innerHeight }; });
  check(R14.knoepfe.join() === 'ef-waehlen,ef-filmen' && R14.klein.join() === 'ef-beispiel,ef-profi' && !R14.lose && !R14.regie && R14.unten > 0 && R14.unten <= R14.sicht,
    'E14 Beim ersten Öffnen stehen genau zwei Knöpfe da, „Video auswählen“ und „Jetzt filmen“, darunter klein „Beispiel ansehen“ und „Für Profis“; alles ist ohne Rollen zu sehen', `${R14.knoepfe.join(', ')}; darunter ${R14.klein.join(', ')}; endet bei ${R14.unten} von ${R14.sicht}`);
}
if (SCHNELL) { await tap('#ef-beispiel'); taps = 99; }
else {
  const chooser = page.waitForEvent('filechooser');
  await tap('#ef-waehlen');
  await (await chooser).setFiles(VIDEO); taps++;                 // Auswahl im Dateidialog des Systems
}
await until(async () => (await screen()) === 'stil', 10000, 'Stil');
// „Los geht’s“ ist seit L3 sofort tippbar: geladen ist das Video, wenn es im Projekt liegt und nichts mehr gelesen wird
await until(() => page.evaluate(() => window.SP.P.takes.length > 0 && !window.SP.importing()), 120000, 'Video geladen');
await simple('stil');
// M5: Musik und Bilder haben in Schritt 2 je einen eigenen Knopf mit eigener Auswahl. Ein gemeinsamer Knopf öffnete am Handy die
// Dateiauswahl für beides, und die zeigt immer nur eine Sorte. Hier nur, wonach gefragt wird; geladen wird nichts
{
  const fragt = async sel => { const c = page.waitForEvent('filechooser'); await tap(sel, { extra: true }); const f = await c, k = await page.evaluate(() => window.__t.auswahl.slice(-1)[0]); await f.setFiles([]); await page.waitForTimeout(150); return k; };
  const M5 = await page.evaluate(() => ({ alt: !!document.getElementById('ef-extras'), k: ['ef-musik', 'ef-bilder', 'ef-sprache'].map(id => { const b = document.getElementById(id); if (!b) return null; const r = b.getBoundingClientRect(); return { text: b.textContent.trim(), label: b.getAttribute('aria-label') || '', oben: Math.round(r.top), zeichen: (b.querySelector('svg') || {}).innerHTML || '' }; }) }));
  const da = M5.k.every(Boolean), kM = da ? await fragt('#ef-musik') : null, kB = da ? await fragt('#ef-bilder') : null, striche = z => (z.match(/M/g) || []).length;      // Plus: zwei Striche, Haken: einer
  check(da && !M5.alt && M5.k[0].text === 'Musik' && M5.k[1].text === 'Bilder' && M5.k[0].label === 'Musik hinzufügen' && M5.k[1].label === 'Bilder hinzufügen' && striche(M5.k[0].zeichen) === 2 && M5.k[1].zeichen === M5.k[0].zeichen && new Set(M5.k.map(x => x.oben)).size === 1
    && !!kM && /^audio\//.test(kM.accept) && !/image|video/.test(kM.accept) && !kM.mehrere && !kM.capture && !!kB && kB.accept === 'image/*' && kB.mehrere && !kB.capture && (await screen()) === 'stil',
    'M5 Schritt 2 hat für Musik und für Bilder je einen Knopf mit einem Plus, in einer Zeile mit der Sprache; „Musik“ fragt nach einer Tondatei, „Bilder“ nur nach Bildern und nach mehreren auf einmal (beide ohne Kamera)',
    da ? `${M5.k.map(x => x.text).join(' | ')}; Musik fragt nach „${kM && kM.accept}“, Bilder nach „${kB && kB.accept}“${kB && kB.mehrere ? ', mehrere' : ''}` : 'ein Knopf fehlt');
}
// E9: Schritt 2 zeigt jeden Stil am eigenen Video (ein Bild daraus in den Farben des Stils, mit seinen Untertiteln)
{
  const t8 = Date.now(), da = await until(() => page.evaluate(() => { const b = document.getElementById('ef-vor'); return !!b && b.classList.contains('da') && document.querySelectorAll('#einfach .ef-stil canvas.da').length === 4; }), 20000, 'Vorschau der Stile'), ms8 = Date.now() - t8;
  const lesen = () => page.evaluate(() => {
    // klein gezeichnet: Die Bühne ist 720 × 1280 groß, für den Vergleich genügt ein Achtel
    const px = c => { const k = document.createElement('canvas'), w = Math.min(96, c.width), h = Math.max(1, Math.round(w * c.height / c.width)); k.width = w; k.height = h; const x = k.getContext('2d', { willReadFrequently: true }); x.drawImage(c, 0, 0, w, h); return Array.from(x.getImageData(0, 0, w, h).data); }, K = {}; for (const c of document.querySelectorAll('#einfach .ef-stil canvas[data-stil]')) K[c.dataset.stil] = px(c);
    const ab = (a, b) => { let s = 0, n = 0; for (let i = 0; i < a.length; i += 4) { s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); n += 3; } return s / n; }, streu = a => { let s = 0, q = 0, n = 0; for (let i = 0; i < a.length; i += 4) { const v = a[i] + a[i + 1] + a[i + 2]; s += v; q += v * v; n++; } return Math.sqrt(Math.max(0, q / n - (s / n) ** 2)) / 3; };
    const N = Object.keys(K), paare = []; for (let i = 0; i < N.length; i++) for (let j = i + 1; j < N.length; j++) paare.push(ab(K[N[i]], K[N[j]]));
    const g = document.getElementById('ef-stil-vor'), los = document.getElementById('ef-los').getBoundingClientRect();
    return { n: N.length, klein: Math.min(...paare), streu: Math.min(...N.map(k => streu(K[k]))), figuren: document.querySelectorAll('#einfach .ef-stil .ef-mini').length, gross: px(g), grossStil: g.dataset.stil, stil: window.SP.einfach.zustand().stil, hin: document.getElementById('ef-stil-hin').textContent, losUnten: Math.round(los.bottom), sicht: window.innerHeight, kopfBild: !!document.querySelector('#einfach .ef-kopf canvas:not(.ef-frost)'), hoch: Math.min(...[...document.querySelectorAll('#einfach .ef-stil canvas')].map(c => c.getBoundingClientRect().height)) };
  });
  const A8 = da ? await lesen() : null; let B8 = null, wechsel = -1;
  if (A8) {
    // ein anderer Stil: Die große Vorschau folgt sofort (dieser Tipp zählt nicht zu E1; danach wieder der Stil von vorher)
    // Z3, Z4: Was der Tipp bewirkt, Bild für Bild: Auswahl und Bild sofort, dann die Schnittkante
    const Z4 = await page.evaluate(async () => {
      const b = document.querySelector('#einfach .ef-stil:nth-child(3)'), box = document.getElementById('ef-vor'), t0 = performance.now(); b.click(); const sofort = performance.now() - t0, an = b.getAttribute('aria-checked') === 'true', stil = document.getElementById('ef-stil-vor').dataset.stil;
      const L = []; let ende = 0; await new Promise(ok => { const f = () => { const c = box.querySelector('.ef-alt'), l = box.querySelector('.ef-kante'); if (!c) { ende = performance.now() - t0; ok(); return; } const p = c.style.clipPath.match(/-?[\d.]+px/g).map(parseFloat), m = new DOMMatrix(getComputedStyle(l).transform), h = box.offsetHeight; L.push({ x: (p[2] + p[4]) / 2, linie: m.e, schraege: (p[2] - p[4]) / h, neigung: -m.c }); if (performance.now() - t0 > 5000) ok(); else requestAnimationFrame(f); }; f(); });
      return { sofort, an, stil, ende, bilder: L.length, versatz: Math.max(...L.map(q => Math.abs(q.x - q.linie))), schraege: L.map(q => q.schraege).filter(q => q > 0)[0] || 0, neigung: L[0] ? L[0].neigung : 0, vor: L.length > 1 && L.every((q, i) => !i || q.linie <= L[i - 1].linie + 0.01), rest: box.querySelectorAll('.ef-alt, .ef-kante').length };
    });
    check(Z4.an && Z4.stil === 'podcast' && Z4.sofort <= 100, 'Z3 Ein Tipp auf einen Stil wirkt sofort: Auswahl, Satz und Bild sind in höchstens 100 ms umgestellt', `${Z4.sofort.toFixed(0)} ms`);
    check(Z4.bilder >= 2 && Z4.versatz <= 1 && Math.abs(Z4.schraege - 0.25) <= 0.01 && Math.abs(Z4.neigung - 0.25) <= 0.01 && Z4.vor && !Z4.rest && Z4.ende <= 1500, 'Z4 Das alte Bild wird entlang der Schnittkante weggezogen: schräg wie im Zeichen der App (6 zu 24), Linie und Bild im selben Takt, danach ist nichts übrig', `${Z4.bilder} Bilder in ${Z4.ende.toFixed(0)} ms, Linie höchstens ${Z4.versatz.toFixed(2)} px neben der Kante, Schräge ${Z4.schraege.toFixed(3)}`);
    const tw = Date.now(); await tap('#einfach .ef-stil:nth-child(2)', { extra: true }); await until(() => page.evaluate(() => document.getElementById('ef-stil-vor').dataset.stil === 'tiktok'), 3000, 'Vorschau folgt'); wechsel = Date.now() - tw; await page.waitForTimeout(250); B8 = await lesen(); await shot('einfach-stil-tiktok');
    await tap('#einfach .ef-stil:nth-child(1)', { extra: true }); await until(() => page.evaluate(() => document.getElementById('ef-stil-vor').dataset.stil === 'kino'), 3000, 'zurück'); await page.waitForTimeout(250);
  }
  const anders = A8 && B8 ? (() => { let s = 0; for (let i = 0; i < A8.gross.length; i += 4) s += Math.abs(A8.gross[i] - B8.gross[i]) + Math.abs(A8.gross[i + 1] - B8.gross[i + 1]) + Math.abs(A8.gross[i + 2] - B8.gross[i + 2]); return s / (A8.gross.length / 4 * 3); })() : 0;
  check(!!A8 && !!B8 && ms8 <= 10000 && A8.n === 4 && A8.figuren === 0 && A8.streu >= 4 && A8.klein >= 1.5 && A8.grossStil === 'kino' && A8.stil === 'kino' && B8.grossStil === 'tiktok' && B8.stil === 'tiktok' && anders >= 1.5 && wechsel <= 1000 && A8.hin !== B8.hin && /^Schnell/.test(B8.hin) && A8.losUnten <= A8.sicht && !A8.kopfBild && A8.hoch >= 40,
    'E9 Schritt 2 zeigt jeden Stil am eigenen Video: vier Bilder aus dem Video (keine gezeichnete Figur mehr) in höchstens 10 s, jedes ein Bild mit Inhalt, je zwei verschieden; die große Vorschau zeigt den gewählten Stil und folgt einem Tipp in höchstens 1 s, der Satz darunter wechselt mit; „Los geht’s“ bleibt ohne Rollen zu sehen',
    A8 && B8 ? `bereit nach ${ms8} ms; kleinster Unterschied zweier Stile ${A8.klein.toFixed(1)} von 255, Hollywood gegen TikTok in der großen Vorschau ${anders.toFixed(1)}; Wechsel nach ${wechsel} ms; „${A8.hin}“ → „${B8.hin}“; „Los geht’s“ endet bei ${A8.losUnten} von ${A8.sicht}` : 'keine Vorschau');
}
// E15: Die App hört schon zu, während man den Stil aussucht. „Los geht’s“ übernimmt das, statt neu anzufangen; nichts davon stört
let V15 = null;
if (!SCHNELL) {
  const t15 = Date.now(), hoert = await until(() => page.evaluate(() => { const r = window.SP.asr.run; if (!r || !r.vor) return false; r.__e15 = 1; return r.p >= 0.32; }), 120000, 'Vorhören');
  V15 = await page.evaluate(() => { const r = window.SP.asr.run; return { da: !!(r && r.__e15 && r.vor), p: r ? r.p : 0, screen: window.SP.einfach.bildschirm(), arbeit: window.SP.einfach.arbeit(), meldungen: window.__t.work.filter(w => w.on && /Zuhören/.test(w.text)).length, verlauf: window.SP.history.undo.map(u => u.label) }; });
  V15.hoert = hoert; V15.ms = Date.now() - t15;
}
await tap('#ef-los');
await until(async () => (await screen()) === 'arbeit', 10000, 'Arbeit');
if (V15) { await until(() => page.evaluate(() => { const r = window.SP.asr.run; return !!(window.SP.auto.run && window.SP.auto.run.said !== undefined && r && !r.vor && (window.SP.einfach.arbeit() || {}).p >= 0.15); }), 15000, 'Automatik übernimmt'); V15.nach = await page.evaluate(() => { const r = window.SP.asr.run; return { derselbe: !!(r && r.__e15), vor: r ? !!r.vor : null, p: (window.SP.einfach.arbeit() || {}).p }; }); }
await page.waitForTimeout(1500);
await simple('arbeit');
const t0 = Date.now();
if (V15) check(V15.hoert && V15.da && V15.screen === 'stil' && !V15.arbeit && !V15.meldungen && !V15.verlauf.includes('Mitgeschrieben') && V15.nach.derselbe && V15.nach.vor === false && V15.nach.p >= 0.15,
  'E15 In Schritt 2 hört die App schon zu (keine Benachrichtigung, kein Schritt im Verlauf); „Los geht’s“ übernimmt dieses Zuhören, statt neu zu beginnen: Der Fortschritt beginnt weiter vorn',
  `Zuhören bei ${Math.round(V15.p * 100)} % nach ${(V15.ms / 1000).toFixed(1)} s; nach „Los geht’s“ ${V15.nach.derselbe ? 'derselbe Lauf' : 'ein neuer Lauf'}, Fortschritt ${Math.round((V15.nach.p || 0) * 100)} %`);
// E11: beim Warten ein Tipp fürs nächste Video, der wechselt; die Zeile „Gerade“ nennt keine Megabyte
const tipp = () => page.evaluate(() => { const p = document.getElementById('ef-tipp'), g = document.getElementById('ef-gehoert-t'); return { da: !!p && !p.hidden, text: (document.getElementById('ef-tipp-t') || {}).textContent || '', gerade: g ? g.textContent : '' }; });
const T11 = { a: null, b: null, mb: false };
if (!SCHNELL) {
  await until(async () => (await tipp()).da, 60000, 'Tipp beim Warten'); T11.a = await tipp();
  const bis = Date.now() + 14000; while (Date.now() < bis && (await screen()) === 'arbeit') { const s = await tipp(); if (/\bMB\b|Sprachmodell/.test(s.gerade)) T11.mb = true; if (s.da && s.text && s.text !== T11.a.text) { T11.b = s; break; } await page.waitForTimeout(400); }
  check(T11.a.da && T11.a.text.length > 10 && !!T11.b && !T11.mb, 'E11 beim Warten steht ein Tipp fürs nächste Video da und wechselt nach rund neun Sekunden; die Zeile „Gerade“ nennt weder „Sprachmodell“ noch Megabyte', `„${T11.a.text}“ → „${T11.b ? T11.b.text : '–'}“`);
}
// Z5: Beim Rechnen steht links der Linie das fertige Bild, rechts das rohe; die Linie wandert mit; die gehörten Wörter stehen schon
// als Untertitel auf dem Bild (und als Text für Bildschirmleser)
{
  const lesen = () => page.evaluate(() => {
    const $ = id => document.getElementById(id), live = $('ef-live'), roh = document.querySelector('#ef-werk .ef-roh'), kt = $('ef-kante'), w = $('ef-worte'); if (!live || !kt) return null;
    const px = c => { const k = document.createElement('canvas'); k.width = 60; k.height = 107; const x = k.getContext('2d', { willReadFrequently: true }); x.drawImage(c, 0, 0, 60, 107); return x.getImageData(0, 0, 60, 107).data; };
    let anders = 0; if (roh) { const a = px(live), b = px(roh); for (let i = 0; i < a.length; i += 4) anders += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); anders /= a.length * 0.75; }
    let text = 0; if (w && w.width > 9) { const d = px(w); for (let i = 3; i < d.length; i += 4) if (d[i] > 40) text++; }
    const g = $('ef-gehoert'), p = live.style.clipPath.match(/-?[\d.]+px/g) || [], m = new DOMMatrix(getComputedStyle(kt).transform);
    return { p: (window.SP.einfach.arbeit() || {}).p, linie: m.e / $('ef-werk').offsetWidth, versatz: p.length > 4 ? Math.abs((parseFloat(p[2]) + parseFloat(p[4])) / 2 - m.e) : 99, anders, text, gesagt: g && !g.hidden ? g.innerText : '', live: live.width };
  });
  let W5 = null; if (!SCHNELL) { await until(async () => { const q = await lesen(); if (q && q.text > 0 && /gehört/.test(q.gesagt)) W5 = q; return !!W5 || (await screen()) !== 'arbeit'; }, 240000, 'Wörter auf dem Bild'); await shot('einfach-arbeit-worte'); }
  await page.waitForTimeout(1500); const A5 = await lesen(); await until(async () => { const q = await lesen(); return !q || q.p >= 0.85; }, 900000, 'Berechnen'); const B5 = await lesen(); await shot('einfach-arbeit-spaet');
  check((SCHNELL || (W5 && W5.text > 0)) && A5 && B5 && A5.anders >= 1.5 && A5.versatz <= 1 && B5.versatz <= 1 && B5.linie > A5.linie + (SCHNELL ? 0.05 : 0.15) && B5.live > 300,
    'Z5 Beim Rechnen: links der Linie das fertige Bild, rechts das rohe, die Linie wandert mit dem Fortschritt; was die App hört, steht schon als Untertitel auf dem Bild',
    A5 && B5 ? `fertig gegen roh im Mittel ${A5.anders.toFixed(1)} von 255; Linie bei ${Math.round(A5.linie * 100)} % (Fortschritt ${Math.round(A5.p * 100)} %), später ${Math.round(B5.linie * 100)} % (${Math.round(B5.p * 100)} %)${W5 ? '; „' + W5.gesagt.replace(/^Gerade gehört\s*/, '').slice(0, 60) + '“' : ''}` : 'kein Bild');
}
await until(async () => (await screen()) !== 'arbeit', 900000, 'fertig');
const rechnen = (Date.now() - t0) / 1000;
check((await screen()) === 'fertig', 'Automatik und Berechnen laufen bis „fertig“', `${rechnen.toFixed(0)} s`);
// E10: Der fertige Clip läuft von selbst los (die Seite ist zu sehen)
const t9 = Date.now(), laeuft9 = await until(() => page.evaluate(() => { const v = document.querySelector('#einfach video'); if (!v) return false; v.__e9 = true; return !v.paused && v.currentTime > 0.05; }), 6000, 'Clip läuft'), ms9 = Date.now() - t9;
const K9 = await page.evaluate(() => { const b = document.querySelector('#einfach .ef-play'); return { knopf: b ? b.getAttribute('aria-label') : '' }; });
await simple('fertig');
// Z9: Der fertige Clip ist fast ganz zu sehen, und solange er läuft, liegt nichts darüber; ein Tipp auf das Bild hält ihn an
{
  const l9 = () => page.evaluate(() => { const v = document.querySelector('#einfach video'), o = document.querySelector('#einfach .ef-oben'), k = document.querySelector('#einfach .ef-play'), b = document.querySelector('#einfach .ef-blatt').getBoundingClientRect(), s = document.querySelector('#einfach .ef-spieler').getBoundingClientRect(); return { laeuft: !v.paused && !v.ended, oben: getComputedStyle(o).visibility, knopf: +getComputedStyle(k).opacity, frei: (Math.min(b.top, s.bottom) - Math.max(0, s.top)) / s.height }; });
  await until(async () => { const q = await l9(); return !q.laeuft || (q.oben === 'hidden' && q.knopf < 0.05); }, 6000, 'nichts über dem Clip'); const A = await l9(); await shot('einfach-fertig-laeuft');
  await page.locator('#einfach .ef-spieler video').tap({ position: { x: 60, y: 260 } }); await page.waitForTimeout(700); const B = await l9(); await page.locator('#einfach .ef-spieler video').tap({ position: { x: 60, y: 260 } }); await page.waitForTimeout(200);
  check(A.laeuft && A.oben === 'hidden' && A.knopf < 0.05 && A.frei >= 0.7 && !B.laeuft && B.oben === 'visible' && B.knopf > 0.95, 'Z9 Der fertige Clip: mindestens 70 % der Höhe sind frei zu sehen; solange er läuft, liegt nichts darüber; ein Tipp auf das Bild hält ihn an und holt alles zurück', `${Math.round(A.frei * 100)} % frei; läuft: ${A.laeuft}, dann angehalten: ${!B.laeuft}`);
}
const bericht = await page.evaluate(() => { const r = window.SP.auto.res; return r && { before: r.before, after: r.after, slips: r.slips, fill: r.fill, pauses: r.pauses, runs: (r.runs || []).length, mode: r.mode }; });
console.log('     Ergebnis der Automatik: ' + JSON.stringify(bericht));
const vor9 = await page.evaluate(() => { const v = document.querySelector('#einfach video'); return v ? v.currentTime : -1; });
await tap('#ef-sichern');
await until(() => page.evaluate(() => Object.values(window.__t.saves).some(s => s.done && s.mime === 'video/mp4' && s.bytes > 10000)), 60000, 'gesichert');
await until(() => page.evaluate(() => /Gesichert/.test((document.getElementById('ef-sichern') || {}).textContent || '')), 5000, 'Knopf „Gesichert“');
// E10: Nach „Video sichern“ ist es derselbe Spieler (ein laufender Clip läuft weiter), und keine Meldung liegt über der Überschrift
const N9 = await page.evaluate(() => { const v = document.querySelector('#einfach video'); return { derselbe: !!(v && v.__e9), t: v ? v.currentTime : -1, zuEnde: v ? v.ended : null, meldungen: document.querySelectorAll('#toasts .toast').length, knopf: (document.getElementById('ef-sichern') || {}).textContent || '' }; });
check(laeuft9 && ms9 <= 6000 && /Anhalten/.test(K9.knopf || '') && N9.derselbe && (N9.t >= vor9 - 0.05 || N9.zuEnde) && N9.meldungen === 0 && /Gesichert/.test(N9.knopf),
  'E10 der fertige Clip läuft von selbst los (in höchstens 6 s, der Knopf heißt „Anhalten“); nach „Clip sichern“ ist es derselbe Spieler und er springt nicht zurück; der Knopf sagt „Gesichert“, keine Meldung verdeckt die Überschrift',
  `läuft nach ${ms9} ms; vor dem Sichern bei ${vor9.toFixed(1)} s, danach ${N9.t.toFixed(1)} s${N9.zuEnde ? ' (zu Ende)' : ''}; Meldungen ${N9.meldungen}; Knopf „${N9.knopf.trim()}“`);
{
  const P9 = await page.evaluate(() => ({ puls: window.__t.puls.filter(i => i === 'ef-sichern').length, teilen: getComputedStyle(document.getElementById('ef-teilen')).backgroundColor, sichern: getComputedStyle(document.getElementById('ef-sichern')).backgroundColor }));
  check(P9.puls === 1 && P9.teilen === 'rgb(242, 189, 59)' && P9.sichern !== 'rgb(242, 189, 59)', 'Z9 „Gesichert“ schlägt einmal wie ein Puls, das Gelb wandert zu „Teilen“', `${P9.puls} Puls`);
}
const saved = await page.evaluate(() => Object.values(window.__t.saves).filter(s => s.done && s.mime === 'video/mp4').map(s => s.name + ' ' + s.bytes + ' Bytes'));
if (!SCHNELL) check(saved.length === 1 && taps <= 4, 'E1 vom ersten Öffnen bis zum gesicherten Video', `${taps} Taps, ${saved.join(', ')}`);
else console.log('     (E1 nicht gezählt: Beispiel statt Aufnahme)');
await simple('gesichert');
// E14: Unter dem ersten fertigen Clip steht der Tipp zur Regie. Er führt zur Karte und verschwindet, wenn sie einmal offen war
if (!SCHNELL) {
  const tippDa = () => page.evaluate(() => { const b = document.getElementById('ef-regie-tipp'); return b ? b.innerText.replace(/\n/g, ' · ') : ''; });
  const a14 = await tippDa(); if (a14) { await tap('#ef-regie-tipp', { extra: true }); await until(async () => (await screen()) === 'karte', 5000, 'Regie-Karte'); await tap('#ef-karte-ok', { extra: true }); await until(async () => (await screen()) === 'fertig', 5000, 'zurück zu fertig'); }
  const b14 = await tippDa(), m14 = await page.evaluate(() => { const m = JSON.parse(localStorage.getItem('sp-einfach') || '{}'); return { clips: m.clips, karte: m.karteOffen, gesichert: /Gesichert/.test((document.getElementById('ef-sichern') || {}).textContent || '') }; });
  check(/Regie/.test(a14) && !b14 && m14.karte === true && m14.clips === 1 && m14.gesichert, 'E14 Unter dem ersten fertigen Clip steht der Tipp, beim Filmen Regie zu führen; er öffnet die Karte, danach ist er weg und der Clip steht unverändert da', `„${a14}“ → „${b14}“`);
}

// ---------- Teilen, Ändern, Herausgeschnittenes ----------
const tapsVorher = taps;
await tap('#ef-teilen', { extra: true });
await page.waitForTimeout(300);
const shares = await page.evaluate(() => window.__t.shares.slice());
check(shares.length === 1 && /\.mp4$/.test(shares[0].name || ''), 'Teilen gibt das gesicherte Video an Android', JSON.stringify(shares));
await tap('#ef-aendern', { extra: true });
await until(async () => (await screen()) === 'aendern', 5000, 'Ändern');
await simple('aendern');
// E12, AE1, AE2: „Ändern“ zeigt oben das ganze Bild und darunter fünf Bereiche; zuerst ist der Schnitt als Text offen
{
  const lage = () => page.evaluate(() => { const T = [...document.querySelectorAll('#einfach .ef-reiter button')].map(b => ({ text: b.textContent.trim(), an: b.getAttribute('aria-pressed') === 'true' })), c = document.getElementById('ef-vs').getBoundingClientRect(), b = document.querySelector('#einfach .ef-blatt').getBoundingClientRect(), f = document.getElementById('ef-feld');
    return { T, bild: [Math.round(c.top), Math.round(c.bottom), Math.round(c.width)], blatt: Math.round(b.top), dinge: [...f.children].filter(e => e.getBoundingClientRect().height > 0 && !e.classList.contains('ef-hinweis')).length, saetze: document.querySelectorAll('#ef-schnitt > li').length, da: document.getElementById('ef-vs').classList.contains('da') }; });
  await until(async () => (await lage()).da, 30000, 'Vorschau beim Ändern');
  const R12 = await lage(), je = { schnitt: R12.dinge };
  for (const k of ['text', 'bild', 'ton', 'mehr']) { await bereich(k); await simple('aendern-' + k); je[k] = (await lage()).dinge; }
  const R12b = await lage(); await bereich('schnitt');
  check(R12.T.map(t => t.text).join() === 'Schnitt,Text,Bild,Ton,Mehr' && R12.T[0].an && R12.saetze > 0 && Object.values(je).every(n => n >= 1 && n <= 4) && R12.bild[1] <= R12.blatt && R12b.bild[1] <= R12b.blatt && R12.bild[2] >= 96,
    'E12/AE1/AE2 „Ändern“ zeigt oben das ganze Bild des Videos (nichts davon hinter dem Blatt) und darunter fünf Bereiche in Alltagsworten: Schnitt, Text, Bild, Ton, Mehr; zuerst ist der Schnitt als Text offen; in jedem Bereich höchstens vier Dinge',
    `${R12.T.map(t => t.text).join(', ')}; Dinge je Bereich ${Object.entries(je).map(([k, n]) => k + ' ' + n).join(', ')}; Bild ${R12.bild[2]} breit, endet bei ${R12.bild[1]}, das Blatt beginnt bei ${R12.blatt}; ${R12.saetze} Zeilen im Schnitt`);
}
// Q6: Ton am Schnitt aussuchen (docs/ABNAHME.md). Antippen wählt und spielt vor, „Zurück, nichts ändern“ verwirft auch das.
const tonLage = () => page.evaluate(() => {
  const SP = window.SP, T = window.SP_TON, z = document.querySelector('#ef-schnittton .ef-zeile-t span + span');
  return { cut: SP.P.audio.cut, sfx: SP.P.audio.sfx, gespielt: T.stand.gespielt, zuletzt: T.stand.zuletzt, zeile: z ? z.textContent : '', merk: JSON.parse(localStorage.getItem('sp-einfach') || '{}').schnittton || '',
    wahl: [...document.querySelectorAll('#einfach .ef-toene button')].map(b => ({ k: b.dataset.ton, an: b.getAttribute('aria-checked') === 'true', text: b.textContent })), lead: (document.querySelector('#einfach .ef-lead') || {}).textContent || '', stellen: T.stellen(SP) };
});
await bereich('ton');
const q0 = await tonLage();
await tap('#ef-schnittton', { extra: true });
await until(async () => (await screen()) === 'schnittton', 5000, 'Ton am Schnitt');
await simple('schnittton');
const q1 = await tonLage(), qSoll = q0.sfx ? q0.cut : 'aus';
check(/\S/.test(q0.zeile) && q1.wahl.length === 7 && q1.wahl.filter(w => w.an).length === 1 && q1.wahl.find(w => w.an).k === qSoll && /^Tippe auf ein Geräusch, um es zu hören\./.test(q1.lead) && (q1.stellen === 0 ? /keinen Übergang/.test(q1.lead) : /an (einer Stelle|\d+ Stellen)/.test(q1.lead)),
  'Q6 „Geräusch am Schnitt“ steht unter „Ändern“ im Bereich Ton: sieben Möglichkeiten, die geltende ist markiert, der Text sagt, wie oft er zu hören ist', `${q0.zeile} · ${q1.lead}`);
await page.locator('#einfach .ef-toene button[data-ton="kamera"]').tap(); await page.waitForTimeout(300);
const q2 = await tonLage();
check(q2.cut === 'kamera' && q2.sfx === true && q2.gespielt === q1.gespielt + 1 && q2.zuletzt === 'kamera' && q2.wahl.find(w => w.k === 'kamera').an && q2.wahl.filter(w => w.an).length === 1 && q2.merk === q0.merk,
  'Q6 Antippen wählt den Ton und spielt ihn einmal vor; gemerkt wird erst mit „Übernehmen“', `${q2.cut}, ${q2.gespielt - q1.gespielt}-mal gespielt`);
await page.locator('#einfach .ef-toene button[data-ton="aus"]').tap(); await page.waitForTimeout(200);
const q3 = await tonLage();
check(q3.cut === 'aus' && q3.gespielt === q2.gespielt && q3.wahl.find(w => w.k === 'aus').an, 'Q6 „Kein Ton“ wählt die Stille und spielt nichts vor');
await page.locator('#einfach .ef-toene button[data-ton="wumms"]').tap(); await page.waitForTimeout(200);
await tap('#einfach .ef-kopf .ef-ib', { extra: true });
await until(async () => (await screen()) === 'aendern', 5000, 'zurück zu Ändern');
const q4 = await tonLage();
check(/^Wumms\./.test(q4.zeile) && q4.cut === 'wumms', 'Q6 zurück unter „Ändern“ steht der gewählte Ton in der Zeile', q4.zeile);
const fragt1 = await nichtsAendern();                                  // Zurück, nichts ändern: Die App fragt erst (AE13)
await until(async () => (await screen()) === 'fertig', 5000, 'zurück zu fertig');
const q5 = await tonLage();
check(q5.cut === q0.cut && q5.sfx === q0.sfx && q5.merk === q0.merk && /verwerfen/i.test(fragt1), 'Q6/AE13 „Zurück, nichts ändern“ fragt erst („Änderungen verwerfen?“) und verwirft dann auch den Ton', `„${fragt1}“; ${q5.cut}, Geräusche ${q5.sfx ? 'an' : 'aus'}`);
// B17: Bildbearbeitung mit einem Regler (docs/ABNAHME.md). Ein Tipp aus „Ändern“, Bereich Bild; die Vorschau zeigt ein Bild
// aus dem Video, der Regler mischt Original und volle Bearbeitung; „Zurück, nichts ändern“ verwirft auch die Stärke.
const bLage = () => page.evaluate(() => {
  const SP = window.SP, z = document.querySelector('#ef-bild .ef-zeile-t span + span'), c = document.getElementById('ef-bild-vorschau'), r = document.getElementById('ef-bild-regler');
  return { zeile: z ? z.textContent : '', st: SP.P.look.staerke, S: SP.einfach.zustand().bild, merk: JSON.parse(localStorage.getItem('sp-einfach') || '{}').bild, da: !!(c && c.classList.contains('da')), wert: r ? r.value : null, text: r ? r.getAttribute('aria-valuetext') : '' };
});
const bRegler = (v, fest) => page.evaluate(([v, fest]) => {
  const r = document.getElementById('ef-bild-regler'); r.value = String(v); r.dispatchEvent(new Event('input', { bubbles: true })); if (fest) r.dispatchEvent(new Event('change', { bubbles: true }));
  const c = document.getElementById('ef-bild-vorschau'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, o = [];
  for (let i = 0; i < d.length; i += 4 * 53) o.push(d[i], d[i + 1], d[i + 2]);
  return o;
}, [v, fest]);
await tap('#ef-aendern', { extra: true });
await until(async () => (await screen()) === 'aendern', 5000, 'Ändern');
await bereich('bild');
const b0 = await bLage();
await tap('#ef-bild', { extra: true });
await until(async () => (await screen()) === 'bild', 5000, 'Bildbearbeitung');
const bDa = await until(async () => (await bLage()).da, 30000, 'Vorschau der Bildbearbeitung');
await simple('bild');
const p0 = await bRegler(0), p100 = await bRegler(100), p40 = await bRegler(40, true);
let bNeben = 0, bAbst = 0; for (let i = 0; i < p0.length; i++) { bNeben = Math.max(bNeben, Math.abs(p40[i] - (p0[i] * 0.6 + p100[i] * 0.4))); bAbst += Math.abs(p100[i] - p0[i]) / p0.length; }
const b1 = await bLage();
check(/^Stärke: 100 %\./.test(b0.zeile) && b0.st === 1 && bDa && b1.st === 0.4 && b1.text === '40 %' && bAbst > 0.5 && bNeben <= 2,
  'B17 „Helligkeit und Farben“ steht unter „Ändern“ im Bereich Bild: Vorschau aus dem Video, der Regler mischt Original und volle Bearbeitung',
  `${b0.zeile} · bei 0 und 100 % im Mittel ${bAbst.toFixed(1)} Stufen auseinander, 40 % höchstens ${bNeben.toFixed(1)} neben der Mischung`);
await tap('#einfach .ef-kopf .ef-ib', { extra: true });
await until(async () => (await screen()) === 'aendern', 5000, 'zurück zu Ändern');
const b2 = await bLage();
check(/^Stärke: 40 %\./.test(b2.zeile) && b2.st === 0.4 && b2.S === b0.S && b2.merk === b0.merk, 'B17 zurück unter „Ändern“ steht die Stärke in der Zeile; gemerkt wird erst mit „Übernehmen“', b2.zeile);
await nichtsAendern();                                  // Zurück, nichts ändern
await until(async () => (await screen()) === 'fertig', 5000, 'zurück zu fertig');
const b3 = await bLage();
check(b3.st === b0.st && b3.S === b0.S && b3.merk === b0.merk, 'B17 „Zurück, nichts ändern“ verwirft auch die Stärke', `${b3.st}, gemerkt ${b3.merk === undefined ? 'nichts' : b3.merk}`);
await tap('#ef-aendern', { extra: true });
await until(async () => (await screen()) === 'aendern', 5000, 'Ändern');
// E7: Zurück verwirft (Wahl und Projekt wie vorher)
const vorher = await page.evaluate(() => ({ p: JSON.stringify(window.SP.P), z: window.SP.einfach.zustand() }));
const fragt0 = await nichtsAendern();                                  // nichts geändert: zurück ohne Rückfrage
await until(async () => (await screen()) === 'fertig', 5000, 'zurück zu fertig');
await tap('#ef-aendern', { extra: true });
await until(async () => (await screen()) === 'aendern', 5000, 'Ändern');
await bereich('mehr'); await page.locator('#einfach [aria-label="Wie viel rausschneiden?"] button', { hasText: 'Mehr' }).first().tap();
await bereich('bild'); await page.locator('#einfach .ef-chips button', { hasText: 'TikTok' }).first().tap();
const fragt2 = await nichtsAendern();
await until(async () => (await screen()) === 'fertig', 5000, 'zurück zu fertig');
const nachZurueck = await page.evaluate(() => ({ p: JSON.stringify(window.SP.P), z: window.SP.einfach.zustand() }));
check(nachZurueck.p === vorher.p && nachZurueck.z.menge === vorher.z.menge && nachZurueck.z.stil === vorher.z.stil && (await screen()) === 'fertig' && !fragt0 && /verwerfen/i.test(fragt2), 'E7/AE13 Zurück verwirft die Änderungen; ist etwas geändert, fragt die App erst, sonst nicht', `${nachZurueck.z.menge}, ${nachZurueck.z.stil}; ohne Änderung ${fragt0 ? 'gefragt' : 'nicht gefragt'}, mit Änderung „${fragt2}“`);
// E7: einzelne Stelle zurückholen und ins fertige Video übernehmen
let geholt = null;
if (bericht && bericht.runs) {
  await tap('#ef-aendern', { extra: true });
  await until(async () => (await screen()) === 'aendern', 5000, 'Ändern');
  // AE3, AE6: Die Stelle steht im Schnitt als Text an ihrem Platz, durchgestrichen und mit dem Grund; „Zurück“ holt sie wieder
  const ziel = await page.evaluate(() => { const r = window.SP.auto.res.runs.find(x => x.kind !== 'fuell' && x.kind !== 'ansage') || window.SP.auto.res.runs[0]; return { text: r.text, k: r.k, ids: r.ids }; });
  const zeileVon = () => page.evaluate(z => { const L = window.SP.einfach.stuecke(), i = L.findIndex(x => !x.drin && z.text.startsWith(x.text.slice(0, 12))), li = document.querySelectorAll('#ef-schnitt > li')[i]; return { i, n: L.length, raus: !!li && li.classList.contains('raus'), grund: li ? li.querySelector('.ef-klein-t').textContent : '', knopf: li && li.querySelector('.ef-st-k') ? li.querySelector('.ef-st-k').textContent : '', dauer: window.SP.tl.dur }; }, ziel);
  const z0 = await zeileVon();
  await page.locator('#ef-schnitt > li').nth(Math.max(0, z0.i)).locator('.ef-st-k').tap(); await page.waitForTimeout(400);
  const z1 = await page.evaluate(z => { const SP = window.SP, k = SP.take(z.k), W = SP.wordsOf(k).filter(w => z.ids.includes(w.i)); return { drin: W.length > 0 && W.every(w => SP.isKept(k, w)), dauer: SP.tl.dur, z: SP.einfach.zustand() }; }, ziel);
  check(z0.i >= 0 && z0.raus && /\S/.test(z0.grund) && z0.knopf === 'Rein' && z1.drin && z1.dauer > z0.dauer + 0.2 && z1.z.zurueck === 1,
    'AE3/AE6 Im Schnitt als Text steht die herausgeschnittene Stelle an ihrem Platz, durchgestrichen und mit dem Grund; „Zurück“ holt sie wieder ins Video', `Zeile ${z0.i + 1} von ${z0.n}: „${z0.grund}“; ${z0.dauer.toFixed(1)} → ${z1.dauer.toFixed(1)} s`);
  // N1 bis N5: Untertitel prüfen, im selben Durchgang (ein neues Berechnen für beides)
  const wLage = () => page.evaluate(() => {
    const SP = window.SP, T = window.SP_SCHREIBWEISEN;
    return { Z: [...document.querySelectorAll('#einfach .ef-uzl .ef-uz')].map(b => ({ id: b.id, text: b.querySelector('.ef-uz-t').textContent, aus: b.disabled })),
      karten: SP.cards().map(c => ({ text: c.words.map(w => w.w.t).join(' '), ids: c.words.map(w => w.w.i), asset: c.words[0].seg.asset })),
      worte: JSON.parse(JSON.stringify(SP.P.words)), frage: (document.querySelector('#einfach .ef-merkfrage p') || {}).textContent || '', gemerkt: T.liste(), titel: (SP.P.title && SP.P.title.text) || '', offen: !!document.getElementById('ef-zi') };
  });
  const wKern = t => /^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/u.exec(t).slice(1), wFlach = W => Object.values(W).flat();
  await bereich('text');
  const w1da = await page.evaluate(() => !!document.getElementById('ef-woerter'));
  await tap('#ef-woerter', { extra: true });
  await until(async () => (await screen()) === 'woerter', 5000, 'Untertitel prüfen');
  await simple('woerter');
  const W0 = await wLage();
  check(w1da && W0.Z.length > 0 && W0.Z.length === Math.min(200, W0.karten.length) && W0.Z.every((z, i) => z.text === W0.karten[i].text), 'N1/N2 „Untertitel prüfen“ zeigt die Zeilen des Videos in seiner Reihenfolge', `${W0.Z.length} Zeilen`);
  // eine Zeile: ein Wort anders schreiben (gleich viele Wörter)
  const i1 = W0.Z.findIndex(z => !z.aus && z.text.split(' ').length >= 2 && z.text.split(' ').some(t => wKern(t)[1].length >= 4));
  const tok1 = W0.Z[i1].text.split(' '), n1 = tok1.findIndex(t => wKern(t)[1].length >= 4), [vor1, kern1, nach1] = wKern(tok1[n1]);
  const neu1 = tok1.map((t, n) => (n === n1 ? vor1 + 'Prüfwort' + nach1 : t)).join(' ');
  await tap('#' + W0.Z[i1].id, { extra: true });
  const feld = await page.evaluate(() => { const e = document.getElementById('ef-zi'); return e ? { wert: e.value, fokus: document.activeElement === e, h: e.getBoundingClientRect().height, fs: parseFloat(getComputedStyle(e).fontSize) } : null; });
  // Z8: Geht die Tastatur auf, wird die Seite niedriger: Das Feld bleibt darüber zu sehen
  { await page.setViewportSize({ width: 412, height: 560 }); await page.waitForTimeout(500); const T8 = await page.evaluate(() => { const e = document.getElementById('ef-zi').getBoundingClientRect(), r = document.querySelector('#einfach .ef-rolle').getBoundingClientRect(), b = document.querySelector('#einfach .ef-btn.primary').getBoundingClientRect(); return { feld: [Math.round(e.top), Math.round(e.bottom)], rolle: [Math.round(r.top), Math.round(r.bottom)], knopf: Math.round(b.bottom), fokus: document.activeElement && document.activeElement.id }; }); await shot('einfach-woerter-tastatur'); await page.setViewportSize({ width: 412, height: 915 }); await page.waitForTimeout(400);
    check(T8.feld[0] >= T8.rolle[0] && T8.feld[1] <= T8.rolle[1] && T8.knopf <= 560 && T8.fokus === 'ef-zi', 'Z8 Mit offener Tastatur bleibt das Textfeld zu sehen, der Knopf darunter auch', `Feld ${T8.feld.join('–')} im Bereich ${T8.rolle.join('–')}, Knopf bis ${T8.knopf} von 560`); }
  await page.locator('#ef-zi').fill(neu1); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  const W1 = await wLage(), a0 = wFlach(W0.worte), a1 = wFlach(W1.worte);
  const zeitenGleich = a0.length === a1.length && a0.every((w, n) => w.i === a1[n].i && w.s === a1[n].s && w.e === a1[n].e), anders = a0.filter((w, n) => a1[n] && w.t !== a1[n].t).length;
  check(feld && feld.wert === W0.Z[i1].text && feld.fokus && feld.fs >= 16 && feld.h >= 48 && !W1.offen && zeitenGleich && anders === 1 && a1.some(w => w.t === vor1 + 'Prüfwort' + nach1),
    'N3 Zeile antippen, ein Wort berichtigen: nur dieses Wort ändert sich, alle Zeiten bleiben', `„${W0.Z[i1].text}“ → „${neu1}“, ${anders} Wort geändert` + (W1.offen ? ' · die Zeile ist noch offen' : ''));
  const imTitel = new RegExp('(^|[^\\p{L}\\p{N}])' + kern1.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}\\p{N}])', 'iu').test(W0.titel);
  check(!imTitel || W1.titel.includes('Prüfwort'), 'N4 der Titel folgt der Berichtigung', imTitel ? `„${W0.titel}“ → „${W1.titel}“` : `„${kern1}“ steht nicht im Titel „${W0.titel}“`);
  // merken: gilt für die übrigen Stellen und für künftige Videos; vergessen nimmt es zurück
  const fragt = W1.frage.includes(`„${kern1}“`) && W1.frage.includes('„Prüfwort“');
  await tap('#ef-merken', { extra: true }); await page.waitForTimeout(300);
  const W2 = await wLage(), kl = x => x.toLocaleLowerCase('de-DE');
  const kuenftig = await page.evaluate(k => window.SP_WORTSCHUTZ([{ s: 0, e: 1, t: k + ',' }, { s: 1, e: 2, t: 'bleibt' }]).map(w => w.t).join(' '), kern1);
  const uebrig = wFlach(W2.worte).filter(w => kl(wKern(w.t)[1]) === kl(kern1)).length;
  await page.locator('#einfach .ef-abschnitt .ef-liste li .ef-ib').first().tap(); await page.waitForTimeout(200);
  const W3 = await wLage();
  check(fragt && W2.gemerkt.some(x => x.von === kern1 && x.zu === 'Prüfwort') && kuenftig === 'Prüfwort, bleibt' && uebrig === 0 && W3.gemerkt.length === W0.gemerkt.length,
    'N5 Schreibweise merken: gilt für die übrigen Stellen und künftige Videos; „nicht mehr merken“ nimmt es zurück', `„${W1.frage}“ · künftig: „${kuenftig}“ · noch ${uebrig}-mal alt`);
  // eine andere Zeile: ein Wort mehr (die Zeiten werden nur in dieser Zeile neu verteilt); nicht die Zeile der zurückgeholten Stelle
  const tabu = new Set(ziel.ids), i2 = W3.karten.findIndex((c, n) => n !== i1 && W3.Z[n] && !W3.Z[n].aus && !c.ids.some(x => tabu.has(x)) && n < W3.Z.length - 1);
  const alt2 = W3.karten[i2], set2 = new Set(alt2.ids), w2alt = W3.worte[alt2.asset].filter(w => set2.has(w.i));
  await tap('#' + W3.Z[i2].id, { extra: true });
  await page.locator('#ef-zi').fill(alt2.text + ' wirklich'); await tap('#einfach .ef-uzl li.offen .ef-ja', { extra: true }); await page.waitForTimeout(300);
  const W4 = await wLage(), rest0 = W3.worte[alt2.asset].filter(w => !set2.has(w.i)), ids0 = new Set(rest0.map(w => w.i)), neu2 = W4.worte[alt2.asset].filter(w => !ids0.has(w.i)), rest1 = W4.worte[alt2.asset].filter(w => ids0.has(w.i));      // neu2: die ganze Zeile; was vorn gleich blieb, behält Kennung und Zeit
  const s0 = w2alt[0].s, e0 = w2alt[w2alt.length - 1].e;
  check(neu2.length === w2alt.length + 1 && neu2.every(w => w.s >= s0 - 0.001 && w.e <= e0 + 0.001) && neu2.map(w => w.t).join(' ') === alt2.text + ' wirklich' && JSON.stringify(rest0) === JSON.stringify(rest1),
    'N3 ein Wort mehr: Die Zeiten werden nur in dieser Zeile neu verteilt, alles andere bleibt', `${w2alt.length} → ${neu2.length} Wörter in ${s0.toFixed(2)} bis ${e0.toFixed(2)} s`);
  // Abbrechen lässt die Zeile, wie sie war
  const i3 = W4.Z.findIndex(z => !z.aus);
  await tap('#' + W4.Z[i3].id, { extra: true }); await page.locator('#ef-zi').fill('etwas ganz anderes'); await tap('#einfach .ef-uzl li.offen .ef-ib:last-child', { extra: true }); await page.waitForTimeout(200);
  const W5 = await wLage();
  check(JSON.stringify(W5.worte) === JSON.stringify(W4.worte), 'N3 Abbrechen lässt die Zeile, wie sie war');
  await tap('#einfach .ef-btn.primary', { extra: true });            // Fertig
  await until(async () => (await screen()) === 'aendern', 5000, 'zurück zu Ändern');
  // B17: Bildbearbeitung im selben Durchgang auf 40 %
  await bereich('bild');
  await tap('#ef-bild', { extra: true });
  await until(async () => (await screen()) === 'bild', 5000, 'Bildbearbeitung');
  await bRegler(40, true);
  await tap('#einfach .ef-kopf .ef-ib', { extra: true });
  await until(async () => (await screen()) === 'aendern', 5000, 'zurück zu Ändern');
  // Q6: Ton am Schnitt im selben Durchgang wählen
  await bereich('ton');
  await tap('#ef-schnittton', { extra: true });
  await until(async () => (await screen()) === 'schnittton', 5000, 'Ton am Schnitt');
  await page.locator('#einfach .ef-toene button[data-ton="kamera"]').tap(); await page.waitForTimeout(200);
  await tap('#einfach .ef-kopf .ef-ib', { extra: true });
  await until(async () => (await screen()) === 'aendern', 5000, 'zurück zu Ändern');
  await tap('#ef-uebernehmen', { extra: true });
  // Wartezeit wie beim ersten Durchlauf: Das neue Berechnen dauert auf GitHub so lange wie der erste (490 bis über 600 s, je nach Rechner)
  await until(async () => (await screen()) === 'fertig', 900000, 'neu berechnet');
  geholt = await page.evaluate(z => { const SP = window.SP, k = SP.take(z.k), W = k ? SP.wordsOf(k).filter(w => z.ids.includes(w.i)) : []; return { drin: W.length > 0 && W.every(w => SP.isKept(k, w)), text: z.text, frisch: SP.exportState.stand === JSON.stringify(SP.P) }; }, ziel);
  check(geholt.drin && geholt.frisch, 'E7 einzelne Stelle zurückgeholt und neu berechnet', `„${geholt.text.slice(0, 40)}“`);
  const q6 = await tonLage();
  const b9 = await bLage();
  check(b9.st === 0.4 && b9.S === 0.4 && b9.merk === 0.4 && geholt.frisch, 'B17 „Übernehmen“ rechnet das Video mit 40 % Bildbearbeitung neu und merkt sich die Stärke für künftige Videos', `${b9.st}, gemerkt ${b9.merk}`);
  check(q6.cut === 'kamera' && q6.sfx === true && q6.merk === 'kamera' && geholt.frisch, 'Q6 „Übernehmen“ behält den Ton, rechnet das Video neu und merkt ihn sich für künftige Videos', `${q6.cut}, gemerkt: ${q6.merk}`);
  const wEnde = await page.evaluate(() => { const SP = window.SP; return { text: SP.cards().map(c => c.words.map(w => w.w.t).join(' ')).join(' '), frisch: SP.exportState.stand === JSON.stringify(SP.P), video: !!(SP.exportState.res && SP.exportState.res.blob && SP.exportState.res.blob.size > 1000), meldet: ((SP.exportState.res && SP.exportState.res.check) || []).filter(c => !c.ok).map(c => String(c.text || c.id || '').slice(0, 80)) }; });
  check(wEnde.text.includes('Prüfwort') && wEnde.text.includes('wirklich') && wEnde.frisch && wEnde.video, 'N4 „Übernehmen“ rechnet neu: Die Berichtigung steht im fertigen Video', (wEnde.frisch ? 'Video ist auf dem Stand des Projekts' : 'Video ist älter als das Projekt') + (wEnde.meldet.length ? ' · Endkontrolle meldet: ' + wEnde.meldet.join(' | ') : ' · Endkontrolle ohne Meldung'));
} else check(false, 'E7 einzelne Stelle zurückholen', 'die Automatik hat nichts herausgeschnitten');
check(crypto.createHash('sha256').update(fs.readFileSync(VIDEO)).digest('hex') === hash, 'E7 Original bleibt unberührt', path.basename(VIDEO) + ' (SHA-256 vorher und nachher gleich)');
// E7: Der neu berechnete Clip ist noch nicht gesichert. Zurück-Taste und „Neues Video“ fragen erst; „Abbrechen“ bleibt beim Clip
const rueckfrage = async () => { await page.waitForTimeout(300); return page.evaluate(() => { const d = document.querySelector('.ask'); return d ? d.innerText.replace(/\s+/g, ' ').trim() : ''; }); };
if (!SCHNELL) {
  const zr = await page.evaluate(() => window.__spApp.back());
  const f1 = await rueckfrage(); if (f1) await page.locator('.ask .btn:not(.primary)').tap();
  const s1 = await screen();
  await tap('#ef-neues', { extra: true });
  const f2 = await rueckfrage(); if (f2) await page.locator('.ask .btn:not(.primary)').tap();
  const s2 = await screen();
  check(zr === true && /Noch nicht gesichert/.test(f1) && /Noch nicht gesichert/.test(f2) && s1 === 'fertig' && s2 === 'fertig', 'E7 Nicht gesicherter Clip: Zurück-Taste und „Neues Video“ fragen erst, „Abbrechen“ bleibt beim Clip', `${f2.slice(0, 60)} → ${s1}, ${s2}`);
}
// Sprache wählen: Start → Weiter mit … → Stil → Ändern (beim Beispiel ohne Rückfrage)
await tap('#ef-neues', { extra: true });
const f3 = await rueckfrage(); if (f3) await page.locator('.ask .btn.primary').tap();
if (SCHNELL) check(!f3, 'E7 Beispiel: „Neues Video“ ohne Rückfrage', f3);
await until(async () => (await screen()) === 'start', 5000, 'Start');
await simple('start-weiter');
await tap(SCHNELL ? '#ef-beispiel' : '#ef-weiter', { extra: true });
await until(async () => (await screen()) === 'stil', 5000, 'Stil');
await tap('#ef-sprache', { extra: true });
await until(async () => (await screen()) === 'sprache', 5000, 'Sprache');
await simple('sprache');
// E7: Zurück-Taste des Handys geht einen Bildschirm zurück
const handy = await page.evaluate(() => { const a = window.__spApp.back(), s = window.SP.einfach.bildschirm(); return { a, s }; });
check(handy.a === true && handy.s === 'stil', 'E7 Zurück-Taste des Handys: ein Bildschirm zurück', JSON.stringify(handy));
console.log(`     (Taps außerhalb von E1: ${taps - tapsVorher})`);

// ---------- Profi-Werkzeuge: E4, E5, E6 ----------
await page.evaluate(() => window.SP.einfach.profi());
await page.waitForTimeout(400);
// Etwas zum Anzeigen in jedem Bereich: ein Bild und Musik dazu
await page.evaluate(async () => {
  const c = document.createElement('canvas'); c.width = 320; c.height = 240; const x = c.getContext('2d'); x.fillStyle = '#4a7'; x.fillRect(0, 0, 320, 240);
  const png = await new Promise(r => c.toBlob(r, 'image/png'));
  const sr = 44100, n = sr * 6, wav = new DataView(new ArrayBuffer(44 + n * 2)), w = (o, s) => [...s].forEach((ch, i) => wav.setUint8(o + i, ch.charCodeAt(0)));
  w(0, 'RIFF'); wav.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); wav.setUint32(16, 16, true); wav.setUint16(20, 1, true); wav.setUint16(22, 1, true); wav.setUint32(24, sr, true); wav.setUint32(28, sr * 2, true); wav.setUint16(32, 2, true); wav.setUint16(34, 16, true); w(36, 'data'); wav.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) wav.setInt16(44 + i * 2, Math.round(Math.sin(i / sr * 2 * Math.PI * 220) * 6000), true);
  await window.SP.addFiles([new File([png], 'Bild.png', { type: 'image/png' }), new File([wav.buffer], 'Lied.wav', { type: 'audio/wav' })]);
});
await page.waitForTimeout(800);
const E = await page.evaluate(() => window.SP_ERKL);
const TABS = ['auto', 'material', 'schnitt', 'transkript', 'text', 'marke', 'bilder', 'farbe', 'bild', 'ton', 'stimmen', 'kontrolle', 'export'];
const SELECT = { schnitt: () => { const g = window.SP.tl.segs[0]; if (g) window.SP.select({ type: 'seg', take: g.take.id, s: g.a }); }, text: () => window.SP.select({ type: 'cap', i: 0 }), bilder: () => { const o = window.SP.P.images[0]; if (o) window.SP.select({ type: 'img', id: o.id }); } };
const ohne = [], fachOffen = [], kleinPro = new Map(), inventur = [];
for (const t of TABS) {
  for (const auswahl of [false, true]) {
    if (auswahl && !SELECT[t]) continue;
    await page.evaluate(([t, s]) => { window.SP.select(null); window.SP.showTab(t); if (s) (new Function(s))(); }, [t, auswahl ? `(${SELECT[t]})()` : '']);
    await page.waitForTimeout(350);
    // Alle Bereiche aufklappen: auch was zugeklappt beginnt, muss erklärt und groß genug sein
    await page.evaluate(() => { for (const b of document.querySelectorAll('#panel .sec-kopf[aria-expanded="false"]')) b.click(); });
    await page.waitForTimeout(150);
    const info = await page.evaluate(([t, E]) => {
      const panel = document.getElementById('panel'), out = { seite: null, bereiche: [] };
      const ph = panel.querySelector('.ph'); out.seite = { titel: ph && ph.querySelector('h2') ? ph.querySelector('h2').textContent : '', frage: !!(ph && ph.querySelector('.ef-frage')), text: E.seite[t] || '' };
      let rest = '';
      for (const s of panel.querySelectorAll('section.sec')) {
        const k = s.querySelector(':scope > h3 .sec-kopf span'), titel = k ? k.textContent.trim() : '';
        const body = s.querySelector('.sec-in'), txt = [s.innerText, ...[...s.querySelectorAll('[aria-label],[title]')].map(e => e.getAttribute('aria-label') || e.getAttribute('title'))].join(' ').replace(/\n/g, ' ');
        if (!titel) { rest += ' ' + txt; continue; }
        out.bereiche.push({ titel, frage: !!s.querySelector(':scope > h3 .ef-frage'), text: E.bereich[t + '|' + titel] || E.bereich[titel] || '', inhalt: txt.replace(titel, '').slice(0, 4000), offen: !!(body && !body.hidden) });
      }
      // Inhalt ohne benannten Bereich und der Kopf der Seite: erklärt die Erklärung der Seite
      out.rest = rest + ' ' + [...panel.querySelectorAll('.ph, .ef-unter')].map(e => e.innerText).join(' ');
      return out;
    }, [t, E]);
    if (!info.seite.frage) ohne.push(`Seite ${t}`);
    for (const w of fachIn(info.rest)) if (!erklaert(w, info.seite.text)) fachOffen.push(`${t}: „${w}“ (Seite)`);
    for (const b of info.bereiche) {
      if (!b.frage) ohne.push(`${t}: ${b.titel}`);
      for (const w of fachIn(b.inhalt)) if (!erklaert(w, b.text) && !erklaert(w, info.seite.text)) fachOffen.push(`${t}: „${w}“ in ${b.titel}`);
      if (INVENTUR) inventur.push(`${t} | ${b.titel} | ${fachIn(b.inhalt).join(', ') || '-'} | ${b.text ? 'erklärt' : 'FEHLT'} | ${b.inhalt.slice(0, 160).replace(/\s+/g, ' ')}`);
    }
    if (INVENTUR) inventur.push(`${t} | (Seite: ${info.seite.titel}) | ${fachIn(info.rest).join(', ') || '-'} | ${info.seite.text ? 'erklärt' : 'FEHLT'} | ${info.rest.slice(0, 160).replace(/\s+/g, ' ')}`);
    // E6 in den Profi-Werkzeugen: Kopf, Leiste, Seite, Vorschau und Zeitleiste
    for (const sel of ['#top', '#rail', '#panel', '#stage', '#time']) {
      const s = await scanIn(sel, 44); if (!s) continue;
      for (const k of s.klein) kleinPro.set(`${sel} ${k}`, (kleinPro.get(`${sel} ${k}`) || []).concat(t));
    }
    await shot(`profi-${t}${auswahl ? '-auswahl' : ''}`);
  }
}
if (INVENTUR) { console.log('\nInventur (Seite | Bereich | Fachwörter | Erklärung | Inhalt):'); for (const l of [...new Set(inventur)]) console.log('  ' + l); console.log(''); }
// Dazu im Quelltext: jeder Bereich, den die Seite benennen kann, auch die nur selten sichtbaren (Gesang, Auswahl)
const quelle = fs.readFileSync(path.join(DIRS[0], 'www/index.html'), 'utf8'), titel = new Set();
for (let i = quelle.indexOf('U.sec('); i >= 0; i = quelle.indexOf('U.sec(', i + 6)) {
  let j = i + 6, tief = 0, q = null; const a = j;
  for (; j < quelle.length; j++) { const c = quelle[j]; if (q) { if (c === q && quelle[j - 1] !== '\\') q = null; continue; } if (c === "'" || c === '"' || c === '`') q = c; else if (c === '(' || c === '[' || c === '{') tief++; else if (c === ')' || c === ']' || c === '}') { if (!tief) break; tief--; } else if (c === ',' && !tief) break; }
  for (const m of quelle.slice(a, j).matchAll(/'([^']+)'/g)) titel.add(m[1]);
}
for (const m of quelle.matchAll(/titleSec\('\w+', '([^']+)'/g)) titel.add(m[1]);
const keys = Object.keys(E.bereich), ohneText = [...titel].filter(t => !keys.some(k => k === t || k.endsWith('|' + t)));
check(!ohneText.length, `E4 jeder benennbare Bereich im Quelltext hat eine Erklärung (${titel.size} Titel)`, ohneText.join('; '));
check(!ohne.length, 'E4 jede Werkzeug-Seite und jeder benannte Bereich mit „?“', ohne.length + ' ohne: ' + ohne.slice(0, 12).join('; ') + (ohne.length > 12 ? ' …' : ''));
check(!fachOffen.length, 'E4 Fachwörter in den Erklärungen erklärt', [...new Set(fachOffen)].slice(0, 12).join('; '));
// E5: alle Erklärungen
const texte = [...Object.entries(E.seite).map(([k, v]) => ['Seite ' + k, v]), ...Object.entries(E.bereich)];
const schwer = texte.map(([k, v]) => ({ k, ...wstf(v) })).filter(x => x.satz > 2 || x.wert > 7);
const werte = texte.map(([, v]) => wstf(v).wert);
check(!schwer.length, 'E5 Erklärungen: höchstens 2 Sätze, Wiener Sachtextformel höchstens 7', `${texte.length} Erklärungen, Mittel ${(werte.reduce((a, b) => a + b, 0) / werte.length).toFixed(1)}, höchstens ${Math.max(...werte).toFixed(1)}` + (schwer.length ? '; zu schwer: ' + schwer.slice(0, 8).map(x => `${x.k} (${x.wert}, ${x.satz} Sätze)`).join('; ') : ''));
const klein = [...kleinPro.entries()].map(([k, v]) => `${k} [${[...new Set(v)].join(',')}]`);
check(!klein.length, 'E6 Profi-Werkzeuge: Tippflächen mindestens 44 × 44', klein.length + (klein.length ? ': ' + klein.slice(0, 14).join('; ') + (klein.length > 14 ? ' …' : '') : ''));
// „?“ öffnet die Erklärung und schließt sie wieder (Seite Ton, Bereich Lautheit)
await page.evaluate(() => window.SP.showTab('ton'));
await page.waitForTimeout(300);
const frage = page.locator('#panel section.sec', { hasText: 'Lautheit' }).locator('.ef-frage').first();
await frage.scrollIntoViewIfNeeded(); await frage.tap(); await page.waitForTimeout(300);
const auf = await page.evaluate(() => { const b = [...document.querySelectorAll('#panel .ef-erkl')].map(e => e.textContent); return { b, exp: document.querySelector('#panel section.sec .ef-frage[aria-expanded="true"]') ? 'true' : 'false' }; });
await page.locator('#panel .ef-erkl').first().scrollIntoViewIfNeeded(); await shot('profi-erklaerung');
await page.locator('#panel section.sec', { hasText: 'Lautheit' }).locator('.ef-frage').first().tap(); await page.waitForTimeout(300);
const zu = await page.evaluate(() => document.querySelectorAll('#panel .ef-erkl').length);
check(auf.b.length === 1 && /LUFS/.test(auf.b[0]) && auf.exp === 'true' && zu === 0, '„?“ zeigt die Erklärung und verbirgt sie wieder', (auf.b[0] || '').slice(0, 70));

// E7: aus den Profi-Werkzeugen mit einem Tipp zurück
await page.locator('#b-einfach').tap();
await page.waitForTimeout(300);
check(await page.evaluate(() => !document.getElementById('einfach').hidden), 'E7 aus den Profi-Werkzeugen mit einem Tipp zurück');
const hz = await page.evaluate(() => { window.SP.einfach.profi(); const a = window.__spApp.back(); return { a, an: window.SP.einfach.an() }; });
check(hz.a === true && hz.an, 'E7 Zurück-Taste in den Profi-Werkzeugen führt in den einfachen Modus', JSON.stringify(hz));

// ---------- E13 „Jetzt filmen“ und E15 (Beenden des Vorhörens), in einer frisch geöffneten App ----------
if (!SCHNELL) {
  const ctx2 = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.6, isMobile: true, hasTouch: true }), q = await ctx2.newPage(), taste = sel => q.locator(sel).first().tap();
  q.on('pageerror', e => errors.push('Filmen: ' + String(e && e.message || e)));
  await q.addInitScript(attrappe); await q.goto(`${base}/assets/www/index.html`); await q.waitForFunction(() => window.SP && window.SP.ready === true, null, { timeout: 120000 });
  const wo = () => q.evaluate(() => window.SP.einfach.bildschirm()), geladen = () => until(() => q.evaluate(() => window.SP.P.takes.length > 0 && !window.SP.importing()), 120000, 'Aufnahme geladen');
  const einfach2 = async label => { await q.waitForTimeout(300); const s = await scan(q, '#einfach', 48), f = fachIn(s.text); await q.screenshot({ path: path.join(SHOTS, `einfach-${label}.png`) }); check(s.gelb.length <= 1 && s.n <= 8 && !f.length && !s.klein.length, `E2/E3/E6 ${label}: höchstens 1 gelber Knopf und 8 Bedienelemente, keine Fachwörter, Tippflächen mindestens 48 × 48`, `${s.gelb.length} gelb, ${s.n} Bedienelemente${f.length ? ', Fachwörter: ' + f.join(', ') : ''}${s.klein.length ? ', zu klein: ' + s.klein.slice(0, 4).join('; ') : ''}`); await glasPruefen(q, label); return s; };
  // Z4: Beim ersten Öffnen zeigt die Figur einmal, was die App tut: erst das rohe Bild, dann geht die Schnittkante darüber
  const S4 = await until(() => q.evaluate(() => !!document.querySelector('#ef-startbild > .ef-alt')), 8000, 'Vorher und nachher'), S4e = await until(() => q.evaluate(() => !document.querySelector('#ef-startbild > .ef-alt')), 8000, 'fertig');
  // Z8: Die App sagt, wie hoch Statusleiste und Knopfleiste sind; dahinter liegt nur das Bild, kein Knopf. Uhr und Akku werden über
  // einem hellen Bild dunkel
  const Z8 = await q.evaluate(async () => { const R = () => { const k = [...document.querySelectorAll('#einfach button')].map(b => b.getBoundingClientRect()).filter(r => r.width); return { oben: Math.min(...k.map(r => r.top)), unten: Math.max(...k.map(r => r.bottom)), blatt: document.querySelector('.ef-blatt').getBoundingClientRect().bottom, bild: document.querySelector('.ef-bildfl').getBoundingClientRect().top }; }; const vor = R(); window.__spApp.rand(28, 48); await window.SP.sleep(400); const mit = R(), edge = window.__t.edge.slice(), hell = window.__t.bars.slice(-1)[0]; window.SP.einfach.profi(); await window.SP.sleep(200); const profi = { edge: window.__t.edge.slice(-1)[0], ro: getComputedStyle(document.documentElement).getPropertyValue('--ro').trim(), bars: window.__t.bars.slice(-1)[0] }; document.getElementById('b-einfach').click(); await window.SP.sleep(300); const wieder = R(); window.__spApp.rand(0, 0); await window.SP.sleep(200); return { vor, mit, edge, hell, profi, wieder, sicht: innerHeight }; });
  check(S4 && S4e, 'Z4 Der erste Start zeigt einmal vorher und nachher: Die Schnittkante geht über das Bild, danach steht es still', '');
  check(Z8.edge[0] === true && Z8.mit.oben >= 28 && Z8.mit.unten <= Z8.sicht - 48 && Math.abs(Z8.mit.blatt - (Z8.sicht - 48 - 10)) < 1 && Z8.mit.bild <= 0 && Z8.hell === true && Z8.profi.edge === false && Z8.profi.bars === false && /^(0px)?$/.test(Z8.profi.ro) && Z8.wieder.oben >= 28,
    'Z8 Das Bild reicht bis hinter Statusleiste und Knopfleiste, kein Knopf liegt darunter; Uhr und Akku sind über einem hellen Bild dunkel; in den Profi-Werkzeugen hält die App selbst Abstand', `Knöpfe von ${Math.round(Z8.mit.oben)} bis ${Math.round(Z8.mit.unten)} von ${Z8.sicht} (Leisten 28 und 48)`);
  // Z3: Ein neuer Bildschirm steht in höchstens 400 ms (vom Tippen bis zum übernächsten Bild), hin und zurück
  const Z3 = await q.evaluate(async () => { const bild = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))), L = []; for (const b of ['#ef-filmen', '#ef-karte', '#ef-karte-ok', '.ef-kopf .ef-ib']) { const t0 = performance.now(); document.querySelector('#einfach ' + b).click(); await bild(); L.push(Math.round(performance.now() - t0)); await window.SP.sleep(450); } return { L, schirm: window.SP.einfach.bildschirm() }; });
  check(Z3.schirm === 'start' && Z3.L.every(x => x <= 400), 'Z3 Ein neuer Bildschirm steht in höchstens 400 ms', Z3.L.join(', ') + ' ms');
  await taste('#ef-filmen'); await until(async () => (await wo()) === 'filmen', 5000, 'Filmen'); await einfach2('filmen');
  const F1 = await q.evaluate(() => ({ tipps: [...document.querySelectorAll('#einfach .ef-filmtipps li')].map(l => l.innerText.replace(/\n/g, ': ')), regie: !!document.getElementById('ef-karte'), knopf: (document.querySelector('#einfach .ef-btn.primary') || {}).id, unten: Math.round(document.getElementById('ef-kamera').getBoundingClientRect().bottom), sicht: innerHeight }));
  await taste('#ef-karte'); await until(async () => (await wo()) === 'karte', 5000, 'Regie-Karte'); await einfach2('karte');
  {
    const F = ['#fff', '#000', '#f00', '#0f0', '#00f', '#ff0', '#0ff', '#f0f', 'Streifen'], K2 = {};
    for (const f of F) { await q.evaluate(f => { const c = document.createElement('canvas'); c.width = 90; c.height = 160; const x = c.getContext('2d'); if (f === 'Streifen') ['#fff', '#f0f', '#000', '#ff0', '#0ff', '#fff'].forEach((s, i) => { x.fillStyle = s; x.fillRect(i * 15, 0, 15, 160); }); else { x.fillStyle = f; x.fillRect(0, 0, 90, 160); } window.SP_MATT.setze(c, null, { sofort: true }); }, f); await q.waitForTimeout(60); K2[f] = (await glasIn(q)).kontrast; }
    check(Object.values(K2).every(k => k >= 4.5), 'Z2 Auch vor einem weißen, schwarzen oder grellbunten Bild bleibt jede Schrift lesbar (mindestens 4,5 : 1): Das Glas tönt sich selbst', Object.entries(K2).map(([f, k]) => `${f} ${k}`).join(', '));
  }
  await taste('#ef-karte-ok'); const zurueck = await wo();
  const wahl = q.waitForEvent('filechooser'); await taste('#ef-kamera'); const ch = await wahl; const K1 = await q.evaluate(() => window.__t.auswahl.slice(-1)[0]); await ch.setFiles(VIDEO);
  const da = await until(async () => (await wo()) === 'stil', 10000, 'Schritt 2'); await geladen();
  const F2 = await q.evaluate(() => ({ takes: window.SP.P.takes.length, capture: document.getElementById('pick').hasAttribute('capture') }));
  check(F1.tipps.length === 3 && F1.regie && F1.knopf === 'ef-kamera' && F1.unten <= F1.sicht && zurueck === 'filmen' && K1 && K1.accept === 'video/*' && K1.capture === 'user' && !K1.mehrere && da && F2.takes === 1 && !F2.capture,
    'E13 „Jetzt filmen“ zeigt drei Filmtipps und den Weg zur Regie-Karte; „Kamera öffnen“ verlangt eine Aufnahme statt einer Datei, und die Aufnahme geht ohne weiteren Tipp in Schritt 2', `${F1.tipps.join(' | ')}; gefragt wird nach ${K1 ? K1.accept + ', capture=' + K1.capture : '–'}`);
  // Z4: Über das Bild wischen wechselt den Stil, die Kante folgt dem Finger; vor dem ersten Stil gibt das Bild nur ein Stück nach
  await until(() => q.evaluate(() => document.getElementById('ef-vor').classList.contains('da')), 40000, 'Vorschau'); await q.waitForTimeout(600);
  {
    const cdp = await ctx2.newCDPSession(q), finger = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const zug = async (a, b, halt) => { await finger('touchStart', a, 250); for (let i = 1; i <= 14; i++) { await finger('touchMove', a + (b - a) * i / 14, 251); await q.waitForTimeout(20); } await q.waitForTimeout(60); const m = halt ? await q.evaluate(halt) : null; await finger('touchEnd'); await q.waitForTimeout(900); return m; };
    const st = () => q.evaluate(() => ({ stil: window.SP.einfach.zustand().stil, gross: document.getElementById('ef-stil-vor').dataset.stil, an: document.querySelector('#einfach .ef-stil[aria-checked="true"]').dataset.wahl, rest: document.querySelectorAll('#ef-vor .ef-alt, #ef-vor .ef-kante').length }));
    const kante = () => { const c = document.querySelector('#ef-vor > .ef-alt'); return c ? parseFloat(c.style.clipPath.match(/-?[\d.]+px/g)[2]) : -1; };
    const s0 = await st(), m1 = await zug(330, 170, kante), s1 = await st(), m2 = await zug(200, 255, kante), s2 = await st(), m3 = await zug(120, 330, kante), s3 = await st(), z4 = await zug(100, 320, () => parseFloat(document.getElementById('ef-vor').style.getPropertyValue('--zug')) || 0), s4 = await st();
    check(s0.stil === 'kino' && m1 > 0 && s1.stil === 'tiktok' && s1.gross === 'tiktok' && s1.an === 'tiktok' && m2 > 0 && s2.stil === 'tiktok' && m3 > 0 && s3.stil === 'kino' && s3.gross === 'kino' && z4 > 15 && z4 <= 54 && s4.stil === 'kino' && ![s1, s2, s3, s4].some(s => s.rest),
      'Z4 Über das Bild wischen wechselt den Stil: Die Kante folgt dem Finger, ein kurzer Zug springt zurück, vor dem ersten Stil gibt das Bild höchstens 54 px nach', `${s0.stil} → ${s1.stil} → (kurz) ${s2.stil} → ${s3.stil}; Gummiband ${z4.toFixed(0)} px`);
    // Z1 auf kleinen Bildschirmen: alles bis zum Hauptknopf ohne Rollen
    const klein = []; for (const [w, h] of [[360, 640], [412, 805]]) { await q.setViewportSize({ width: w, height: h }); await q.waitForTimeout(300); const g = await glasIn(q); klein.push(...glasFehler(g).map(f => `${w}×${h}: ${f}`)); if (g.rollt > 1) klein.push(`${w}×${h}: rollt um ${g.rollt} px`); } await q.setViewportSize({ width: 412, height: 915 }); await q.waitForTimeout(300);
    check(!klein.length, 'Z1 Schritt 2 passt auch auf kleine Bildschirme (360 × 640 und 412 × 805) ohne Rollen', klein.join('; '));
  }
  // E15: Andere Sprache → neu zuhören in dieser Sprache; zurück zum Anfang → Schluss
  const hoert = lang => until(() => q.evaluate(l => { const r = window.SP.asr.run; return !!(r && r.vor && r.sprache === l); }, lang), 40000, 'Vorhören ' + lang);
  const h1 = await hoert('de');
  const sprache = async k => { await taste('#ef-sprache'); await until(async () => (await wo()) === 'sprache', 5000, 'Sprache'); await q.evaluate(k => document.querySelectorAll('#einfach .ef-wahl button')[Object.keys(window.SP.asr.LANG).indexOf(k)].click(), k); await until(async () => (await wo()) === 'stil', 5000, 'zurück in Schritt 2'); };
  await sprache('en'); const h2 = await hoert('en'); await sprache('de'); const h3 = await hoert('de');
  await q.evaluate(() => window.__spApp.back()); const t15 = Date.now(), aus = await until(() => q.evaluate(() => !window.SP.asr.run), 30000, 'Vorhören beendet'), ms = Date.now() - t15, amStart = await wo(); await q.waitForTimeout(1600);
  const E15 = await q.evaluate(() => ({ run: !!window.SP.asr.run, worte: Object.values(window.SP.P.words || {}).some(w => w.length), meldungen: window.__t.work.filter(w => w.on && (/Zuhören/.test(w.text) || w.ask)).length, toasts: [...document.querySelectorAll('#toasts .toast')].map(t => t.textContent) }));
  check(h1 && h2 && h3 && aus && amStart === 'start' && !E15.run && !E15.worte && !E15.meldungen && !E15.toasts.length, 'E15 Das Vorhören folgt der Sprache (andere Sprache: neu zuhören) und endet, wenn man zum Anfang zurückgeht; ohne Meldung und ohne Benachrichtigung', `beendet nach ${(ms / 1000).toFixed(1)} s${E15.toasts.length ? '; Meldungen: ' + E15.toasts.join(' | ') : ''}`);
  // E13: Android hat die App beim Filmen beendet: Die Aufnahme wartet, der Start bietet sie an. Danach ist sie weg
  await q.evaluate(() => { window.__t.wartet = Date.now() - 60000; window.__spApp.aufnahme(); }); await einfach2('aufnahme-wartet');
  const W1 = await q.evaluate(() => { const b = document.getElementById('ef-aufnahme'); return { text: b ? b.textContent.trim() : '', label: b ? b.getAttribute('aria-label') : '', gelb: [...document.querySelectorAll('#einfach .ef-btn.primary')].map(x => x.id).join() }; });
  const wahl2 = q.waitForEvent('filechooser'); await taste('#ef-aufnahme'); const ch2 = await wahl2, K2 = await q.evaluate(() => { window.__t.wartet = 0; return window.__t.auswahl.slice(-1)[0]; }); await ch2.setFiles(VIDEO);
  const da2 = await until(async () => (await wo()) === 'stil', 10000, 'Schritt 2'); await geladen(); await q.evaluate(() => window.__spApp.back()); await until(async () => (await wo()) === 'start', 5000, 'Start');
  const W2 = await q.evaluate(() => ({ weg: !document.getElementById('ef-aufnahme'), gelb: [...document.querySelectorAll('#einfach .ef-btn.primary')].map(x => x.id).join() }));
  check(W1.text === 'Aufnahme schneiden' && /^Deine Aufnahme von (gestern, )?\d\d:\d\d schneiden$/.test(W1.label) && W1.gelb === 'ef-aufnahme' && K2 && K2.accept === 'video/x-aufnahme' && !K2.capture && da2 && W2.weg && W2.gelb === 'ef-waehlen',
    'E13 Hat Android die App beim Filmen beendet, bietet der Start die Aufnahme an; ein Tipp, und es geht mit ihr weiter', `„${W1.text}“`);
  // M5: erst Musik laden, dann Bilder, dann noch ein Bild. Alles bleibt dabei, und jeder Knopf zeigt, was er geladen hat
  {
    const MUSIK = path.join(OUT, 'm5-musik.wav'), BILDER = [1, 2, 3].map(n => path.join(OUT, `m5-bild${n}.png`));
    if (!fs.existsSync(MUSIK)) execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=frequency=330:duration=12', '-c:a', 'pcm_s16le', '-ar', '44100', MUSIK]);
    BILDER.forEach((b, n) => { if (!fs.existsSync(b)) execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', ['testsrc2=s=720x900', 'smptebars=s=1280x720', 'rgbtestsrc=s=800x800'][n], '-frames:v', '1', b]); });
    const w3 = q.waitForEvent('filechooser'); await taste('#ef-waehlen'); await (await w3).setFiles(VIDEO); await until(async () => (await wo()) === 'stil', 10000, 'Schritt 2'); await geladen();
    const dazu = async (sel, dateien) => { const c = q.waitForEvent('filechooser'); await taste(sel); await (await c).setFiles(dateien); await q.waitForTimeout(300); await until(() => q.evaluate(() => !window.SP.importing()), 60000, 'geladen'); await q.waitForTimeout(900);
      // M14: Nach Bildern gehen die Felder von selbst auf, beim ersten neuen Bild; danach geht es mit „Fertig“ zurück
      auf.push(await q.evaluate(() => { const b = window.SP.einfach.bildschirm(), ro = document.querySelector('#einfach .ef-rolle').getBoundingClientRect(), K = [...document.querySelectorAll('.ef-b-karte')]; return [b, K.length, K.filter(k => { const r = k.getBoundingClientRect(); return r.top >= ro.top - 1 && r.bottom <= ro.bottom + 1; }).map(k => k.querySelector('b').textContent.replace('Bild ', '')).join('+'), K.every(k => [...k.querySelectorAll('input')].map(i => i.id.replace(/\d+$/, '') + (i.value ? 'voll' : '')).join() === 'ef-b-wort-,ef-b-quelle-')].join(' '); }));
      if (sel === '#ef-bilder') { await einfach2('bilder-gleich-' + auf.length); if ((await wo()) === 'bilder') await taste('#ef-bilder-ok'); await q.waitForTimeout(500); }
      return q.evaluate(() => { const P = window.SP.P, k = id => document.getElementById(id), ro = document.querySelector('#einfach .ef-rolle'); return { musik: P.music && P.assets[P.music.asset] ? P.assets[P.music.asset].name : '', bilder: Object.values(P.assets).filter(a => a.kind === 'image').length, m: k('ef-musik').textContent.trim(), ml: k('ef-musik').getAttribute('aria-label'), b: k('ef-bilder').textContent.trim(), nr: document.querySelectorAll('#ef-bildnr .ef-bildnr-e').length, zeile: new Set(['ef-musik', 'ef-bilder', 'ef-sprache'].map(id => Math.round(k(id).getBoundingClientRect().top))).size, rollt: ro.scrollHeight - ro.clientHeight, schirm: window.SP.einfach.bildschirm(), wahl: window.__t.auswahl.slice(-1)[0] || {}, mz: k('ef-musik').querySelector('svg').innerHTML, bz: k('ef-bilder').querySelector('svg').innerHTML }; }); };
    const striche = z => (z.match(/M/g) || []).length;      // Plus: zwei Striche, Haken: einer
    const auf = [], A1 = await dazu('#ef-musik', [MUSIK]), A2 = await dazu('#ef-bilder', BILDER.slice(0, 2)), A3 = await dazu('#ef-bilder', BILDER.slice(2));
    // Dasselbe auf einem schmalen Handy (360 Punkte breit): weiter eine Zeile, und es bleibt Luft für eine zweistellige Zahl
    await q.setViewportSize({ width: 360, height: 640 }); await q.waitForTimeout(400);
    const A4 = await q.evaluate(() => { const r = id => document.getElementById(id).getBoundingClientRect(), w = document.querySelector('#einfach .ef-wahlen').getBoundingClientRect(); return { zeile: new Set(['ef-musik', 'ef-bilder', 'ef-sprache'].map(id => Math.round(r(id).top))).size, luft: Math.round((w.right - r('ef-sprache').right) * 10) / 10, hoch: Math.round(Math.min(...['ef-musik', 'ef-bilder', 'ef-sprache'].map(id => r(id).height))), breit: Math.round(Math.min(...['ef-musik', 'ef-bilder', 'ef-sprache'].map(id => r(id).width))) }; });
    await q.setViewportSize({ width: 412, height: 915 }); await q.waitForTimeout(400);
    check(A1.musik === 'm5-musik.wav' && A1.bilder === 0 && /^Musik ist dabei: m5-musik\.wav/.test(A1.ml) && A1.b === 'Bilder' && A2.musik === 'm5-musik.wav' && A2.bilder === 2 && A2.b === '2 Bilder' && A2.nr === 2 && A3.musik === 'm5-musik.wav' && A3.bilder === 3 && A3.b === '3 Bilder' && A3.m === 'Musik' && A3.zeile === 1 && A3.rollt <= 1 && A3.schirm === 'stil'
      && /^audio\//.test(A1.wahl.accept || '') && !A1.wahl.mehrere && !A1.wahl.capture && A2.wahl.accept === 'image/*' && A2.wahl.mehrere && !A2.wahl.capture && A3.wahl.accept === 'image/*' && !A3.wahl.capture
      && A4.zeile === 1 && A4.luft >= 12 && A4.hoch >= 48 && A4.breit >= 48
      && striche(A1.mz) === 1 && striche(A1.bz) === 2 && A2.bz === A1.mz && A3.bz === A1.mz && A3.mz === A1.mz,      // Haken, sobald etwas dabei ist; vorher das Plus
      'M5 Erst Musik laden, dann zwei Bilder, dann noch eins: Die Musik bleibt, die Bilder kommen dazu, jeder Knopf zeigt mit Haken (und Zahl), was er geladen hat, und alles passt weiter in eine Zeile, auch auf einem schmalen Handy (360 Punkte breit)',
      `Musik „${A3.musik}“, ${A3.bilder} Bilder; Knöpfe „${A3.m}“ und „${A3.b}“; „${A1.ml}“; bei 360 Punkten Breite ${A4.zeile === 1 ? 'eine Zeile' : A4.zeile + ' Zeilen'}, ${A4.luft} frei`);
    await einfach2('stil-musik-bilder');
    check(auf[0] === 'stil 0  true' && /^bilder 2 1\+2 true$/.test(auf[1]) && /^bilder 3 .*3 true$/.test(auf[2]),
      'M14 Sobald Bilder geladen sind, gehen die Felder für Stichwort und Quelle von selbst auf, beim ersten neuen Bild; nach Musik nicht', auf.join(' | '));
    // Andere Musik gewählt und zurückgenommen („Rückgängig“ in der Meldung): Der Knopf nennt wieder die vorige, die Bilder bleiben
    const MUSIK2 = path.join(OUT, 'm5-andere.wav'); if (!fs.existsSync(MUSIK2)) execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=9', '-c:a', 'pcm_s16le', '-ar', '44100', MUSIK2]);
    const A5 = await dazu('#ef-musik', [MUSIK2]); await q.evaluate(() => window.SP.undo()); await q.waitForTimeout(700);
    const A6 = await q.evaluate(() => ({ ml: document.getElementById('ef-musik').getAttribute('aria-label'), b: document.getElementById('ef-bilder').textContent.trim() }));
    check(/^Musik ist dabei: m5-andere\.wav/.test(A5.ml) && /^Musik ist dabei: m5-musik\.wav/.test(A6.ml) && A6.b === '3 Bilder', 'M5 Musik ersetzt und mit „Rückgängig“ zurückgeholt: Der Knopf nennt wieder die vorige, die Bilder bleiben', `„${A5.ml}“ → „${A6.ml}“`);
    // M9: Falsch gewählt? Die Musik nimmt ein Tipp heraus, ein Bild das Kreuz in „Deine Bilder“ (ein Tipp auf das Bild öffnet es); „Rückgängig“ holt beides zurück
    const dabei9 = () => q.evaluate(() => ({ l: [...document.querySelectorAll('#ef-bildnr button')].map(b => b.textContent.trim() + ' ' + Math.round(Math.min(b.getBoundingClientRect().width, b.getBoundingClientRect().height))), b: document.getElementById('ef-bilder').textContent.trim(), m: !!window.SP.P.music, n: Object.values(window.SP.P.assets).filter(a => a.kind === 'image').map(a => a.name).sort().join() }));
    const D0 = await dabei9(); await q.locator('#ef-bildnr .ef-bildnr-e').nth(1).tap(); await q.waitForTimeout(500); await einfach2('bilder'); await q.locator('.ef-b-karte .ef-ib').nth(1).tap(); await q.waitForTimeout(500); const X = () => q.evaluate(() => [window.SP.einfach.bildschirm(), document.querySelectorAll('.ef-b-karte').length].join(' ')), X1 = await X(); await q.locator('#toasts button', { hasText: 'Rückgängig' }).last().tap(); await q.waitForTimeout(500); const X2 = await X(); await q.locator('.ef-b-karte .ef-ib').nth(1).tap(); await q.waitForTimeout(500); await taste('#ef-bilder-ok'); await q.waitForTimeout(500); const D1 = await dabei9();
    await q.evaluate(() => window.SP.undo()); await q.waitForTimeout(600); const D2 = await dabei9();
    await q.locator('#ef-bildnr .ef-bildnr-m').tap(); await q.waitForTimeout(500); const D3 = await dabei9(); await q.locator('#toasts button', { hasText: 'Rückgängig' }).last().tap(); await q.waitForTimeout(600); const D4 = await dabei9();
    check(D0.l.length === 4 && D0.l.every(x => +x.split(' ').pop() >= 48) && X1 === 'bilder 2' && X2 === 'bilder 3' && D1.b === '2 Bilder' && D1.l.length === 3 && D1.m && D2.b === '3 Bilder' && D2.n === D0.n && !D3.m && D3.b === '3 Bilder' && D4.m && D4.n === D0.n,
      'M9 Ein falsches Bild (Tipp darauf, dann das Kreuz) oder die Musik (ein Tipp) kommt in Schritt 2 wieder heraus, und „Rückgängig“ holt es zurück', `${D0.l.join(', ')} → ${D1.b}, zurück ${D2.b}; Musik ${D3.m ? 'noch da' : 'heraus'}, zurück ${D4.m ? 'da' : 'weg'}`);
    // M10 bis M13: Zu jedem Bild ein Stichwort und die Quelle (Ibos Wunsch vom 1. Januar 2027). Getippt wie am Handy, dann an einer festen Mitschrift gesetzt und gezeichnet
    await q.locator('#ef-bildnr .ef-bildnr-e').first().tap(); await q.waitForTimeout(500);
    const schreib = async (sel, s) => { await taste(sel); await q.keyboard.type(s); }; await schreib('#ef-b-wort-1', 'Hut'); await schreib('#ef-b-quelle-1', 'Reuters'); await schreib('#ef-b-wort-2', 'New York, Kater'); await schreib('#ef-b-quelle-2', 'Foto: Anna Beispiel'); await schreib('#ef-b-wort-3', 'Zebra'); await q.keyboard.press('Enter'); await q.waitForTimeout(300);
    await taste('#ef-bilder-ok'); await q.waitForTimeout(500); await q.locator('#ef-bildnr .ef-bildnr-e').nth(2).tap(); await q.waitForTimeout(500);
    const F10 = await q.evaluate(() => [...document.querySelectorAll('.ef-b-karte input')].map(i => i.value).join('|')); await taste('#ef-bilder-ok'); await q.waitForTimeout(400);
    const M = await q.evaluate(async () => {
      const SP = window.SP, k = SP.P.takes[0], W = 'Das ist mein Hut aus Stroh. Den habe ich neulich in New York gekauft. Zu Hause wartet schon mein Kater. Er schläft den ganzen Tag auf dem Sofa.'.split(' ').map((w, i) => ({ s: +(0.9 + i * 0.55).toFixed(2), e: +(1.3 + i * 0.55).toFixed(2), t: w }));
      SP.setWords(k.asset, W, 'json'); SP.edit('ganz', P => { P.takes[0].kept = [[0, P.takes[0].b0]]; P.images = []; P.title.on = false; P.captions.on = false; SP.autoImages(P, []); });
      const nr = Object.fromEntries(window.SP_REGIE.bildNummern(SP).map(b => [b.asset, b.nr])), wann = w => { const x = SP.tlWords().find(y => SP.plain(y.w.t) === w); return x ? x.t0 : -1; }, L = () => Object.fromEntries(SP.P.images.map(o => [nr[o.asset], SP.itemTime(o)]));
      const a = L(), out = { stelle: { 1: +(a[1].t0 - wann('hut')).toFixed(2), 2: +(a[2].t0 - wann('new')).toFixed(2), 3: !!a[3] } };
      // gespeichert und wieder geöffnet
      const P2 = SP.cleanProject ? SP.cleanProject(JSON.parse(JSON.stringify(SP.P))) : null; out.wieder = P2 ? Object.values(P2.assets).filter(x => x.kind === 'image').map(x => [(x.keys || []).join('+'), x.quelle || ''].join(':')).join('|') : 'nicht lesbar';
      // gezeichnet: derselbe Augenblick mit und ohne Quelle, in jeder Anordnung und in jedem Format. Der Unterschied ist die Quelle: klein, unten, ganz im Bild
      const malen = (W, H, t) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { alpha: false, willReadFrequently: true }); SP.render(x, W, H, t, () => ({ img: SP.A.get(k.asset).thumbs[0].c, w: SP.A.get(k.asset).w, h: SP.A.get(k.asset).h, rot: 0 }), { purpose: 'muster', grade: null }); return x.getImageData(0, 0, W, H).data; };
      const o = SP.P.images.find(y => nr[y.asset] === 2), A = SP.P.assets[o.asset], f0 = SP.P.format, l0 = o.layout; out.bild = {};
      for (const [f, W, H] of [['9:16', 540, 960], ['4:5', 540, 675], ['16:9', 960, 540]]) for (const l of ['karte', 'voll', 'teilung', 'ecke']) {
        SP.P.format = f; o.layout = l; const r = SP.itemTime(o), t = (r.t0 + r.t1) / 2, q0 = A.quelle, a = malen(W, H, t); A.quelle = ''; const b = malen(W, H, t); A.quelle = q0; let x0 = W, x1 = -1, y0 = H, y1 = -1;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 60) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
        out.bild[f + ' ' + l] = [x0 / W, x1 / W, y0 / H, y1 / H, (y1 - y0) / Math.min(W, H)].map(v => +v.toFixed(3)); }
      // Mit Untertiteln, in jedem Stil und an jedem Platz: Die Quelle liegt nie unter ihnen und im Hochformat über der Leiste von Instagram und TikTok (ab 80 %)
      const C0 = JSON.stringify(SP.P.captions); out.cap = []; let n = 0;
      for (const [stil, y] of Object.keys(SP.auto.STYLES).flatMap(s => [[s, 0], [s, 0.2], [s, 0.48]])) for (const [l, bb] of [['karte', [1600, 900]], ['karte', [900, 900]], ['karte', [900, 1600]], ['voll', [900, 1600]], ['teilung', [1600, 900]], ['ecke', [900, 900]]]) {
        SP.P.format = '9:16'; o.layout = l; const B = SP.A.get(o.asset), w0 = B.w, h0 = B.h; B.w = bb[0]; B.h = bb[1]; const K = { ...SP.CAPS[SP.auto.STYLES[stil].caps] }; delete K.label; Object.assign(SP.P.captions, K, { style: SP.auto.STYLES[stil].caps, on: true }); const cx = document.createElement('canvas').getContext('2d'); SP.P.captions.y = y || 0.78 - Math.max(...SP.cards().map(c => SP.capBox(cx, c, 360, 640).h)) / 640 / 2;
        const r = SP.itemTime(o), t = (r.t0 + r.t1) / 2, W = 360, H = 640, q0 = A.quelle; A.quelle = ''; const unt = malen(W, H, t), kasten = SP.cards().filter(c => c.end > r.t0 && c.t0 < r.t1).map(c => SP.capBox(cx, c, W, H));
        A.quelle = q0; const mit = malen(W, H, t); let y0 = H, y1 = -1; for (let yy = 0; yy < H; yy++) for (let x = 0; x < W; x++) { const i = (yy * W + x) * 4; if (Math.abs(mit[i] - unt[i]) + Math.abs(mit[i + 1] - unt[i + 1]) + Math.abs(mit[i + 2] - unt[i + 2]) > 60) { if (yy < y0) y0 = yy; if (yy > y1) y1 = yy; } }
        const a0 = Math.min(...kasten.map(k => k.y)), a1 = Math.max(...kasten.map(k => k.y + k.h)); n++; B.w = w0; B.h = h0;
        if (y1 < 0 || (y1 > a0 + 1 && y0 < a1 - 1) || y1 / H > 0.81 || y0 / H < 0.08) out.cap.push([stil, y, l, bb.join('x'), +(y0 / H).toFixed(3), +(y1 / H).toFixed(3), +(a0 / H).toFixed(3), +(a1 / H).toFixed(3)]);
      }
      out.capN = n; SP.P.captions = JSON.parse(C0);
      SP.P.format = f0; o.layout = l0; const r = SP.itemTime(o), vor = malen(270, 480, r.t0 - 0.05), nach = (A.quelle = '', malen(270, 480, r.t0 - 0.05)); A.quelle = 'Foto: Anna Beispiel'; out.davor = vor.reduce((m, v, i) => Math.max(m, Math.abs(v - nach[i])), 0);
      out.texte = ['Reuters', 'Foto: Anna', '© dpa', 'Quelle: NASA', '  ', 'Bildung.de', 'Fotostudio Kern'].map(SP.quellenText);
      // nach dem Schneiden ein neues Stichwort: Das Bild zieht um; ein Wort, das nicht vorkommt, lässt es stehen
      const um = (id, w) => { SP.P.assets[id].keys = [w]; const ok = SP.bildAmWort(SP.P, id), z = L()[nr[id]]; SP.changed('live', { live: true }); return [ok, +z.t0.toFixed(2)]; }; const eins = SP.P.images.find(y => nr[y.asset] === 1).asset; out.um = [um(eins, 'Sofa'), +wann('sofa').toFixed(2), um(eins, 'Zebra')];
      // Das Wort fällt ganz am Ende des Clips: Das Bild beginnt etwas früher, statt an einem anderen Satz zu landen
      const so = W.find(x => x.t === 'Sofa.'); SP.edit('kurz', P => { P.takes[0].kept = [[0, so.e + 0.4]]; P.images = []; P.assets[eins].keys = ['Sofa']; }); SP.edit('setzen', P => { SP.autoImages(P, []); }); const e = L()[1]; out.ende = e ? [+(e.t0 - wann('sofa')).toFixed(2), +(e.t1 - e.t0).toFixed(2)] : null;
      return out;
    });
    check(F10 === 'Hut|Reuters|New York, Kater|Foto: Anna Beispiel|Zebra|', 'M10 In Schritt 2 öffnet ein Tipp auf ein Bild „Deine Bilder“: je Bild ein Feld für das Stichwort und darunter eins für die Quelle; was getippt ist, bleibt', F10);
    const B11 = Object.entries(M.bild), unten = { karte: 0.35, voll: 0.7, teilung: 0.42, ecke: 0.24 }, schief = B11.filter(([n, [x0, x1, y0, y1, hoch]]) => !(x1 > x0 && x0 >= 0.01 && x1 <= 0.99 && y1 < 0.985 && y0 >= unten[n.split(' ')[1]] && hoch > 0.012 && hoch < 0.06));
    check(!schief.length && M.davor <= 20,
      'M11 Die Quelle steht klein unten am Bild, ganz im Rahmen, in jeder Anordnung und jedem Format, und nur, solange das Bild zu sehen ist', B11.map(([n, v]) => `${n}: ${Math.round(v[2] * 100)} bis ${Math.round(v[3] * 100)} % der Höhe`).join('; ') + (schief.length ? '; daneben: ' + JSON.stringify(schief) : '') + `; kurz davor höchstens ${M.davor} von 255 Unterschied`);
    check(!M.cap.length && M.capN >= 40, 'M11 Mit Untertiteln, in jedem Stil und an jedem Platz: Die Quelle liegt nie unter ihnen und im Hochformat über der Leiste von Instagram und TikTok (ab 80 %)', `${M.capN} Lagen geprüft${M.cap.length ? '; daneben: ' + JSON.stringify(M.cap.slice(0, 8)) : ''}`);
    check(M.texte.join('|') === 'Quelle: Reuters|Foto: Anna|© dpa|Quelle: NASA||Quelle: Bildung.de|Quelle: Fotostudio Kern', 'M11 „Quelle:“ steht von selbst davor, außer der Hinweis hat schon seine eigene Form; ohne Eingabe steht nichts da', M.texte.join(' | '));
    check(Math.abs(M.stelle[1] + 0.12) < 0.06 && Math.abs(M.stelle[2] + 0.12) < 0.06 && M.stelle[3] && M.um[0][0] && Math.abs(M.um[0][1] - M.um[1] + 0.12) < 0.06 && !M.um[2][0] && M.um[2][1] === M.um[0][1] && !!M.ende && M.ende[0] < 0 && M.ende[0] > -1.6 && M.ende[1] >= 1.2,
      'M12 Das Bild kommt bei seinem Stichwort, auch bei einem kurzen und bei einem aus zwei Wörtern; ein Bild, dessen Wort nicht fällt, bleibt trotzdem dabei. Nach dem Schneiden zieht es zu einem neuen Stichwort um, und ein Wort, das nicht vorkommt, lässt es stehen. Fällt es ganz am Ende des Clips, beginnt das Bild etwas früher', JSON.stringify([M.stelle, M.um, M.ende]));
    check(M.wieder === 'Hut:Reuters|New York+Kater:Foto: Anna Beispiel|Zebra:', 'M13 Stichwort und Quelle bleiben beim Speichern und Öffnen', M.wieder);
  }
  await ctx2.close();
}

// ---------- D9: Ein Handy, dessen H.264-Kodierer die Web-Ansicht nicht nutzen kann. Dann nimmt die App das Video in Echtzeit auf ----------
{
  const ctx3 = await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true }), r = await ctx3.newPage(), taste = sel => r.locator(sel).first().tap(), wo = () => r.evaluate(() => window.SP.einfach.bildschirm());
  r.on('pageerror', e => errors.push('Ersatzweg: ' + String(e && e.message || e)));
  await r.addInitScript(attrappe); await r.goto(`${base}/assets/www/index.html`); await r.waitForFunction(() => window.SP && window.SP.ready === true, null, { timeout: 120000 });
  await r.evaluate(() => { const SP = window.SP, t = SP.toast; SP.canExport = async () => false; window.__meldungen = []; SP.toast = (m, o) => { window.__meldungen.push(String(m)); return t(m, o); }; });
  const los = async () => { await until(async () => (await wo()) === 'stil', 30000, 'Schritt 2'); await taste('#ef-los'); await until(async () => (await wo()) === 'arbeit', 10000, 'Arbeit'); await until(async () => (await wo()) !== 'arbeit', 240000, 'Ersatzweg fertig'); return wo(); };
  await taste('#ef-beispiel'); const s1 = await los();
  const D9 = s1 === 'fertig' ? await r.evaluate(async () => {
    const SP = window.SP, c = document.createElement('canvas'), hell = []; c.width = 36; c.height = 64; const x = c.getContext('2d', { willReadFrequently: true }), v = document.createElement('video'); v.muted = true; v.src = SP.exportState.url; await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = no; });
    for (const t of [0.1, 0.5, 1, 2, 4, 7, 10]) { v.currentTime = t; await new Promise(ok => { v.onseeked = ok; setTimeout(ok, 4000); }); x.drawImage(v, 0, 0, 36, 64); const d = x.getImageData(0, 20, 36, 24).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; hell.push(Math.round(s / (d.length / 4 * 3))); }
    return { hell, echtzeit: !!SP.exportState.res.report.realtime, w: v.videoWidth, h: v.videoHeight, dur: v.duration, soll: SP.tl.dur, probe: SP.exportState.res.report.probe || null };
  }) : null;
  check(D9 && D9.echtzeit && D9.w === 1080 && D9.h === 1920 && Math.abs(D9.dur - D9.soll) < 0.3 && D9.hell.every(h => h > 60), 'D9 Ohne den H.264-Kodierer des Handys: Das Video entsteht in Echtzeit und zeigt vom ersten Moment an ein Bild, nie Schwarz', D9 ? `Helligkeit ${D9.hell.join(', ')} von 255, ${D9.dur.toFixed(1)} s (soll ${D9.soll.toFixed(1)})` : `Bildschirm „${s1}“`);
  // Die Probe, die darüber wacht: zwei Blicke je Sekunde auf das gelesene Bild, dazu Stellen aus der fertigen Datei
  const Pr = D9 && D9.probe;
  check(!!Pr && Pr.n > 4 && Pr.leer === 0 && Pr.soll >= 60 && Pr.hell > 60 && Pr.datei.length >= 3 && Pr.datei.every(m => m > 60) && Pr.letztes > 6.8,
    'D9 Die Probe des Ersatzwegs sieht das Bild: in jedem gelesenen Bild, und an mindestens drei Stellen der aufgenommenen Datei', Pr ? `${Pr.n} Blicke, ${Pr.leer} ohne Bild, gelesen bis ${Pr.hell} von 255 hell (Vorschaubilder bis ${Pr.soll}); Datei: ${Pr.datei.join(', ')}` : 'keine Probe im Ergebnis');
  // Wie am Android-Emulator (Lauf 20): Das Videoelement meldet ein Bild, gezeichnet kommt fast Schwarz (3 von 255), während die
  // Vorschaubilder desselben Videos hell sind. Bis 3.0.126 ging das als Bild durch, und der Clip ohne Bild galt als fertig
  const neuesBeispiel = async () => { await until(async () => (await wo()) === 'start', 5000, 'Start'); await taste('#ef-beispiel'); await until(async () => (await wo()) === 'stil', 30000, 'Schritt 2');
    let n = -1, gleich = 0; await until(async () => { const m = await r.evaluate(() => { const SP = window.SP, k = SP.P.takes[0], A = k && SP.A.get(k.asset); return A && A.thumbs && !SP.importing() ? A.thumbs.length : 0; }); gleich = m >= 3 && m === n ? gleich + 1 : 0; n = m; return gleich >= 5; }, 60000, 'Vorschaubilder'); };
  // Nur das Video selbst (über 12 s), nicht der fertige Clip (10,8 s), in den die App am Ende hineinsieht. Bis Lauf 132 malte der Test auch ihn an:
  // Lag ein eingeblendetes Bild unter drei Blicken, sah die Datei dort schwarz aus, und die App lehnte zu Recht ab (16 von 49 Durchläufen)
  const schwarzAn = () => r.evaluate(() => { const P = CanvasRenderingContext2D.prototype; if (!window.__zeichne) window.__zeichne = P.drawImage;
    P.drawImage = function (q, ...a) { if (!(q instanceof HTMLVideoElement) || q.duration < 12) return window.__zeichne.call(this, q, ...a); const [x, y, w, h] = a.length >= 8 ? a.slice(4, 8) : a.length >= 4 ? a : [a[0], a[1], q.videoWidth, q.videoHeight], f = this.fillStyle; this.fillStyle = 'rgb(3,3,3)'; this.fillRect(x, y, w, h); this.fillStyle = f; }; window.__meldungen.length = 0; });
  const schwarzAus = () => r.evaluate(() => { if (window.__zeichne) CanvasRenderingContext2D.prototype.drawImage = window.__zeichne; window.__meldungen.length = 0; });
  await r.evaluate(() => document.getElementById('ef-neues').click()); await neuesBeispiel(); await schwarzAn();
  const s3 = await los(), m3 = await r.evaluate(() => window.__meldungen.join(' · ')), P3 = await r.evaluate(() => window.SP.probeEchtzeit || null);
  check(s3 === 'stil' && /kann das Video nicht schreiben/.test(m3) && !!P3 && P3.heil && P3.n > 4 && P3.leer === P3.n && P3.hell <= 8 && P3.soll >= 60,
    'D9 Liefert das Videoelement fast schwarze Bilder (3 von 255), obwohl die Vorschaubilder hell sind, sagt die App das und bleibt in Schritt 2, statt einen Clip ohne Bild zu zeigen',
    `Bildschirm „${s3}“, „${m3}“; Probe: ${P3 ? `${P3.leer} von ${P3.n} Blicken ohne Bild, gelesen bis ${P3.hell} von 255 hell, Vorschaubilder bis ${P3.soll}` : 'keine'}`);
  // Gegenprobe, ein wirklich dunkles Video: Die Vorschaubilder sind so dunkel wie das gelesene Bild. Das ist kein Fehler des Handys.
  // Über dem Beispiel liegt ein helles Bild, das gut ein Drittel der Fläche deckt: Die Datei muss dort hell gefunden werden. Bis Lauf 134
  // zählte die App den mittleren Punkt, der sprang je nach Rechner auf Dunkel, und sie verwarf einen heilen Clip
  await r.evaluate(() => window.__spApp.back()); await neuesBeispiel();
  await r.evaluate(() => { const SP = window.SP, A = SP.A.get(SP.P.takes[0].asset); for (const x of A.thumbs) { const g = x.c.getContext('2d'); g.fillStyle = 'rgb(5,5,5)'; g.fillRect(0, 0, x.c.width, x.c.height); } window.__meldungen.length = 0; });
  const s4 = await los(), m4 = await r.evaluate(() => window.__meldungen.join(' · ')), P4 = await r.evaluate(() => ((window.SP.exportState.res || {}).report || {}).probe || null);
  check(s4 === 'fertig' && !/kann das Video nicht schreiben/.test(m4) && !!P4 && P4.n > 4 && P4.leer === 0 && P4.soll >= 0 && P4.soll < 60 && P4.datei.length >= 1 && P4.datei.filter(m => m > 8).length >= Math.min(2, P4.datei.length),
    'D9 Gegenprobe: Ein wirklich dunkles Video (auch seine Vorschaubilder sind dunkel) gilt nicht als Fehler des Handys; der Clip wird fertig',
    `Bildschirm „${s4}“${m4 ? `, „${m4}“` : ', keine Meldung'}; Probe: ${P4 ? `${P4.leer} von ${P4.n} Blicken ohne Bild, gelesen bis ${P4.hell} von 255 hell, Vorschaubilder bis ${P4.soll}; Datei, hellster Punkt: ${P4.datei.join(', ')}` : 'keine; zuletzt gesehen: ' + JSON.stringify(await r.evaluate(() => window.SP.probeEchtzeit || null))}`);
  await schwarzAus();
  // Ein langsames Gerät: Ein Bild zu zeichnen dauert 4 Sekunden (am Emulator drei Blicke in elf Sekunden). Das gibt auf jedem Rechner zwei oder drei Blicke, nie vier
  await r.evaluate(() => window.__spApp.back()); await neuesBeispiel(); await schwarzAn();
  await r.evaluate(() => { const SP = window.SP, R = window.__malen = SP.render; SP.render = function (...a) { const e = R.apply(this, a); if (a[5] && a[5].purpose === 'export') { const t = performance.now(); while (performance.now() - t < 4000); } return e; }; });
  const s5 = await los(), m5 = await r.evaluate(() => window.__meldungen.join(' · ')), P5 = await r.evaluate(() => window.SP.probeEchtzeit || null);
  await r.evaluate(() => { window.SP.render = window.__malen; }); await schwarzAus();
  check(s5 === 'stil' && /kann das Video nicht schreiben/.test(m5) && !!P5 && P5.heil && P5.n >= 2 && P5.n < 4 && P5.leer === P5.n,
    'D9 Auf einem langsamen Gerät kommen nur wenige Blicke zusammen: Sind alle ohne Bild, reicht das für die Meldung', `Bildschirm „${s5}“; Probe: ${P5 ? `${P5.leer} von ${P5.n} Blicken ohne Bild, Datei ${P5.heil ? 'lesbar' : 'nicht lesbar'}` : 'keine'}`);
  // Gelesen wird ein helles Bild, aufgenommen wird Schwarz: Das sieht nur der Blick in die fertige Datei
  await r.evaluate(() => window.__spApp.back()); await neuesBeispiel(); await r.evaluate(() => { const H = HTMLCanvasElement.prototype; window.__strom = H.captureStream; H.captureStream = function (fps) { const c = document.createElement('canvas'); c.width = this.width; c.height = this.height; const g = c.getContext('2d', { alpha: false }); window.__schwarz = setInterval(() => { g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); }, 40); return window.__strom.call(c, fps); }; window.__meldungen.length = 0; });
  const s6 = await los(), m6 = await r.evaluate(() => window.__meldungen.join(' · ')), P6 = await r.evaluate(() => window.SP.probeEchtzeit || null);
  await r.evaluate(() => { HTMLCanvasElement.prototype.captureStream = window.__strom; clearInterval(window.__schwarz); window.__meldungen.length = 0; });
  check(s6 === 'stil' && /kann das Video nicht schreiben/.test(m6) && !!P6 && P6.heil && P6.leer === 0 && P6.datei.length >= 3 && P6.datei.every(m => m <= 8),
    'D9 Ist nur die aufgenommene Datei schwarz, das fertige Bild aber hell, sagt die App das auch', `Bildschirm „${s6}“; Probe: ${P6 ? `${P6.leer} von ${P6.n} Blicken ohne Bild, Datei: ${P6.datei.join(', ')}` : 'keine'}`);
  // Gegenprobe: eine dunkle Strecke mitten im hellen Video (Handy liegt auf dem Tisch). Die Vorschaubilder dort sind auch dunkel
  await r.evaluate(() => window.__spApp.back()); await neuesBeispiel(); await r.evaluate(() => { const SP = window.SP, A = SP.A.get(SP.P.takes[0].asset), von = 2, bis = 9, P = CanvasRenderingContext2D.prototype, Z = window.__zeichne = window.__zeichne || P.drawImage;
    for (const x of A.thumbs) if (x.t >= von - 1 && x.t <= bis + 1) { const g = x.c.getContext('2d'); g.fillStyle = 'rgb(3,3,3)'; g.fillRect(0, 0, x.c.width, x.c.height); }
    P.drawImage = function (q, ...a) { if (!(q instanceof HTMLVideoElement) || q.currentTime < von || q.currentTime > bis || q.duration < 12) return Z.call(this, q, ...a); const [x, y, w, h] = a.length >= 8 ? a.slice(4, 8) : a.length >= 4 ? a : [a[0], a[1], q.videoWidth, q.videoHeight], f = this.fillStyle; this.fillStyle = 'rgb(3,3,3)'; this.fillRect(x, y, w, h); this.fillStyle = f; }; window.__meldungen.length = 0; });
  const s7 = await los(), m7 = await r.evaluate(() => window.__meldungen.join(' · ')), P7 = await r.evaluate(() => ((window.SP.exportState.res || {}).report || {}).probe || null); await schwarzAus();
  check(s7 === 'fertig' && !/kann das Video nicht schreiben/.test(m7) && !!P7 && P7.leer === 0, 'D9 Gegenprobe: Eine dunkle Strecke mitten in einem hellen Video kostet niemanden seinen Clip', `Bildschirm „${s7}“${m7 ? `, „${m7}“` : ', keine Meldung'}; Probe: ${P7 ? `${P7.leer} von ${P7.n} Blicken ohne Bild` : 'keine'}`);
  // Ein schwarzer Anfang, bevor das erste Vorschaubild kommt (bei zwei Minuten Video liegt es bei 2,5 s): Die Bilder danach sind hell, schwarz ist es trotzdem zu Recht.
  // Hier sechs Sekunden: Ein langsamer Rechner blickt nur einmal je Sekunde hin, und aus den ersten drei blieb nach dem Schneiden ein einziger Blick (Lauf 138)
  await r.evaluate(() => document.getElementById('ef-neues').click()); await neuesBeispiel(); await r.evaluate(() => { const SP = window.SP, A = SP.A.get(SP.P.takes[0].asset), P = CanvasRenderingContext2D.prototype, Z = window.__zeichne = window.__zeichne || P.drawImage; A.thumbs = A.thumbs.filter(x => x.t > 7);
    P.drawImage = function (q, ...a) { if (!(q instanceof HTMLVideoElement) || q.currentTime > 6 || q.duration < 12) return Z.call(this, q, ...a); const [x, y, w, h] = a.length >= 8 ? a.slice(4, 8) : a.length >= 4 ? a : [a[0], a[1], q.videoWidth, q.videoHeight], f = this.fillStyle; this.fillStyle = 'rgb(3,3,3)'; this.fillRect(x, y, w, h); this.fillStyle = f; }; window.__meldungen.length = 0; });
  const s8 = await los(), m8 = await r.evaluate(() => window.__meldungen.join(' · ')), P8 = await r.evaluate(() => window.SP.probeEchtzeit || null); await schwarzAus();
  check(s8 === 'fertig' && !/kann das Video nicht schreiben/.test(m8) && !!P8 && P8.leer >= 2, 'D9 Gegenprobe: Ein schwarzer Anfang, zu dem es noch kein Vorschaubild gibt, kostet niemanden seinen Clip', `Bildschirm „${s8}“${m8 ? `, „${m8}“` : ', keine Meldung'}; Probe: ${P8 ? `${P8.leer} von ${P8.n} Blicken schwarz` : 'keine'}`);
  // Die App ist fünf Sekunden nicht vorn (kein Bildtakt): Die Aufnahme hält an und läuft danach weiter. Früher liefen Ton und Aufnahme, und im Clip stand das Bild
  await r.evaluate(() => document.getElementById('ef-neues').click()); await neuesBeispiel(); await r.evaluate(() => { window.__takt = window.requestAnimationFrame.bind(window); window.__meldungen.length = 0; });
  await taste('#ef-los'); await until(() => r.evaluate(() => { const E = window.SP.exportState.run; return !!E && E.live && E.p > 0.3; }), 120000, 'Aufnahme läuft'); const text9 = await r.evaluate(() => (document.getElementById('ef-rest') || {}).textContent);
  const weg = await r.evaluate(async () => { const SP = window.SP, W = []; window.requestAnimationFrame = f => { W.push(f); return W.length; }; const ruhe = ms => new Promise(ok => setTimeout(ok, ms)); await ruhe(1500); const a = SP.exportState.run.p, text = SP.einfach.arbeit().text; await ruhe(3500); const b = SP.exportState.run.p; window.requestAnimationFrame = window.__takt; for (const f of W) window.__takt(f); return { a, b, text }; });
  await until(async () => (await wo()) !== 'arbeit', 240000, 'Ersatzweg fertig'); const s9 = await wo(), P9 = await r.evaluate(() => window.SP.probeEchtzeit || null);
  const L9 = s9 === 'fertig' ? await r.evaluate(async () => { const SP = window.SP, B = await new Response(SP.exportState.res.blob).arrayBuffer(), v = document.createElement('video'); v.muted = true; v.src = SP.exportState.url; await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = no; }); const a = await new OfflineAudioContext(1, 48000, 48000).decodeAudioData(B); return { bild: v.duration, ton: a.duration, soll: SP.tl.dur }; }) : null;
  check(s9 === 'fertig' && /Lass die App offen/.test(text9) && /Öffne die App/.test(weg.text) && weg.b === weg.a && !!L9 && Math.abs(L9.bild - L9.soll) < 1.2 && Math.abs(L9.ton - L9.bild) < 0.3, 'D9 Ist die App während der Aufnahme nicht vorn, hält die Aufnahme an und läuft danach weiter: Der Clip ist so lang wie geplant, und der Text auf dem Bildschirm und in der Benachrichtigung sagt es',
    `Bildschirm „${s9}“; „${text9}“, „${weg.text}“; Stand ${weg.a.toFixed(2)} und nach 3,5 s ${weg.b.toFixed(2)}; ${L9 ? `Bild ${L9.bild.toFixed(1)} s, Ton ${L9.ton.toFixed(1)} s (soll ${L9.soll.toFixed(1)})` : 'kein Clip'}; Probe: ${JSON.stringify(P9)}`);
  // Mitten in der Aufnahme nimmt das Handy der App den Videoschreiber weg: sofort eine klare Meldung, kein halber Clip
  await r.evaluate(() => document.getElementById('ef-neues').click()); await neuesBeispiel(); await r.evaluate(() => { const M = window.__M = window.MediaRecorder; window.MediaRecorder = class extends M { constructor(...a) { super(...a); window.__rec = this; } }; window.__meldungen.length = 0; });
  await taste('#ef-los'); await until(() => r.evaluate(() => { const E = window.SP.exportState.run; return !!E && E.live && E.p > 0.4; }), 120000, 'Aufnahme läuft'); await r.evaluate(() => window.__rec.stop()); const t10 = Date.now();
  await until(async () => (await wo()) !== 'arbeit', 60000, 'Meldung'); const ms10 = Date.now() - t10, s10 = await wo(), m10 = await r.evaluate(() => { window.MediaRecorder = window.__M; return window.__meldungen.join(' · '); });
  check(s10 === 'stil' && /Die Aufnahme ist abgebrochen/.test(m10) && ms10 < 5000, 'D9 Bricht die Aufnahme mittendrin ab, sagt die App das sofort, statt einen halben Clip als fertig zu zeigen', `Bildschirm „${s10}“, „${m10}“, nach ${ms10} ms`);
  // Das Gerät schreibt nach vier Sekunden keine Bilder mehr, der Ton läuft weiter: Die Datei ist so lang wie geplant, aber im Clip steht das Bild
  await r.evaluate(() => window.__spApp.back()); await neuesBeispiel(); await r.evaluate(() => { const H = HTMLCanvasElement.prototype, S = window.__strom = H.captureStream; H.captureStream = function (fps) { const q = this, c = document.createElement('canvas'), T = performance.now(); c.width = q.width; c.height = q.height; const g = c.getContext('2d', { alpha: false }); window.__schwarz = setInterval(() => { if (performance.now() - T < 4000) g.drawImage(q, 0, 0); }, 60); return S.call(c, fps); }; window.__meldungen.length = 0; });
  const s12 = await los(), m12 = await r.evaluate(() => window.__meldungen.join(' · ')), P12 = await r.evaluate(() => { HTMLCanvasElement.prototype.captureStream = window.__strom; clearInterval(window.__schwarz); window.__meldungen.length = 0; return window.SP.probeEchtzeit || null; });
  check(s12 === 'stil' && /kam beim Aufnehmen nicht mit/.test(m12) && !!P12 && P12.letztes >= 0 && P12.letztes < 7, 'D9 Kommen nach ein paar Sekunden keine Bilder mehr in die Datei, während der Ton weiterläuft, gilt das nicht als fertiger Clip', `Bildschirm „${s12}“, „${m12}“; letztes Bild bei ${P12 ? P12.letztes : '?'} s von ${P12 ? P12.lang : '?'} s`);
  // „Regie: Video zwei einblenden“: Zu sehen ist das zweite Video, nicht das Hauptvideo
  const ROT = path.join(OUT, 'ersatz-rot.mp4'); execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=0xd02020:s=360x640:r=30:d=6', '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', ROT]);
  await r.evaluate(() => window.__spApp.back()); await neuesBeispiel();
  const E11 = await r.evaluate(async b64 => {
    const SP = window.SP, b = atob(b64), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
    const vor = new Set(SP.A.keys()), k = SP.P.takes[0]; await SP.importFiles([new File([u], 'rot.mp4', { type: 'video/mp4' })]); const neu = [...SP.A.keys()].find(x => !vor.has(x)); SP.edit('Einblendung', P => { P.takes = P.takes.filter(x => x.asset !== neu); P.regie = Object.assign(P.regie || {}, { clips: [{ key: 'rot', take: k.id, asset: neu, s: k.kept[0][0] + 1.5, dur: 4 }] }); });
    const T = window.SP_REGIE.einblendungen(SP)[0]; if (!T) return { fehlt: 'Einblendung', takes: SP.P.takes.length };
    // Gemessen wird, was die App in die Aufnahme zeichnet, nicht die Datei: Ein langsamer Rechner schreibt am Anfang nur alle paar Sekunden ein Bild
    // (Lauf 136: bis 4,8 s stand das erste), und die Einblendung fiele zwischen zwei Bilder
    const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }), L = []; c.width = c.height = 8;
    await SP.exportRealtime({}, q => { if (!q.canvas) return; x.drawImage(q.canvas, 0, 0, 8, 8); const d = x.getImageData(0, 0, 8, 8).data, s = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j++) s[j] += d[i + j] / 64; L.push([+(SP.tl.dur - q.rest).toFixed(2), ...s.map(Math.round)]); });
    const rot = f => f[1] > 90 && f[1] > 2 * f[2] && f[1] > 2 * f[3], drin = L.filter(f => f[0] > T.t0 + 0.3 && f[0] < T.t1 - 0.3), davor = L.filter(f => f[0] < T.t0 - 0.1), nach = L.filter(f => f[0] > T.t1 + 0.3);
    return { t0: T.t0, t1: T.t1, drin: [drin.filter(rot).length, drin.length], vor: [davor.filter(rot).length, davor.length], nach: [nach.filter(rot).length, nach.length], farbe: drin[0] };
  }, fs.readFileSync(ROT).toString('base64'));
  check(!!E11.drin && E11.drin[1] >= 1 && E11.drin[0] === E11.drin[1] && E11.nach[1] >= 1 && !E11.nach[0] && !E11.vor[0], 'D9 „Regie: Video zwei einblenden“ zeigt auch auf diesem Weg das zweite Video und danach wieder das erste', E11.drin ? `von ${E11.t0} bis ${E11.t1.toFixed(1)} s eingeblendet: ${E11.drin[0]} von ${E11.drin[1]} gezeichneten Bildern zeigen das zweite Video, davor ${E11.vor[0]} von ${E11.vor[1]}, danach ${E11.nach[0]} von ${E11.nach[1]}` : JSON.stringify(E11));
  // Kommt gar nichts heraus, steht da eine klare Meldung und kein leerer Clip
  await r.evaluate(() => { const M = window.MediaRecorder; window.MediaRecorder = class extends M { set ondataavailable(f) { super.ondataavailable = () => f({ data: new Blob([]) }); } }; window.MediaRecorder.isTypeSupported = t => M.isTypeSupported(t); window.__meldungen.length = 0; });
  await r.evaluate(() => window.__spApp.back());
  await until(async () => (await wo()) === 'start', 5000, 'Start'); await taste('#ef-beispiel'); const s2 = await los(), m2 = await r.evaluate(() => window.__meldungen.join(' · '));
  check(s2 === 'stil' && /kann das Video nicht schreiben/.test(m2), 'D9 Kommt dabei keine lesbare Datei heraus, sagt die App das und bleibt in Schritt 2, statt einen leeren Clip zu zeigen', `Bildschirm „${s2}“, „${m2}“`);
  await ctx3.close();
}

console.log(`     Glas: ${Z.schirme} Bildschirme gemessen, kleinster Kontrast ${Z.kontrast} : 1 (${Z.wo})`);
check(!errors.length, 'Keine Fehler in der Seite', errors.slice(0, 5).join(' | '));
fs.writeFileSync(path.join(OUT, 'bedienung.json'), JSON.stringify({ taps, rechnen, bericht, geholt, rows, ohne, fachOffen, klein, schwer, errors }, null, 1));
await browser.close(); server.close();
console.log(fails.length ? `\n${fails.length} Prüfungen nicht bestanden.` : '\nAlle Prüfungen bestanden.');
process.exit(fails.length ? 1 : 0);
