// Misst die Bedienung (docs/ABNAHME.md, E1 bis E7): die Seite der App in Chrome mit Handy-Maßen (412 × 915, Touch),
// frisch wie beim ersten Öffnen, mit der App-Brücke als Attrappe (wie im Smoke-Test).
//   E1  einfacher Weg mit Vergleichsaufnahme A: Taps bis zum gesicherten Video, Auswahl im Dateidialog mitgezählt
//   E2  je Bildschirm des einfachen Modus: gelbe Knöpfe und Bedienelemente (Auswahlreihe und Liste zählen als eins)
//   E3  Fachwörter im einfachen Modus (Liste FACH unten, dieselbe wie in docs/ABNAHME.md)
//   E4  jede Werkzeug-Seite und jeder benannte Bereich der Profi-Werkzeuge mit „?“; Fachwörter darin erklärt
//   E5  jede Erklärung höchstens 2 Sätze, Wiener Sachtextformel (1. WSTF) höchstens 7
//   E6  Tippflächen: einfacher Modus mindestens 48 × 48 px, sonst mindestens 44 × 44 px
//   E7  Rückwege: Zurück verwirft, einzelne Stelle zurückholen, Original unberührt, aus den Profi-Werkzeugen zurück,
//       Zurück-Taste des Handys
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

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const DIRS = [path.join(ROOT, 'android/app/src/main/assets'), path.join(ROOT, 'android/model/src/main/assets')];
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', txt: 'text/plain', wasm: 'application/wasm', woff2: 'font/woff2', onnx: 'application/octet-stream', mp4: 'video/mp4' };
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

// E3: Fachwörter (Stämme; ganze Wörter, Groß- und Kleinschreibung egal)
const FACH = ['LUFS', 'LKFS', 'dB', 'dBFS', 'dBTP', 'Codecs?', 'H\\.264', 'H\\.265', 'HEVC', 'AAC', 'Opus', 'Bitrate', 'kbit', 'Mbit', 'fps', 'B/s', 'Bildrate', 'LUTs?', 'Keyframes?', 'Exports?', 'exportier\\p{L}*', 'render\\p{L}*', 'Timeline', 'Zeitleiste', 'Spur', 'Spuren', 'Ducking', 'Gain', 'Pegel', 'Sättigung', 'Gamma', 'Transkripts?', 'Sendelautheit', 'Encoder', 'Overlays?', 'Takes?', 'Marker', 'Inspektor'];
const FACH_RE = new RegExp(`(?<![\\p{L}\\p{N}])(${FACH.join('|')})(?![\\p{L}\\p{N}])`, 'giu');
const fachIn = t => [...new Set([...String(t).matchAll(FACH_RE)].map(m => m[1]))];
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
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(String(e && e.message || e)));
page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|csp-probe\.invalid/.test(m.text())) errors.push('console: ' + m.text()); });
// Brücke der App wie im Smoke-Test: Sichern stückweise, Ort wie MediaSaver, Teilen wie AppBridge.shareLast
await page.addInitScript(() => {
  const T = (window.__t = { saves: {}, shares: [], settings: 0 });
  window.SPAppNative = {
    info: () => JSON.stringify({ version: 'test', build: 0, model: 'claude-sonnet-5-5', webview: 'chrome' }), hasKey: () => false, keepScreenOn() {}, immersive() {},
    openSettings: () => { T.settings++; },
    saveBegin: (name, mime) => { const id = 's' + Object.keys(T.saves).length; T.saves[id] = { name, mime, bytes: 0, done: null }; return id; },
    saveChunk: (id, b64) => { T.saves[id].bytes += atob(b64).length; return true; },
    saveEnd: (id, ok) => { T.saves[id].done = ok; return ok ? (T.saves[id].mime.startsWith('video/') ? 'Filme' : 'Downloads') + '/Schnittplatz' : ''; },
    shareLast: title => { const v = Object.values(T.saves).filter(s => s.done && s.mime.startsWith('video/')).pop(); T.shares.push({ title, name: v && v.name }); return !!v; },
    claude: () => {}, claudeCancel: () => {}, askKey: () => {}
  };
});

