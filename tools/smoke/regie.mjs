// Misst „Regie per Ansage“ in der App (docs/ABNAHME.md, R3 bis R6, R9, R10): die Seite der App in Chrome mit Handy-Maßen,
// einfacher Modus, App-Brücke als Attrappe (wie tools/smoke/bedienung.mjs).
//   R3  Spurlos: kein Wort einer Ansage bleibt im Video oder in den Untertiteln; der Fallen-Satz „Das entsteht im Schnitt.“ bleibt
//   R4  Wirkung am Bild, an der richtigen Stelle: je Ansage mit und ohne ihre Wirkung gezeichnet (Kontrast, Wärme, Zoom-Faktor,
//       Schwarzweiß, Text), 0,2 s vor der Stelle keine Wirkung, 0,2 s danach die volle; Schwarzweiß auch im fertigen Video
//   R5  Ehrlich: jede gefundene Ansage steht in der Liste, mit Status; Unverstandenes wörtlich, „Kann ich noch nicht“ mit Grund
//   R6  Einzeln abschaltbar: „Ausschalten“ nimmt nur diese Wirkung weg, die Ansage bleibt geschnitten; „War keine Ansage“ holt
//       die Wörter zurück; wieder an → derselbe Stand wie vorher
//   R9  Keine Rückschritte: die übrigen Messungen laufen getrennt (smoke, messlauf, bedienung, wortzeiten)
//   R10 Lernbar: Regie-Karte einen Tipp vom Start; neue Bildschirme nach E2, E3, E5, E6
//   dazu zwei Aufnahmen: Wirkung über die Grenze der Aufnahme, Ansage am Ende einer Aufnahme, Einstieg, zweiter Lauf
// Aufnahme: Vergleichsaufnahmen A und B hintereinander (tools/quality/referenz, gesprochen von espeak-ng), Bild ein buntes
// Testbild. Die Mitschrift ist die echte (Wortzeiten aus der Synthese), in der neun Sätze durch Ansagen ersetzt sind. Der Ton
// sagt dort weiter den alten Satz: Gemessen wird, was die App mit der Mitschrift macht. Ob Whisper die Ansagen hört, misst H7
// (echte Aufnahme am Handy).
// Aufruf: node tools/smoke/regie.mjs   (vorher: python3 tools/prepare_assets.py --no-model reicht)
// Ergebnis: tools/smoke/out/regie.json, Bildschirmfotos in tools/smoke/out/regie/
import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { inRuhe } from './tippen.mjs';
import { fachIn } from './bedien-mass.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const DIRS = [path.join(ROOT, 'android/app/src/main/assets'), path.join(ROOT, 'android/model/src/main/assets')];
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', txt: 'text/plain', wasm: 'application/wasm', woff2: 'font/woff2', onnx: 'application/octet-stream', mp4: 'video/mp4', svg: 'image/svg+xml' };
const CHROME = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'].find(p => fs.existsSync(p));
const OUT = path.join(ROOT, 'tools/smoke/out'), SHOTS = path.join(OUT, 'regie'), REF = path.join(ROOT, 'tools/quality/referenz');
fs.mkdirSync(SHOTS, { recursive: true });

/* ---------- Aufnahme und Mitschrift ---------- */
const dauer = f => +execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=duration', '-of', 'csv=p=0', f]).toString().trim();
const A = path.join(REF, 'sprache.mp4'), B = path.join(REF, 'sprache-b.mp4'), dA = dauer(A), dB = dauer(B);
const VIDEO = path.join(OUT, 'regie.mp4');
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', A, '-i', B, '-f', 'lavfi', '-i', `testsrc2=size=720x1280:rate=30:duration=${(dA + dB).toFixed(3)}`,
  '-filter_complex', '[0:a][1:a]concat=n=2:v=0:a=1[a]', '-map', '2:v', '-map', '[a]', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p',
  '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', VIDEO]);
// Wörter mit Satzzeichen (wie Whisper schreibt), Zeiten aus der Synthese; B hinter A
const woerter = (f, off) => { const d = JSON.parse(fs.readFileSync(f, 'utf8')), raw = d.text.split(/\s+/); return d.woerter.map((w, i) => ({ t: raw[i], s: +(w.s + off).toFixed(3), e: +(w.e + off).toFixed(3) })); };
const ALLE = [...woerter(path.join(REF, 'sprache-woerter.json'), 0), ...woerter(path.join(REF, 'sprache-b-woerter.json'), dA)];
// Sätze: Satzzeichen am Wortende
const saetze = []; { let cur = []; for (const w of ALLE) { cur.push(w); if (/[.!?]$/.test(w.t)) { saetze.push(cur); cur = []; } } if (cur.length) saetze.push(cur); }
// Neun Ansagen statt Sätzen (Nummer des Satzes, 0 = erster Satz von A). Die neuen Wörter teilen sich die Zeit des Satzes.
const ANSAGEN = [
  { satz: 0, sag: 'Regie: überall etwas wärmer.', soll: 'ok', wirkung: 'warm' },
  { satz: 2, sag: 'Jetzt für die Kamera: näher ran.', soll: 'ok', wirkung: 'zoom' },
  { satz: 4, sag: 'Regie: Zeitlupe.', soll: 'nochnicht' },
  { satz: 5, sag: 'Regie: das eben raus.', soll: 'ok', wirkung: 'raus' },
  { satz: 7, sag: 'Regie: ab hier etwas mehr Kontrast.', soll: 'ok', wirkung: 'kontrast' },
  { satz: 9, sag: 'Jetzt für den Schnitt: hier eine Blende.', soll: 'ok', wirkung: 'blende' },
  { satz: 11, sag: 'Regie: mach das irgendwie lila.', soll: 'unklar' },
  { satz: 13, sag: 'Regie: Text: Drei Tipps für dich.', soll: 'ok', wirkung: 'text' },
  { satz: 14, sag: 'Regie: ab hier Schwarzweiß.', soll: 'ok', wirkung: 'sw' }
];
const FALLE = 'Das entsteht im Schnitt.';
const WORDS = [];
saetze.forEach((S, i) => {
  const a = ANSAGEN.find(x => x.satz === i);
  if (!a) { WORDS.push(...S); return; }
  const neu = a.sag.split(' '), t0 = S[0].s, t1 = S[S.length - 1].e, len = neu.reduce((x, w) => x + w.length + 2, 0); let t = t0;
  a.alt = S.map(w => w.t).join(' ');
  for (const w of neu) { const d = (t1 - t0) * (w.length + 2) / len; WORDS.push({ t: w, s: +t.toFixed(3), e: +(t + d * 0.9).toFixed(3) }); t += d; }
});
if (!saetze.some(S => S.map(w => w.t).join(' ') === FALLE)) { console.error('Fallen-Satz nicht in der Aufnahme.'); process.exit(1); }
const ZIEL_RAUS = saetze[3].map(w => w.t).join(' ');           // „Danach kommen die Untertitel …“: fliegt mit „das eben raus“

/* ---------- Seite ---------- */
const CSP = (fs.readFileSync(path.join(ROOT, 'android/app/src/main/java/de/schnittplatz/app/AssetServer.java'), 'utf8').match(/String CSP = "([^"]+)"/) || [])[1];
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

// E3 und E5 wie in tools/smoke/bedienung.mjs (dieselbe Liste aus tools/smoke/bedien-mass.mjs, dieselbe Formel)
const silben = w => { const s = w.toLowerCase().replace(/qu/g, 'kw').replace(/[^a-zäöüßéèêàâ]/g, ''); if (!s) return 0; const m = s.match(/(äu|au|eu|ei|ai|ie|ey|ay|[aeiouyäöüéèêàâ])/g); return Math.max(1, m ? m.length : 0); };
const wstf = text => {
  const satz = Math.max(1, (String(text).match(/[.!?](?=\s|$)/g) || []).length);
  const W = String(text).split(/\s+/).map(w => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')).filter(w => /\p{L}/u.test(w));
  if (!W.length) return 0;
  const n = W.length, sy = W.map(silben), MS = 100 * sy.filter(x => x >= 3).length / n, SL = n / satz, IW = 100 * W.filter(w => w.length > 6).length / n, ES = 100 * sy.filter(x => x === 1).length / n;
  return +(0.1935 * MS + 0.1672 * SL + 0.1297 * IW - 0.0327 * ES - 0.875).toFixed(2);
};

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
console.log(`Chrome ${browser.version()}`);
const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.6, isMobile: true, hasTouch: true });
const page = inRuhe(await ctx.newPage());
const errors = [];
page.on('pageerror', e => errors.push(String(e && e.message || e)));
page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|csp-probe\.invalid/.test(m.text())) errors.push('console: ' + m.text()); });
await page.addInitScript(() => {
  const T = (window.__t = { saves: {}, shares: [] });
  window.SPAppNative = {
    info: () => JSON.stringify({ version: 'test', build: 0, model: 'claude-sonnet-5-5', webview: 'chrome' }), hasKey: () => false, keepScreenOn() {}, immersive() {}, openSettings() {},
    saveBegin: (name, mime) => { const id = 's' + Object.keys(T.saves).length; T.saves[id] = { name, mime, bytes: 0, done: null }; return id; },
    saveChunk: (id, b64) => { T.saves[id].bytes += atob(b64).length; return true; },
    saveEnd: (id, ok) => { T.saves[id].done = ok; return ok ? 'Filme/Schnittplatz' : ''; },
    shareLast: () => true, claude: () => {}, claudeCancel: () => {}, askKey: () => {}
  };
});
const screen = () => page.evaluate(() => window.SP && window.SP.einfach ? window.SP.einfach.bildschirm() : null);
const until = async (fn, ms, what) => { const t = Date.now(); for (;;) { if (await fn()) return true; if (Date.now() - t > ms) { console.log(`     (Zeit abgelaufen: ${what})`); return false; } await page.waitForTimeout(200); } };
const shot = n => page.screenshot({ path: path.join(SHOTS, n + '.png') });
const scan = () => page.evaluate(() => {
  const root = document.querySelector('#einfach');
  const visible = e => { if (e.closest('[hidden]')) return false; const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const ctrls = [...root.querySelectorAll('button, a[href], input, select, textarea, summary, [role=switch], [role=tab], [role=radio], [tabindex]:not([tabindex="-1"])')].filter(e => visible(e) && !e.closest('[inert]'));
  const groups = new Set(); let n = 0;
  for (const e of ctrls) { const g = e.closest('[role=radiogroup],[role=group],[role=tablist],ul,ol'); if (g && root.contains(g)) { if (!groups.has(g)) { groups.add(g); n++; } } else n++; }
  const gelb = ctrls.filter(e => getComputedStyle(e).backgroundColor === 'rgb(242, 189, 59)').length;
  const klein = ctrls.map(e => e.getBoundingClientRect()).filter(r => r.width < 47.5 || r.height < 47.5).length;
  const texte = [...root.querySelectorAll('.ef-lead, .ef-hinweis')].map(e => e.innerText.trim()).filter(Boolean);
  return { n, gelb, klein, text: root.innerText, texte };
});
const bildschirm = async label => {
  await page.waitForTimeout(250); await shot(label);
  const s = await scan(), f = fachIn(s.text), w = s.texte.map(wstf);
  check(s.gelb <= 1 && s.n <= 8 && !f.length && !s.klein, `R10 ${label}: höchstens 1 gelber Knopf, 8 Bedienelemente, keine Fachwörter, Tippflächen 48 × 48 (E2, E3, E6)`, `${s.gelb} gelb, ${s.n} Bedienelemente${f.length ? ', Fachwörter: ' + f.join(', ') : ''}${s.klein ? ', ' + s.klein + ' zu klein' : ''}`);
  if (w.length) check(Math.max(...w) <= 7, `R10 ${label}: Texte verständlich (Wiener Sachtextformel höchstens 7, E5)`, w.join(' / '));
  return s;
};

await page.goto(`${base}/assets/www/index.html`);
await page.waitForFunction(() => window.SP && window.SP.ready === true, null, { timeout: 120000 });

/* ---------- R10: Regie-Karte einen Tipp vom Start ---------- */
await bildschirm('start');
await page.locator('#ef-karte').tap();
await until(async () => (await screen()) === 'karte', 5000, 'Regie-Karte');
const karte = await bildschirm('karte');
check(/Regie: das eben raus/.test(karte.text) && /Regie: Bild zwei/.test(karte.text), 'R10 Regie-Karte: ein Tipp vom Start, mit Beispielen', karte.text.split('\n').slice(0, 3).join(' · '));
await page.locator('#ef-karte-ok').tap();
await until(async () => (await screen()) === 'start', 5000, 'zurück zum Start');

/* ---------- Durchlauf: Video wählen, Mitschrift mit Ansagen, Los ---------- */
const chooser = page.waitForEvent('filechooser');
await page.locator('#ef-waehlen').tap();
await (await chooser).setFiles(VIDEO);
await until(async () => (await screen()) === 'stil', 10000, 'Stil');
// „Los geht’s“ ist seit L3 sofort tippbar: geladen ist das Video, wenn es im Projekt liegt und nichts mehr gelesen wird
await until(() => page.evaluate(() => window.SP.P.takes.length > 0 && !window.SP.importing()), 120000, 'Video geladen');
await page.evaluate(W => { const SP = window.SP, id = SP.P.takes[0].asset; SP.setWords(id, W, 'json'); }, WORDS);
await page.locator('#ef-los').tap();
const t0 = Date.now();
await until(async () => (await screen()) === 'fertig', 900000, 'fertig');
check((await screen()) === 'fertig', 'Automatik mit Ansagen und Berechnen laufen bis „fertig“', `${((Date.now() - t0) / 1000).toFixed(0)} s`);
const fertig = await bildschirm('fertig');
// Die Zeile unter dem Video widerspricht sich nicht: Haben Ansagen etwas herausgeschnitten, steht dort nicht „Es musste nichts raus“
{ const summe = await page.evaluate(() => { const e = document.querySelector('#einfach .ef-summe'); return e ? e.textContent.trim() : ''; });
  check(/Ansagen? umgesetzt/.test(summe) && !/musste nichts raus/.test(summe), 'R5 die Zeile unter dem fertigen Video nennt die Ansagen und behauptet nicht „Es musste nichts raus“', summe); }
// Seit 3.0 fragt die Regie unter „Fertig“ zuerst nach (docs/ABNAHME.md, RF1): Hat sie etwas nicht sicher verstanden, steht dort
// „Die Regie hat … Fragen“; „Deine Ansagen“ steht an derselben Stelle, sobald alles beantwortet ist
{ const zeile = await page.evaluate(() => { const e = document.getElementById('ef-fragen') || document.getElementById('ef-ansagen'); return e ? { id: e.id, text: e.innerText.replace(/\s+/g, ' ').trim() } : null; });
  check(!!zeile && (zeile.id === 'ef-fragen' ? /^Die Regie hat \S+ Fragen?/.test(zeile.text) : /^Deine/.test(zeile.text)), 'R10/RF1 „Fertig“ zeigt die Zeile der Regie: ihre Rückfragen, sonst „Deine Ansagen“', zeile ? zeile.text : 'fehlt'); }

// Zustand nach dem ersten Lauf: Liste, Zonen, behaltene Wörter
const stand = () => page.evaluate(([saetzeAlt, falle, raus]) => {
  const SP = window.SP, P = SP.P, R = window.SP_REGIE, k = P.takes.find(t => !(P.regie.einstieg || []).includes(t.id)), W = P.words[k.asset];
  const L = R.liste(P), sicht = new Set(SP.tlWords().filter(x => !x.hide).map(x => x.w.i));
  const behalten = W.map(w => SP.isKept(k, w));
  const satz = text => { const t = text.split(' '); for (let i = 0; i + t.length <= W.length; i++) if (t.every((x, q) => W[i + q].t === x)) return W.slice(i, i + t.length); return []; };
  return {
    liste: L.map(e => ({ key: e.key, said: e.said, status: e.status, t: e.t, was: e.was, offen: e.offen })),
    zonen: P.regie.zonen, cuts: P.regie.cuts, texte: P.texts.filter(t => (P.regie.texte || []).includes(t.id)).map(t => ({ s: t.s, text: t.text, dur: t.dur })),
    behalten, sicht: W.map(w => sicht.has(w.i)), ids: W.map(w => w.i),
    falle: satz(falle).map(w => SP.isKept(k, w)), raus: satz(raus).map(w => SP.isKept(k, w)), dur: SP.tl.dur,
    runs: (SP.auto.res && SP.auto.res.runs || []).map(r => r.kind), res: SP.auto.res && { slips: SP.auto.res.slips, ansagen: SP.auto.res.ansagen, ansagenOk: SP.auto.res.ansagenOk, style: SP.auto.res.style },
    qc: SP.qc().filter(b => b.level === 'fehler' || b.level === 'warn').map(b => [b.title, b.text].filter(Boolean).join(': '))
  };
}, [ANSAGEN.map(a => a.alt), FALLE, ZIEL_RAUS]);
const s1 = await stand();
console.log('     Ergebnis: ' + JSON.stringify(s1.res));
console.log('     Endkontrolle: ' + (s1.qc.length ? s1.qc.join(' | ') : 'nichts offen'));

// Projekt-Datei: nach Speichern und Laden (SP.cleanProject) ist alles wieder da
// Verglichen wird der Inhalt, nicht die Reihenfolge der Felder
const gespeichert = await page.evaluate(() => {
  const SP = window.SP, a = SP.P.regie, b = SP.cleanProject(JSON.parse(JSON.stringify(SP.P))).regie;
  const canon = o => JSON.stringify(o === undefined ? null : o, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v));
  const felder = ['zonen', 'cuts', 'liste', 'texte', 'titel', 'abspann', 'caps', 'aus', 'keine', 'ja', 'einstieg'];
  const anders = b ? felder.filter(f => canon(a[f]) !== canon(b[f])) : ['alles'];
  return { anders, beispiel: anders.length && b ? [canon(a[anders[0]]).slice(0, 160), canon(b[anders[0]]).slice(0, 160)] : null, n: a.zonen.length, l: a.liste.length };
});
check(!gespeichert.anders.length, 'Ansagen bleiben nach Speichern und Laden erhalten (Projekt-Datei)', `${gespeichert.n} Zonen, ${gespeichert.l} Ansagen${gespeichert.anders.length ? '; anders: ' + gespeichert.anders.join(', ') + ' ' + JSON.stringify(gespeichert.beispiel) : ''}`);