let taps = 0;
const tap = async (sel, o = {}) => { await page.locator(sel).first().tap(o); if (!o.extra) taps++; };
const screen = () => page.evaluate(() => window.SP && window.SP.einfach ? window.SP.einfach.bildschirm() : null);
const until = async (fn, ms, what) => { const t = Date.now(); for (;;) { if (await fn()) return true; if (Date.now() - t > ms) { console.log(`     (Zeit abgelaufen: ${what})`); return false; } await page.waitForTimeout(200); } };
const shot = n => page.screenshot({ path: path.join(SHOTS, n + '.png') });

// Im Browser: Bedienelemente, gelbe Knöpfe, Fachwörter, Tippflächen eines Bereichs
const scanIn = (sel, min) => page.evaluate(([sel, min]) => {
  const root = document.querySelector(sel); if (!root) return null;
  const visible = e => { if (e.closest('[hidden]')) return false; const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const name = e => (e.getAttribute('aria-label') || e.textContent || e.getAttribute('title') || e.id || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 40);
  const Q = 'button, a[href], input, select, textarea, summary, [role=switch], [role=tab], [role=radio], [tabindex]:not([tabindex="-1"])';
  const ctrls = [...root.querySelectorAll(Q)].filter(e => visible(e) && !(e.tagName === 'INPUT' && (e.type === 'hidden' || e.type === 'file')) && e.tagName !== 'CANVAS' && !e.closest('[inert]'));
  const groups = new Set(); let n = 0;
  for (const e of ctrls) { const g = e.closest('[role=radiogroup],[role=group],[role=tablist],ul,ol'); if (g && root.contains(g)) { if (!groups.has(g)) { groups.add(g); n++; } } else n++; }
  const gelb = ctrls.filter(e => getComputedStyle(e).backgroundColor === 'rgb(242, 189, 59)').map(name);
  const klein = [];
  for (const e of ctrls) {
    let box = e; if (e.tagName === 'INPUT' && (e.type === 'checkbox' || e.type === 'radio') && e.closest('label')) box = e.closest('label');
    if (e.tagName === 'A' && e.closest('p')) continue;             // Wort im Fließtext
    if (e.closest('.tx') && /^inline/.test(getComputedStyle(e).display)) continue;   // Wörter und Pausen im Fließtext des Transkripts
    const r = box.getBoundingClientRect(); if (r.width < min - 0.5 || r.height < min - 0.5) klein.push(`${name(e)} ${Math.round(r.width)}×${Math.round(r.height)}`);
  }
  const text = [root.innerText, ...[...root.querySelectorAll('[aria-label],[title],[alt]')].map(e => [e.getAttribute('aria-label'), e.getAttribute('title'), e.getAttribute('alt')].filter(Boolean).join(' '))].join(' ');
  return { n, gelb, klein, text, alle: ctrls.length };
}, [sel, min]);
const simple = async (label) => {
  await page.waitForTimeout(250);
  const s = await scanIn('#einfach', 48); await shot('einfach-' + label);
  const f = fachIn(s.text);
  check(s.gelb.length <= 1 && s.n <= 8, `E2 ${label}: höchstens 1 gelber Knopf und 8 Bedienelemente`, `${s.gelb.length} gelb, ${s.n} Bedienelemente`);
  check(!f.length, `E3 ${label}: keine Fachwörter`, f.join(', '));
  check(!s.klein.length, `E6 ${label}: Tippflächen mindestens 48 × 48`, s.klein.slice(0, 6).join('; ') + (s.klein.length > 6 ? ` … (${s.klein.length})` : ''));
  return s;
};

await page.goto(`${base}/assets/www/index.html`);
await page.waitForFunction(() => window.SP && window.SP.ready === true, null, { timeout: 120000 });
const hash = crypto.createHash('sha256').update(fs.readFileSync(VIDEO)).digest('hex');

// ---------- E1, E2, E3, E6 auf dem einfachen Weg ----------
check(await page.evaluate(() => !document.getElementById('einfach').hidden), 'Die App startet im einfachen Modus');
await simple('start');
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
await tap('#ef-los');
await until(async () => (await screen()) === 'arbeit', 10000, 'Arbeit');
await page.waitForTimeout(1500);
await simple('arbeit');
const t0 = Date.now();
await until(async () => (await screen()) !== 'arbeit', 900000, 'fertig');
const rechnen = (Date.now() - t0) / 1000;
check((await screen()) === 'fertig', 'Automatik und Berechnen laufen bis „fertig“', `${rechnen.toFixed(0)} s`);
await simple('fertig');
const bericht = await page.evaluate(() => { const r = window.SP.auto.res; return r && { before: r.before, after: r.after, slips: r.slips, fill: r.fill, pauses: r.pauses, runs: (r.runs || []).length, mode: r.mode }; });
console.log('     Ergebnis der Automatik: ' + JSON.stringify(bericht));
await tap('#ef-sichern');
await until(() => page.evaluate(() => Object.values(window.__t.saves).some(s => s.done && s.mime === 'video/mp4' && s.bytes > 10000)), 60000, 'gesichert');
const saved = await page.evaluate(() => Object.values(window.__t.saves).filter(s => s.done && s.mime === 'video/mp4').map(s => s.name + ' ' + s.bytes + ' Bytes'));
if (!SCHNELL) check(saved.length === 1 && taps <= 4, 'E1 vom ersten Öffnen bis zum gesicherten Video', `${taps} Taps, ${saved.join(', ')}`);
else console.log('     (E1 nicht gezählt: Beispiel statt Aufnahme)');
await simple('gesichert');

// ---------- Teilen, Ändern, Herausgeschnittenes ----------
const tapsVorher = taps;
await tap('#ef-teilen', { extra: true });
await page.waitForTimeout(300);
const shares = await page.evaluate(() => window.__t.shares.slice());
check(shares.length === 1 && /\.mp4$/.test(shares[0].name || ''), 'Teilen gibt das gesicherte Video an Android', JSON.stringify(shares));
await tap('#ef-aendern', { extra: true });
await until(async () => (await screen()) === 'aendern', 5000, 'Ändern');
await simple('aendern');
// Q6: Ton am Schnitt aussuchen (docs/ABNAHME.md). Antippen wählt und spielt vor, „Zurück, nichts ändern“ verwirft auch das.
const tonLage = () => page.evaluate(() => {
  const SP = window.SP, T = window.SP_TON, z = document.querySelector('#ef-schnittton .ef-zeile-t span + span');
  return { cut: SP.P.audio.cut, sfx: SP.P.audio.sfx, gespielt: T.stand.gespielt, zuletzt: T.stand.zuletzt, zeile: z ? z.textContent : '', merk: JSON.parse(localStorage.getItem('sp-einfach') || '{}').schnittton || '',
    wahl: [...document.querySelectorAll('#einfach .ef-toene button')].map(b => ({ k: b.dataset.ton, an: b.getAttribute('aria-checked') === 'true', text: b.textContent })), lead: (document.querySelector('#einfach .ef-lead') || {}).textContent || '', stellen: T.stellen(SP) };
});
const q0 = await tonLage();
await tap('#ef-schnittton', { extra: true });
await until(async () => (await screen()) === 'schnittton', 5000, 'Ton am Schnitt');
await simple('schnittton');
const q1 = await tonLage(), qSoll = q0.sfx ? q0.cut : 'aus';
check(/\S/.test(q0.zeile) && q1.wahl.length === 7 && q1.wahl.filter(w => w.an).length === 1 && q1.wahl.find(w => w.an).k === qSoll && /Tipp einen an/.test(q1.lead) && (q1.stellen === 0 ? /keinen Übergang/.test(q1.lead) : /an (einer Stelle|\d+ Stellen)/.test(q1.lead)),
  'Q6 „Ton am Schnitt“ einen Tipp von „Was soll anders sein?“: sieben Möglichkeiten, die geltende ist markiert, der Text sagt, wie oft er zu hören ist', `${q0.zeile} · ${q1.lead}`);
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
check(/^Wumms\./.test(q4.zeile) && q4.cut === 'wumms', 'Q6 zurück in „Was soll anders sein?“ steht der gewählte Ton in der Zeile', q4.zeile);
await tap('#einfach .ef-kopf .ef-ib', { extra: true });                                  // Zurück, nichts ändern
await until(async () => (await screen()) === 'fertig', 5000, 'zurück zu fertig');
const q5 = await tonLage();
check(q5.cut === q0.cut && q5.sfx === q0.sfx && q5.merk === q0.merk, 'Q6 „Zurück, nichts ändern“ verwirft auch den Ton', `${q5.cut}, Geräusche ${q5.sfx ? 'an' : 'aus'}`);
// B17: Bildbearbeitung mit einem Regler (docs/ABNAHME.md). Ein Tipp von „Was soll anders sein?“; die Vorschau zeigt ein Bild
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
const b0 = await bLage();
await tap('#ef-bild', { extra: true });
await until(async () => (await screen()) === 'bild', 5000, 'Bildbearbeitung');
const bDa = await until(async () => (await bLage()).da, 30000, 'Vorschau der Bildbearbeitung');
await simple('bild');
const p0 = await bRegler(0), p100 = await bRegler(100), p40 = await bRegler(40, true);
let bNeben = 0, bAbst = 0; for (let i = 0; i < p0.length; i++) { bNeben = Math.max(bNeben, Math.abs(p40[i] - (p0[i] * 0.6 + p100[i] * 0.4))); bAbst += Math.abs(p100[i] - p0[i]) / p0.length; }
const b1 = await bLage();
check(/^Voll\./.test(b0.zeile) && b0.st === 1 && bDa && b1.st === 0.4 && b1.text === '40 %' && bAbst > 0.5 && bNeben <= 2,
  'B17 „Bildbearbeitung“ ein Tipp von „Was soll anders sein?“: Vorschau aus dem Video, der Regler mischt Original und volle Bearbeitung',
  `${b0.zeile} · bei 0 und 100 % im Mittel ${bAbst.toFixed(1)} Stufen auseinander, 40 % höchstens ${bNeben.toFixed(1)} neben der Mischung`);
await tap('#einfach .ef-kopf .ef-ib', { extra: true });
await until(async () => (await screen()) === 'aendern', 5000, 'zurück zu Ändern');
const b2 = await bLage();
check(/^40 %\./.test(b2.zeile) && b2.st === 0.4 && b2.S === b0.S && b2.merk === b0.merk, 'B17 zurück in „Was soll anders sein?“ steht die Stärke in der Zeile; gemerkt wird erst mit „Übernehmen“', b2.zeile);
await tap('#einfach .ef-kopf .ef-ib', { extra: true });                                  // Zurück, nichts ändern
await until(async () => (await screen()) === 'fertig', 5000, 'zurück zu fertig');
const b3 = await bLage();
check(b3.st === b0.st && b3.S === b0.S && b3.merk === b0.merk, 'B17 „Zurück, nichts ändern“ verwirft auch die Stärke', `${b3.st}, gemerkt ${b3.merk === undefined ? 'nichts' : b3.merk}`);
await tap('#ef-aendern', { extra: true });
await until(async () => (await screen()) === 'aendern', 5000, 'Ändern');
// E7: Zurück verwirft (Wahl und Projekt wie vorher)
const vorher = await page.evaluate(() => ({ p: JSON.stringify(window.SP.P), z: window.SP.einfach.zustand() }));
await page.locator('#einfach .ef-seg button', { hasText: 'Mehr' }).first().tap();
await page.locator('#einfach .ef-chips button', { hasText: 'TikTok' }).first().tap();
await tap('#einfach .ef-kopf .ef-ib', { extra: true });
await until(async () => (await screen()) === 'fertig', 5000, 'zurück zu fertig');
const nachZurueck = await page.evaluate(() => ({ p: JSON.stringify(window.SP.P), z: window.SP.einfach.zustand() }));
check(nachZurueck.p === vorher.p && nachZurueck.z.menge === vorher.z.menge && nachZurueck.z.stil === vorher.z.stil && (await screen()) === 'fertig', 'E7 Zurück verwirft die Änderungen', `${nachZurueck.z.menge}, ${nachZurueck.z.stil}`);
// E7: einzelne Stelle zurückholen und ins fertige Video übernehmen
let geholt = null;
if (bericht && bericht.runs) {
  await tap('#ef-aendern', { extra: true });
  await until(async () => (await screen()) === 'aendern', 5000, 'Ändern');
  await tap('#ef-raus', { extra: true });
  await until(async () => (await screen()) === 'raus', 5000, 'Herausgeschnitten');
  await simple('raus');
  const ziel = await page.evaluate(() => { const r = window.SP.auto.res.runs.find(x => x.kind !== 'fuell') || window.SP.auto.res.runs[0]; return { text: r.text, k: r.k, ids: r.ids }; });
  const i = await page.evaluate(t => [...document.querySelectorAll('#einfach .ef-liste li q')].findIndex(q => q.textContent.startsWith(t.slice(0, 20))), ziel.text);
  await page.locator('#einfach .ef-liste li').nth(Math.max(0, i)).locator('button').tap();
  await tap('#einfach .ef-btn.primary', { extra: true });            // Fertig
  await until(async () => (await screen()) === 'aendern', 5000, 'zurück zu Ändern');
  // N1 bis N5: Untertitel prüfen, im selben Durchgang (ein neues Berechnen für beides)
  const wLage = () => page.evaluate(() => {
    const SP = window.SP, T = window.SP_SCHREIBWEISEN;
    return { Z: [...document.querySelectorAll('#einfach .ef-uzl .ef-uz')].map(b => ({ id: b.id, text: b.querySelector('.ef-uz-t').textContent, aus: b.disabled })),
      karten: SP.cards().map(c => ({ text: c.words.map(w => w.w.t).join(' '), ids: c.words.map(w => w.w.i), asset: c.words[0].seg.asset })),
      worte: JSON.parse(JSON.stringify(SP.P.words)), frage: (document.querySelector('#einfach .ef-merkfrage p') || {}).textContent || '', gemerkt: T.liste(), titel: (SP.P.title && SP.P.title.text) || '', offen: !!document.getElementById('ef-zi') };
  });
  const wKern = t => /^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/u.exec(t).slice(1), wFlach = W => Object.values(W).flat();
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
  const W4 = await wLage(), rest0 = W3.worte[alt2.asset].filter(w => !set2.has(w.i)), ids0 = new Set(W3.worte[alt2.asset].map(w => w.i)), neu2 = W4.worte[alt2.asset].filter(w => !ids0.has(w.i)), rest1 = W4.worte[alt2.asset].filter(w => ids0.has(w.i));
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
  await tap('#ef-bild', { extra: true });
  await until(async () => (await screen()) === 'bild', 5000, 'Bildbearbeitung');
  await bRegler(40, true);
  await tap('#einfach .ef-kopf .ef-ib', { extra: true });
  await until(async () => (await screen()) === 'aendern', 5000, 'zurück zu Ändern');
  // Q6: Ton am Schnitt im selben Durchgang wählen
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
await page.locator('#einfach .ef-zeile button', { hasText: 'Ändern' }).first().tap();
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

check(!errors.length, 'Keine Fehler in der Seite', errors.slice(0, 5).join(' | '));
fs.writeFileSync(path.join(OUT, 'bedienung.json'), JSON.stringify({ taps, rechnen, bericht, geholt, rows, ohne, fachOffen, klein, schwer, errors }, null, 1));
await browser.close(); server.close();
console.log(fails.length ? `\n${fails.length} Prüfungen nicht bestanden.` : '\nAlle Prüfungen bestanden.');
process.exit(fails.length ? 1 : 0);