/* ---------- R5: jede Ansage in der Liste, mit Status ---------- */
const byText = s => ANSAGEN.map(a => s.liste.find(e => e.said === a.sag) || null);
const L1 = byText(s1);
check(s1.liste.length === ANSAGEN.length && L1.every(Boolean), 'R5 jede Ansage steht in der Liste', `${s1.liste.length} von ${ANSAGEN.length}`);
check(L1.every((e, i) => e && e.status === ANSAGEN[i].soll), 'R5 Status je Ansage stimmt', L1.map((e, i) => `${ANSAGEN[i].sag.slice(0, 22)} → ${e ? e.status : '–'}`).join('; '));
check(L1.every((e, i) => !e || (e.status === 'ok' || e.status === 'nochnicht' ? e.was.length > 0 : e.status === 'unklar' ? e.offen.length > 0 && e.said === ANSAGEN[i].sag : true)), 'R5 umgesetzt mit Beschreibung, unverstanden wörtlich, „Kann ich noch nicht“ mit Grund',
  L1.map(e => e ? (e.was.concat(e.offen.map(o => 'offen: ' + o))).join(', ') : '–').join(' | '));

/* ---------- R3: spurlos ---------- */
const ansageIds = new Set(), alleAnsageWoerter = [];
for (const e of s1.liste) { const [asset, wi] = e.key.split('|'); void asset; const i = s1.ids.indexOf(wi); const n = e.said.split(' ').length; for (let q = i; q < i + n; q++) { ansageIds.add(s1.ids[q]); alleAnsageWoerter.push(q); } }
check(alleAnsageWoerter.every(q => !s1.behalten[q]), 'R3 kein Wort einer Ansage bleibt im Video', `${alleAnsageWoerter.filter(q => s1.behalten[q]).length} von ${alleAnsageWoerter.length} Wörtern drin`);
check(alleAnsageWoerter.every(q => !s1.sicht[q]), 'R3 kein Wort einer Ansage in den Untertiteln', `${alleAnsageWoerter.filter(q => s1.sicht[q]).length} sichtbar`);
check(s1.falle.length === 4 && s1.falle.every(Boolean), 'R3 der Fallen-Satz „Das entsteht im Schnitt.“ bleibt drin', s1.falle.join(','));
check(s1.raus.length > 0 && s1.raus.every(x => !x), 'R4 „das eben raus“: der Satz davor ist herausgeschnitten', `„${ZIEL_RAUS.slice(0, 40)} …“`);
check(!s1.runs.includes('ansage') || s1.res.slips === s1.runs.filter(k => !['fuell', 'ansage', 'auftrag'].includes(k)).length, 'R3 Ansagen zählen nicht als Versprecher', JSON.stringify(s1.res));

/* ---------- R4: Wirkung, mit und ohne gezeichnet, an der richtigen Stelle ---------- */
const mess = await page.evaluate(L => {
  const SP = window.SP, R = window.SP_REGIE, W = 360, H = 640;
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { alpha: false, willReadFrequently: true });
  // Quelle: Farbflächen, Verlauf, feines Schachbrett (für den Zoom-Faktor: Kanten je Zeile)
  const src = document.createElement('canvas'); src.width = 1080; src.height = 1920; const sx = src.getContext('2d');
  const g = sx.createLinearGradient(0, 0, 1080, 0); g.addColorStop(0, '#1d3557'); g.addColorStop(0.5, '#e9c46a'); g.addColorStop(1, '#e76f51'); sx.fillStyle = g; sx.fillRect(0, 0, 1080, 1920);
  const cols = ['#2a9d8f', '#e63946', '#f4a261', '#457b9d', '#8ab17d', '#ffb4a2']; cols.forEach((col, i) => { sx.fillStyle = col; sx.fillRect(60 + i * 160, 300, 140, 500); });
  for (let j = 0; j < 42; j++) for (let i = 0; i < 90; i++) { sx.fillStyle = (i + j) % 2 ? '#111' : '#eee'; sx.fillRect(i * 12, 1000 + j * 12, 12, 12); }
  const img = () => ({ img: src, w: 1080, h: 1920, rot: 0 });
  const stats = () => {
    const d = x.getImageData(0, 0, W, H).data; let n = 0, sl = 0, sl2 = 0, rb = 0, ch = 0, clip = 0;
    for (let i = 0; i < d.length; i += 16) { const r = d[i], gg = d[i + 1], b = d[i + 2], l = 0.2126 * r + 0.7152 * gg + 0.0722 * b; n++; sl += l; sl2 += l * l; rb += r - b; ch += Math.abs(r - gg) + Math.abs(gg - b); if (l >= 250 || l <= 5) clip++; }
    const m = sl / n; return { hell: +m.toFixed(1), kontrast: +Math.sqrt(sl2 / n - m * m).toFixed(2), warm: +(rb / n).toFixed(2), farbe: +(ch / n).toFixed(2), clip: +(clip / n * 100).toFixed(2) };
  };
  // Kanten im Schachbrett-Streifen: Zahl der Hell-Dunkel-Wechsel einer Zeile (weniger Wechsel = näher dran)
  const kanten = () => { let best = 0; for (const yy of [0.58, 0.62, 0.66]) { const d = x.getImageData(0, Math.round(H * yy), W, 1).data; let k = 0, last = null; for (let i = 0; i < W; i++) { const l = 0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2], v = l > 128; if (last !== null && v !== last) k++; last = v; } best = Math.max(best, k); } return best; };
  const region = (y0, y1) => x.getImageData(0, Math.round(H * y0), W, Math.round(H * (y1 - y0))).data;
  // Bild ohne Untertitel, Texte und Leiste (bare): gemessen wird nur, was die Zonen am Bild tun. Für den Text mit allem.
  const zeichne = (t, bare = true) => { SP.render(x, W, H, t, img, { purpose: 'vorschau', bare }); };
  const ohne = (e, fn) => {
    const q = SP.P.regie, texts = SP.P.texts, txt = (e.was || []).length && /^Text „/.test(e.was[0]) ? e.said.replace(/^.*?Text:\s*/, '') : null;
    SP.P.regie = { ...q, zonen: q.zonen.filter(z => z.key !== e.key), cuts: q.cuts.filter(z => z.key !== e.key) };
    if (txt) SP.P.texts = texts.filter(t => !((q.texte || []).includes(t.id) && t.text === txt));
    R.zurueck(); try { return fn(); } finally { SP.P.regie = q; SP.P.texts = texts; R.zurueck(); }
  };
  const out = {};
  for (const e of L) {
    if (!e || e.status !== 'ok') continue;
    const at = { vor: Math.max(0.01, e.t - 0.2), nach: e.t + 0.2, spaeter: e.t + 0.6 };
    const r = {};
    for (const [k, t] of Object.entries(at)) {
      zeichne(t); const mit = { ...stats(), kanten: kanten() };
      zeichne(t, false); const rMit = region(0.12, 0.36);
      const ohneW = ohne(e, () => { zeichne(t); const o = { ...stats(), kanten: kanten() }; zeichne(t, false); o.reg = region(0.12, 0.36); return o; });
      let diff = 0; for (let i = 0; i < rMit.length; i += 4) diff += Math.abs(rMit[i] - ohneW.reg[i]) + Math.abs(rMit[i + 1] - ohneW.reg[i + 1]) + Math.abs(rMit[i + 2] - ohneW.reg[i + 2]);
      delete ohneW.reg; r[k] = { t: +t.toFixed(2), mit, ohne: ohneW, textDiff: +(diff / (rMit.length / 4) / 3).toFixed(2) };
    }
    // Übergang an genau diesem Schnitt
    const seg = SP.tl.segs.find(s => Math.abs(s.t0 - e.t) < 0.06);
    r.uebergang = seg ? SP.transOf(seg) : null;
    out[e.said] = r;
  }
  return out;
}, L1);
fs.writeFileSync(path.join(OUT, 'regie-bild.json'), JSON.stringify(mess, null, 1));
const M = a => mess[a.sag];
for (const a of ANSAGEN.filter(a => a.wirkung && a.wirkung !== 'raus')) {
  const m = M(a); if (!m) { check(false, `R4 ${a.sag}`, 'nicht gemessen'); continue; }
  const v = m.vor, n = m.nach;
  const gleich = (p, q) => ['hell', 'kontrast', 'warm', 'farbe'].every(k => Math.abs(p[k] - q[k]) < 0.6) && p.kanten === q.kanten;
  if (a.wirkung === 'warm') check(n.mit.warm - n.ohne.warm >= 3 && v.mit.warm - v.ohne.warm >= 3, 'R4 „überall etwas wärmer“: wärmer, auch vor der Stelle (ganzes Video)', `Rot minus Blau +${(n.mit.warm - n.ohne.warm).toFixed(1)} (vorher +${(v.mit.warm - v.ohne.warm).toFixed(1)})`);
  if (a.wirkung === 'zoom') { const f = n.ohne.kanten / Math.max(1, n.mit.kanten); check(Math.abs(f - 1.3) <= 0.06 && gleich(v.mit, v.ohne), 'R4 „näher ran“: Zoom-Faktor 1,3 ab der Stelle, davor keiner', `Faktor ${f.toFixed(3)} (${n.ohne.kanten}/${n.mit.kanten} Kanten), 0,2 s vorher ${v.mit.kanten}/${v.ohne.kanten}`); }
  if (a.wirkung === 'kontrast') { const k = n.mit.kontrast / n.ohne.kontrast - 1; check(k >= 0.035 && n.mit.clip - n.ohne.clip <= 1 && gleich(v.mit, v.ohne), 'R4 „ab hier etwas mehr Kontrast“: mindestens 3,5 % mehr Kontrast ab der Stelle, ohne ausgefressene Lichter', `Kontrast +${(k * 100).toFixed(1)} %, abgeschnitten ${n.ohne.clip} → ${n.mit.clip} %, davor gleich: ${gleich(v.mit, v.ohne)}`); }
  if (a.wirkung === 'sw') check(n.mit.farbe <= 3 && n.ohne.farbe >= 20 && gleich(v.mit, v.ohne), 'R4 „ab hier Schwarzweiß“: ohne Farbe ab der Stelle, davor in Farbe', `Farbe ${n.ohne.farbe} → ${n.mit.farbe}, davor gleich: ${gleich(v.mit, v.ohne)}`);
  if (a.wirkung === 'text') check(n.textDiff >= 6 && m.spaeter.textDiff >= 6 && v.textDiff < 1, 'R4 „Text: Drei Tipps für dich.“: Text im Bild ab der Stelle', `Unterschied im Textbereich ${v.textDiff} vorher, ${n.textDiff} / ${m.spaeter.textDiff} danach`);
  if (a.wirkung === 'blende') check(m.uebergang === 'ueber', 'R4 „hier eine Blende“: Überblendung an genau diesem Schnitt', `Übergang: ${m.uebergang}`);
}
check(s1.texte.length === 1 && s1.texte[0].text === 'Drei Tipps für dich.', 'R4 Text steht wörtlich im Video', JSON.stringify(s1.texte));

/* ---------- R4 im fertigen Video: Schwarzweiß am Ende, Farbe am Anfang ---------- */
const exp = await page.evaluate(async () => { const b = window.SP.exportState.res && window.SP.exportState.res.blob; if (!b) return null; const u8 = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return { b64: btoa(s), dur: window.SP.tl.dur }; });
if (exp) {
  const f = path.join(OUT, 'regie-fertig.mp4'); fs.writeFileSync(f, Buffer.from(exp.b64, 'base64'));
  // Ein Streifen in der Mitte des Bilds: dort liegen weder Untertitel noch Text noch die Leiste
  const farbe = t => { const d = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(t), '-i', f, '-frames:v', '1', '-vf', 'crop=iw:ih*0.15:0:ih*0.36,scale=120:24', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']); let c = 0; for (let i = 0; i < d.length; i += 3) c += Math.abs(d[i] - d[i + 1]) + Math.abs(d[i + 1] - d[i + 2]); return c / (d.length / 3); };
  const sw = L1[ANSAGEN.findIndex(a => a.wirkung === 'sw')], anf = farbe(1), ende = farbe(exp.dur - 0.7), kurzVor = farbe(Math.max(0, sw.t - 0.5));
  check(ende <= 4 && anf >= 15 && kurzVor >= 15, 'R4 im fertigen Video: Schwarzweiß ab der Stelle, davor in Farbe', `Farbe am Anfang ${anf.toFixed(1)}, 0,5 s vor der Stelle ${kurzVor.toFixed(1)}, am Ende ${ende.toFixed(1)}`);
} else check(false, 'R4 im fertigen Video', 'kein Video');

/* ---------- R6: einzeln abschaltbar, über den einfachen Modus ---------- */
const kontrast = L1[ANSAGEN.findIndex(a => a.wirkung === 'kontrast')], lila = L1[ANSAGEN.findIndex(a => a.soll === 'unklar')];
// Zurück verwirft: ein Schalter umgelegt, dann der Pfeil oben links → wieder „Fertig“, nichts geändert
const standVorher = await page.evaluate(() => window.SP_REGIE.stand(window.SP.P));
// Erst die Rückfragen (RF1 bis RF6): Jede bekommt hier die Antwort, die am Video nichts ändert. Danach steht „Deine Ansagen“ da,
// neu gerechnet wird dafür nicht, und an den Schaltern hat sich nichts geändert
if (await page.evaluate(() => !!document.getElementById('ef-fragen'))) {
  const offen = await page.evaluate(() => window.SP.einfach.fragen().length), vorP = await page.evaluate(() => JSON.stringify(window.SP.P));
  await page.locator('#ef-fragen').tap(); await until(async () => (await screen()) === 'fragen', 5000, 'Rückfragen');
  for (let i = 0; i < 30 && (await screen()) === 'fragen'; i++) { const h = await page.evaluate(() => document.querySelector('#einfach .ef-h1').textContent); await page.locator(h === 'War das eine Ansage?' ? '#ef-frage-nein' : '#ef-frage-ja').tap(); await page.waitForTimeout(700); }
  await until(async () => (await screen()) === 'fertig', 10000, 'zurück zu Fertig');
  const danach = await page.evaluate(v => ({ gleich: JSON.stringify(window.SP.P) === v, offen: window.SP.einfach.fragen().length, zeile: !!document.getElementById('ef-ansagen'), stand: window.SP_REGIE.stand(window.SP.P) }), vorP);
  check(offen > 0 && danach.gleich && danach.offen === 0 && danach.zeile && danach.stand === standVorher && (await screen()) === 'fertig', 'RF5/RF6 Rückfragen beantwortet, ohne etwas zu ändern: nichts wird neu gerechnet, das Projekt bleibt, wie es ist, und „Deine Ansagen“ steht wieder da', `${offen} Fragen; danach ${danach.offen} offen`);
}
await page.locator('#ef-ansagen').tap();
await until(async () => (await screen()) === 'ansagen', 5000, 'Deine Ansagen');
await page.locator('#einfach .ef-ansagen li button', { hasText: 'Ausschalten' }).first().tap();
const umgelegt = await page.evaluate(() => window.SP_REGIE.stand(window.SP.P));
await page.locator('#einfach .ef-kopf .ef-ib').first().tap(); await page.waitForTimeout(400);
// Seit 3.0 fragt die App erst, wenn etwas geändert ist (AE13): „Änderungen verwerfen?“
const fragtErst = await page.evaluate(() => { const d = document.querySelector('.ask .ask-box'); return d ? d.getAttribute('aria-label') : ''; });
if (fragtErst) await page.locator('.ask .btn.primary').tap();
await until(async () => (await screen()) === 'fertig', 5000, 'zurück zu Fertig');
const standNachher = await page.evaluate(() => window.SP_REGIE.stand(window.SP.P));
check(umgelegt !== standVorher && standNachher === standVorher && (await screen()) === 'fertig' && /verwerfen/i.test(fragtErst), 'R6/AE13 Zurück aus „Deine Ansagen“ fragt erst („Änderungen verwerfen?“), verwirft dann die Schalter und führt zu „Fertig“', fragtErst ? `„${fragtErst}“` : 'keine Rückfrage');

await page.locator('#ef-ansagen').tap();
await until(async () => (await screen()) === 'ansagen', 5000, 'Deine Ansagen');
const liste = await bildschirm('ansagen');
check(liste.text.includes('Ausschalten') && liste.text.includes('War keine Ansage'), 'R6 je Ansage ein Schalter', '');
const knopf = async (said, label) => { const i = await page.evaluate(s => [...document.querySelectorAll('#einfach .ef-ansagen li q')].findIndex(q => q.textContent === s), said); await page.locator('#einfach .ef-ansagen li').nth(i).locator('button', { hasText: label }).tap(); };
await knopf(kontrast.said, 'Ausschalten');
await knopf(lila.said, 'War keine Ansage');
await shot('ansagen-geschaltet');
await page.locator('#ef-ansagen-ok').tap();
await until(async () => (await screen()) === 'fertig', 900000, 'neu berechnet');
const s2 = await stand();
const L2 = byText(s2);
const ohneKey = (z, key) => JSON.stringify(z.filter(x => x.key !== key).map(({ ord, ...r }) => r));
check(L2[ANSAGEN.findIndex(a => a.wirkung === 'kontrast')].status === 'aus' && !s2.zonen.some(z => z.key === kontrast.key), 'R6 „Ausschalten“: die Wirkung ist weg', `Status ${L2[4] && L2[4].status}, Zonen dieser Ansage: ${s2.zonen.filter(z => z.key === kontrast.key).length}`);
check(ohneKey(s2.zonen, kontrast.key) === ohneKey(s1.zonen, kontrast.key) && JSON.stringify(s2.cuts) === JSON.stringify(s1.cuts) && JSON.stringify(s2.texte) === JSON.stringify(s1.texte), 'R6 die anderen Ansagen wirken unverändert', '');
const kWoerter = q => { const i = s2.ids.indexOf(q.key.split('|')[1]); return [...Array(q.said.split(' ').length).keys()].map(d => i + d); };
check(kWoerter(kontrast).every(q => !s2.behalten[q]), 'R6 die ausgeschaltete Ansage bleibt herausgeschnitten', '');
check(L2[ANSAGEN.findIndex(a => a.soll === 'unklar')].status === 'keine' && kWoerter(lila).every(q => s2.behalten[q]), 'R6 „War keine Ansage“ holt die Wörter zurück ins Video', `Status ${L2[6] && L2[6].status}`);
const anders = s1.behalten.map((b, q) => b !== s2.behalten[q] && !kWoerter(lila).includes(q)).filter(Boolean).length;
check(anders === 0, 'R6 sonst ist kein Wort anders geschnitten', `${anders} Wörter anders`);
// wieder an: derselbe Stand wie beim ersten Lauf
await page.evaluate(([a, b]) => { const SP = window.SP, R = window.SP_REGIE; R.schalten(SP, a, 'an'); R.schalten(SP, b, 'an'); }, [kontrast.key, lila.key]);
await page.evaluate(() => window.SP.einfach.zurueck && 0);
const nochmal = await page.evaluate(async () => { const SP = window.SP, X = SP.auto, st = SP.einfach.zustand(); const r = await X.start({ style: st.stil, menge: st.menge, caps: st.schrift !== 'aus', export: false, mode: 'auto' }); return !!r; });
const s3 = await stand();
check(nochmal && JSON.stringify(s3.zonen) === JSON.stringify(s1.zonen) && JSON.stringify(s3.cuts) === JSON.stringify(s1.cuts) && JSON.stringify(s3.texte) === JSON.stringify(s1.texte) && JSON.stringify(s3.behalten) === JSON.stringify(s1.behalten), 'R6 wieder an: derselbe Stand wie beim ersten Lauf', '');

/* ---------- Der nächste Lauf nimmt zurück, was Ansagen gesetzt haben (an einer Kopie des Projekts) ---------- */
// Titel, Schlusstext, Untertitel (an, Größe) und Musik (Lautstärke, weggenommen) stehen danach wieder wie vor den Ansagen.
// Was jemand seither von Hand geändert hat, bleibt. Auch nach Speichern und Laden (SP.cleanProject)
const zurueck = await page.evaluate(() => {
  const SP = window.SP, R = window.SP_REGIE, asset = SP.P.takes[0].asset;
  const bau = hand => {
    const P = JSON.parse(JSON.stringify(SP.P));
    P.title = { ...P.title, on: true, text: 'Von der Ansage' }; P.cta = { ...P.cta, on: true, text: 'Schluss von der Ansage' };
    P.captions.on = false; P.captions.size = 84; P.music = null;
    P.regie = Object.assign(R.von(P), { titel: 'Von der Ansage', abspann: 'Schluss von der Ansage', caps: 1.2,
      vor: { titel: { on: true, text: 'Mein eigener Titel' }, abspann: { on: false, text: '' }, capsAn: { vor: true, nach: false }, capsGr: { vor: 70, nach: 84 }, musikWeg: { asset, vol: 0.4, start: 0 } } });
    const Q = SP.cleanProject(JSON.parse(JSON.stringify(P)));
    if (hand) { Q.captions.size = 96; Q.title.text = 'Von Hand geändert'; }
    R.vorbereiten(Q);
    return { titel: Q.title.text, titelAn: Q.title.on, cta: Q.cta.text, ctaAn: Q.cta.on, capsAn: Q.captions.on, capsGr: Q.captions.size, musik: Q.music && Q.music.vol, vor: Q.regie.vor, zonen: Q.regie.zonen.length };
  };
  const P2 = JSON.parse(JSON.stringify(SP.P)); P2.music = { asset, vol: 0.66, start: 0 }; P2.regie = Object.assign(R.von(P2), { vor: { musikVol: { vor: 0.3, nach: 0.66 } } }); R.vorbereiten(P2);
  R.zurueck();
  return { ohne: bau(false), hand: bau(true), vol: P2.music.vol };
});
check(zurueck.ohne.titel === 'Mein eigener Titel' && zurueck.ohne.titelAn === true && zurueck.ohne.cta === '' && zurueck.ohne.ctaAn === false && zurueck.ohne.capsAn === true && zurueck.ohne.capsGr === 70
  && zurueck.ohne.musik === 0.4 && zurueck.vol === 0.3 && zurueck.ohne.vor === null && zurueck.ohne.zonen === 0,
  'R6 der nächste Lauf stellt wieder her, was Ansagen geändert haben (Titel, Schlusstext, Untertitel, Musik)', JSON.stringify(zurueck.ohne));
check(zurueck.hand.titel === 'Von Hand geändert' && zurueck.hand.capsGr === 96, 'R6 was seither von Hand geändert wurde, bleibt', `Titel „${zurueck.hand.titel}“, Größe ${zurueck.hand.capsGr}`);

/* ---------- Profi-Werkzeuge: „Deine Ansagen“ mit „?“ ---------- */
await page.evaluate(() => { window.SP.einfach.profi(); window.SP.showTab('auto'); });
await page.waitForTimeout(500);
const pro = await page.evaluate(() => { const s = [...document.querySelectorAll('#panel section.sec')].find(x => /Deine Ansagen/.test(x.textContent)); return s ? { frage: !!s.querySelector('.ef-frage'), knoepfe: s.querySelectorAll('button').length, text: s.innerText.slice(0, 160) } : null; });
await page.screenshot({ path: path.join(SHOTS, 'profi-automatik.png') });
check(pro && pro.frage && pro.knoepfe >= ANSAGEN.length, 'Profi-Werkzeuge: Abschnitt „Deine Ansagen“ mit Erklärung und Schaltern (E4)', pro ? pro.text.replace(/\n/g, ' · ').slice(0, 100) : 'fehlt');
const erkl = await page.evaluate(() => window.SP_ERKL.bereich['auto|Deine Ansagen']);
check(erkl && wstfOk(erkl), 'E5 Erklärung „Deine Ansagen“: höchstens 2 Sätze, Wiener Sachtextformel höchstens 7', erkl);
function wstfOk(t) { return (t.match(/[.!?](?=\s|$)/g) || []).length <= 2 && wstf(t) <= 7; }

/* ---------- Zwei Aufnahmen, Einstieg, Ansage am Ende einer Aufnahme (Review-Runde) ---------- */
// Vergleichsaufnahmen A und C als zwei Aufnahmen. Schwarzweiß beginnt in der ersten und endet in der zweiten; „näher ran“ und
// „hier eine Blende“ stehen als Letztes in der ersten (dahinter kommt dort nichts mehr) und gelten ab der zweiten.
// Ohne Mitschreiben und ohne Video: gemessen wird am Projekt
{
  const lade = (f, ersatz) => {
    const d = JSON.parse(fs.readFileSync(path.join(REF, f), 'utf8')), raw = d.text.split(/\s+/), S = []; let cur = [];
    for (const w of d.woerter.map((w, i) => ({ t: raw[i], s: w.s, e: w.e }))) { cur.push(w); if (/[.!?]$/.test(w.t)) { S.push(cur); cur = []; } }
    const out = [];
    S.forEach((s, i) => {
      if (!ersatz[i]) { out.push(...s); return; }
      const neu = ersatz[i].split(' '), t0 = s[0].s, t1 = s[s.length - 1].e, len = neu.reduce((x, w) => x + w.length + 2, 0); let t = t0;
      for (const w of neu) { const dd = (t1 - t0) * (w.length + 2) / len; out.push({ t: w, s: +t.toFixed(3), e: +(t + dd * 0.9).toFixed(3) }); t += dd; }
    });
    return { W: out, S };
  };
  const A2 = lade('sprache-woerter.json', { 2: 'Regie: das eben als Einstieg.', 4: 'Regie: ab hier Schwarzweiß.', 7: 'Regie: näher ran und hier eine Blende.' });
  const C2 = lade('sprache-c-woerter.json', { 1: 'Regie: wieder in Farbe und Titel: Mein Morgen.', 3: 'Regie: Text: Fast geschafft.' });
  const mitte = s => (s[0].s + s[s.length - 1].e) / 2, b64 = f => fs.readFileSync(path.join(REF, f)).toString('base64');
  await page.evaluate(async ([a, c]) => { const SP = window.SP, mk = (b, n) => new File([Uint8Array.from(atob(b), ch => ch.charCodeAt(0))], n, { type: 'video/mp4' }); SP.startFresh(); await SP.addFiles([mk(a, 'eins.mp4'), mk(c, 'zwei.mp4')]); }, [b64('sprache.mp4'), b64('sprache-c.mp4')]);
  await page.waitForFunction(() => window.SP.P.takes.length === 2 && !(window.SP.importing && window.SP.importing()), null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  const lauf = () => page.evaluate(async ([WA, WC, pts]) => {
    const SP = window.SP, R = window.SP_REGIE, P = SP.P, ein = (P.regie && P.regie.einstieg) || [], T = P.takes.filter(t => !ein.includes(t.id));
    if (!(P.words[T[0].asset] || []).length) { SP.setWords(T[0].asset, WA, 'json'); SP.setWords(T[1].asset, WC, 'json'); }
    const r = await SP.auto.start({ export: false, mode: 'sprache', claude: false });
    const Q = SP.P, e2 = Q.regie.einstieg, T2 = Q.takes.filter(t => !e2.includes(t.id)), a = T2[0].asset, c = T2[1].asset;
    const sw = (asset, s) => { const x = SP.gradeFor(asset, Q, Q.look, s); return x ? +(x.bw || 0).toFixed(2) : 0; };
    const g2 = SP.tl.segs.find(g => g.take === T2[1]);
    return { ok: !!r, takes: Q.takes.length, einstieg: e2.length, vorn: !!Q.takes[0] && e2.includes(Q.takes[0].id), hook: Q.takes[0] ? [Q.takes[0].a0, Q.takes[0].b0] : null,
      sw: [sw(a, pts.A3), sw(a, pts.A5), sw(a, pts.A6), sw(c, pts.C0), sw(c, pts.C2), sw(c, pts.C4)], zoom: [R.zoom(SP, a, pts.A6), R.zoom(SP, c, pts.C0), R.zoom(SP, c, pts.C4)],
      blende: g2 ? SP.transOf(g2) : null, titel: Q.title.on ? Q.title.text : '', texte: Q.texts.map(t => t.text + '@' + Q.takes.findIndex(k => k.id === t.take)),
      zonen: JSON.stringify(Q.regie.zonen), cuts: JSON.stringify(Q.regie.cuts), kept: JSON.stringify(Q.takes.map(t => t.kept)), liste: Q.regie.liste.map(e => e.status + ': ' + e.was.join('; ')) };
  }, [A2.W, C2.W, { A3: mitte(A2.S[3]), A5: mitte(A2.S[5]), A6: mitte(A2.S[6]), C0: mitte(C2.S[0]), C2: mitte(C2.S[2]), C4: mitte(C2.S[4]) }]);
  const z1 = await lauf();
  check(z1.ok && z1.sw.join() === '0,1,1,1,0,0', 'Zwei Aufnahmen: Schwarzweiß gilt bis in die zweite Aufnahme und endet bei „wieder in Farbe“', `Schwarzweiß an sechs Stellen: ${z1.sw.join(' ')}`);
  check(z1.zoom.join() === '1,1.3,1.3' && z1.blende === 'ueber' && !z1.liste.some(x => /ging hier nicht/.test(x)), 'Ansage am Ende einer Aufnahme wirkt ab der nächsten (näher ran, Blende)', `Zoom ${z1.zoom.join(' ')}, Übergang in die zweite Aufnahme: ${z1.blende}`);
  const a1 = A2.S[1];
  check(z1.takes === 3 && z1.einstieg === 1 && z1.vorn && z1.hook[0] >= a1[0].s - 0.3 && z1.hook[1] <= a1[a1.length - 1].e + 0.3, 'Einstieg: der Satz davor steht einmal vorn', `${z1.takes} Stücke, vorn ${z1.hook.map(x => x.toFixed(2)).join(' bis ')} s`);
  check(z1.titel === 'Mein Morgen.' && z1.texte.join() === 'Fast geschafft.@2', 'Titel und Text aus der zweiten Aufnahme stehen im Video', `Titel „${z1.titel}“, Text ${z1.texte.join(', ')}`);
  const z2 = await lauf();
  check(z2.zonen === z1.zonen && z2.cuts === z1.cuts && z2.kept === z1.kept && z2.takes === 3 && z2.texte.join() === z1.texte.join() && z2.titel === z1.titel, 'Zweiter Lauf ändert nichts (kein doppelter Einstieg, kein doppelter Text)', `${z2.takes} Stücke, ${z2.texte.length} Text`);
  await page.evaluate(() => { const SP = window.SP, R = window.SP_REGIE, e = SP.P.regie.liste.find(x => /Einstieg/.test(x.said)); R.schalten(SP, e.key, 'aus'); });
  const z3 = await lauf();
  check(z3.takes === 2 && z3.einstieg === 0 && !z3.vorn && z3.sw.join() === z1.sw.join(), 'Einstieg ausgeschaltet: wieder zwei Stücke, alles andere wie vorher', `${z3.takes} Stücke`);
}

check(!errors.length, 'keine Fehler auf der Seite', errors.slice(0, 3).join(' | '));
await browser.close(); server.close();
fs.writeFileSync(path.join(OUT, 'regie.json'), JSON.stringify({ datum: new Date().toISOString(), chrome: browser.version(), ansagen: ANSAGEN.map(a => a.sag), ergebnis: rows, erster: { liste: s1.liste, res: s1.res }, bild: mess }, null, 1));
console.log(fails.length ? `${fails.length} Prüfungen nicht bestanden.` : 'Alle Prüfungen bestanden.');
process.exit(fails.length ? 1 : 0);
