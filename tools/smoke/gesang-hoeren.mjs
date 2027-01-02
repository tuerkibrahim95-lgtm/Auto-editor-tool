// Gesang stimmen im einfachen Weg (docs/ABNAHME.md, I19 bis I29): der Regler für die Stärke und das sofortige Hören.
// Die Seite der App in Chrome mit Handy-Maßen bekommt ein gesungenes Video (der Messgesang aus tools/smoke/gesang-synth.mjs,
// jede Note absichtlich verstimmt, die Wahrheit ist bekannt) und ein Sprechvideo, und geht den einfachen Weg.
//   I19  nach „Los geht’s“ steht unter dem fertigen Video „Gesang gestimmt: 75 % (Pop)“; ein Tipp öffnet „Gesang stimmen“, die
//        Vorschau ist bereit, das Bild der Tonhöhe ist gezeichnet, die Abweichung vorher und nachher steht da
//   I20  abspielen und umschalten: „Original“ und „Bearbeitet“ laufen, gleich laut; „Original“ ist die Aufnahme, unbearbeitet
//   I21  der Regler: Beim Bewegen folgen Zahl, Name und Bild sofort; beim Loslassen ist der Ausschnitt mit genau dieser Stärke
//        gestimmt, ohne dass das Video neu berechnet wird, und spielt weiter
//   I22  in der App so genau wie im Arbeiter allein: die gestimmte Stimme bei 40, 75, 90 und 100 % gegen die Wahrheit
//   I23  „Übernehmen“: Das fertige Video klingt an der Stelle wie die Vorschau (dieselbe Wellenform, derselbe Pegel)
//   I24  „Zurück“ verwirft: Das Projekt ist wie vorher, das fertige Video gilt weiter (kein „Neu berechnen“)
//   I25  „Etwas ändern“ bei Gesang: kein „Wie viel rausschneiden?“, keine „Musik“; die Zeile „Gesang stimmen“ nennt die Stärke
//   I26  Sprechvideo: „Gesang stimmen“ lässt sich von Hand einschalten („Als Gesang bearbeiten“), mit der gemerkten Stärke;
//        „Hier wird gesprochen“ führt zurück
//   I27  der Regler, bevor die Vorschau bereit ist: Die Vorschau kommt mit der gewählten Stärke
//   I28  ein Projekt als Gesang, dessen Stimme die App für gesprochen hält: „Trotzdem stimmen“ schaltet das Stimmen ein, mit
//        derselben Tonart wie „Als Gesang bearbeiten“; „Zurück“ verwirft
//   I29  Bedienung (E2, E3, E6) auf den Bildschirmen, die nur ein gesungenes Video zeigt
//   I36  der Ton folgt dem Regler schon beim Ziehen: eine neue Stärke nach einmal Stimmen, eine schon gehörte und ihre Nachbarn sofort
//   I37  ein echtes gesungenes Video (eine Stimme aus vocadito) wird als Gesang erkannt und gestimmt
//   I38  Musik unter einem gesungenen Video: eine Spur, so lang wie das Video, und eine andere Musik ersetzt sie
// Aufruf: node tools/smoke/gesang-hoeren.mjs   (vorher: python3 tools/prepare_assets.py)
// Ergebnis: tools/smoke/out/gesang-hoeren.json
import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { inRuhe } from './tippen.mjs';
import { singe, LIEDER, SR } from './gesang-synth.mjs';
import { messen } from './gesang-mass.mjs';
import { fachIn, glasFehler, glasIn, scanIn } from './bedien-mass.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const DIRS = [path.join(ROOT, 'android/app/src/main/assets'), path.join(ROOT, 'android/model/src/main/assets')];
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', txt: 'text/plain', wasm: 'application/wasm', woff2: 'font/woff2', onnx: 'application/octet-stream', mp4: 'video/mp4', svg: 'image/svg+xml' };
const CHROME = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'].find(p => fs.existsSync(p));
const OUT = path.join(ROOT, 'tools/smoke/out'), DIR = path.join(OUT, 'gesang-hoeren');
fs.mkdirSync(DIR, { recursive: true });
const CSP = (fs.readFileSync(path.join(ROOT, 'android/app/src/main/java/de/schnittplatz/app/AssetServer.java'), 'utf8').match(/String CSP = "([^"]+)"/) || [])[1];
if (!CSP) { console.error('CSP in AssetServer.java nicht gefunden.'); process.exit(1); }
const t00 = Date.now();

/* ---------- Videos ---------- */
const V = n => path.join(DIR, n + '.mp4'), ff = (...a) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a]);
const x264 = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26', '-pix_fmt', 'yuv420p'];
const LIED = singe(LIEDER.pop);      // die Wahrheit: Tonhöhe je 10 ms, Ziel je Ton
{ const f = path.join(DIR, 'gesang.f32'); fs.writeFileSync(f, Buffer.from(Float32Array.from(LIED.x).buffer));
  ff('-f', 'f32le', '-ar', String(SR), '-ac', '1', '-i', f, '-f', 'lavfi', '-i', `testsrc2=s=360x640:r=15:d=${(LIED.x.length / SR).toFixed(2)}`, '-map', '1:v', '-map', '0:a', '-shortest', ...x264, '-c:a', 'aac', '-b:a', '192k', V('gesang')); fs.unlinkSync(f); }
ff('-t', '4', '-i', path.join(ROOT, 'tools/quality/referenz/sprache.mp4'), '-vf', 'scale=360:-2', ...x264, '-c:a', 'aac', '-b:a', '160k', V('sprache'));
// eine echte Stimme, 9 s (tools/quality/referenz/gesang/QUELLEN.md): Bis zum 23. Dezember 2026 hielt die App sie für gesprochen
ff('-i', path.join(ROOT, 'tools/quality/referenz/gesang/vocadito_10.flac'), '-f', 'lavfi', '-i', 'testsrc2=s=360x640:r=15:d=9.1', '-map', '1:v', '-map', '0:a', '-shortest', ...x264, '-c:a', 'aac', '-b:a', '192k', V('echt'));

/* ---------- Seite ---------- */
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
const fails = [], rows = [], E = {};
const check = (ok, what, info = '') => { console.log(`${ok ? 'OK  ' : 'FEHL'} ${what}${info ? ': ' + info : ''}`); rows.push({ ok: !!ok, what, info }); if (!ok) fails.push(what); };
const z = (x, n = 1) => (x === null || x === undefined || !isFinite(x) ? '–' : x.toFixed(n).replace('.', ',').replace('-', '−'));
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
console.log(`Chrome ${browser.version()}`);
const kurz = ms => new Promise(r => setTimeout(r, ms));
const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }), errors = [];
// Eine Seite der App; alle Seiten teilen sich, was der einfache Weg sich merkt (wie die App zwischen zwei Videos)
const seite = async () => {
  const page = inRuhe(await ctx.newPage());
  page.on('pageerror', e => errors.push(String(e && e.message || e)));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|csp-probe\.invalid/.test(m.text())) errors.push('console: ' + m.text().slice(0, 300)); });
  await page.addInitScript(() => {
    const T = (window.__t = { saves: {}, meldungen: [] });
    window.SPAppNative = { info: () => JSON.stringify({ version: 'test', build: 0, model: 'x', webview: 'chrome' }), hasKey: () => false, immersive() {}, openSettings() {}, keepScreenOn() {}, work() {}, haptic() {},
      saveBegin: (name, mime) => { const id = 's' + Object.keys(T.saves).length; T.saves[id] = { name, mime, bytes: 0, done: null }; return id; }, saveChunk: (id, b64) => { T.saves[id].bytes += atob(b64).length; return true; },
      saveEnd: (id, ok) => { T.saves[id].done = ok; return ok ? 'Filme/Schnittplatz' : ''; }, shareLast: () => false, claude: () => {}, claudeCancel: () => {}, askKey: () => {} };
    // Tonwerte als Text für den Weg aus der Seite (16 Bit)
    window.__s16 = x => { const o = new Int16Array(x.length); for (let i = 0; i < x.length; i++) o[i] = Math.max(-32768, Math.min(32767, Math.round(x[i] * 32767))); let s = ''; const u = new Uint8Array(o.buffer); for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); };
  });
  await page.goto(`${base}/assets/www/index.html`);
  await page.waitForFunction(() => window.SP && window.SP.ready === true && window.SP.einfach && window.SP_GESANG, null, { timeout: 120000 });
  await page.evaluate(() => { const SP = window.SP, o = SP.toast; SP.toast = (m, ...a) => { window.__t.meldungen.push(String(m)); return o(m, ...a); }; });
  return page;
};
const until = async (page, fn, ms, arg) => { const t = Date.now(); for (;;) { if (await page.evaluate(fn, arg)) return true; if (Date.now() - t > ms) return false; await kurz(200); } };
const waehlen = async (page, file) => { const ch = page.waitForEvent('filechooser'); await page.locator('#ef-waehlen').first().tap(); await (await ch).setFiles(file); await until(page, () => window.SP.einfach.bildschirm() === 'stil', 20000); await until(page, () => !window.SP.importing(), 240000); await kurz(500); };
const arbeit = async page => { await until(page, () => window.SP.einfach.bildschirm() === 'arbeit', 15000); const ok = await until(page, () => !window.SP.einfach.arbeit(), 1500000); await kurz(1200); return ok; };
const los = async page => { await page.locator('#ef-los').first().tap(); return arbeit(page); };
const lage = page => page.evaluate(() => { const SP = window.SP, Z = SP.einfach.zustand(), m = SP.P.multi, E = SP.exportState; return { screen: Z.screen, stack: Z.stack.join('>'), art: Z.art || '', gemerkt: Z.gesang, mode: SP.auto.res ? SP.auto.res.mode : '', multi: m ? { kind: m.kind, tune: m.klang.tune, hard: m.klang.hard, alle: !!m.klang.alle } : null, zeile: (document.getElementById('ef-gesang') || {}).innerText || '', neu: !!document.getElementById('ef-neu'), sichern: !!document.getElementById('ef-sichern'), text: (document.querySelector('#einfach .ef-s') || {}).innerText || '' }; });
const bereit = (page, ms = 60000) => until(page, () => { const g = window.SP_GESANG.offen(); return !!g && (g.z.bereit || !!g.z.fehler || g.z.keine) && !g.z.rechnet; }, ms);
const regler = (page, v, auchLos) => page.evaluate(([v, auchLos]) => { const r = document.getElementById('ef-gs-regler'); r.value = String(v); r.dispatchEvent(new Event('input', { bubbles: true })); if (auchLos) r.dispatchEvent(new Event('change', { bubbles: true })); }, [v, auchLos]);
const gestimmt = (page, x, ms = 30000) => until(page, x => { const g = window.SP_GESANG.offen(); return !!g && Math.abs(g.z.tune - x) < 0.004 && !g.z.rechnet && g.z.bereit; }, ms, x);
// Zurück. Aus „Ändern“ (seit 3.0 mit Bereichen, der Pfeil steht oben über dem Bild) fragt die App erst, wenn etwas geändert ist (AE13)
const zurueck = async page => {
  const wo = await page.evaluate(() => window.SP.einfach.bildschirm()); await page.locator(wo === 'aendern' ? '#einfach .ef-oben .ef-ib' : '#einfach .ef-kopf button').first().tap(); await kurz(400);
  if (await page.evaluate(() => !!document.querySelector('.ask'))) { await page.locator('.ask .btn.primary').tap(); await kurz(400); }
};
// „Ändern“ hat Bereiche: ihre Namen (der offene mit *), und der Text aller Bereiche zusammen
const bereiche = pg => pg.evaluate(() => [...document.querySelectorAll('#einfach .ef-reiter button')].map(b => b.textContent.trim() + (b.getAttribute('aria-pressed') === 'true' ? '*' : '')));
const bereich = async (pg, k) => { await pg.locator('#ef-r-' + k).tap(); await kurz(450); };
const alleBereiche = async pg => { const K = await pg.evaluate(() => [...document.querySelectorAll('#einfach .ef-reiter button')].map(b => ({ k: b.dataset.r, an: b.getAttribute('aria-pressed') === 'true' }))), T = []; for (const x of K) { if (!(await pg.evaluate(k => document.getElementById('ef-r-' + k).getAttribute('aria-pressed') === 'true', x.k))) await bereich(pg, x.k); T.push(await pg.evaluate(() => document.getElementById('ef-feld').innerText)); } const an = K.find(x => x.an); if (an) await bereich(pg, an.k).catch(() => {}); return T.join('\n'); };
// Tonstücke aus der Seite: ein Kanal, auf die Länge des Lieds gebracht
const N = LIED.x.length, f32 = b64 => { const b = Buffer.from(b64, 'base64'), i = new Int16Array(b.buffer, b.byteOffset, b.length >> 1), x = new Float32Array(N); for (let k = 0; k < Math.min(N, i.length); k++) x[k] = i[k] / 32768; return x; };
// I29: Bedienung je Bildschirm, nach denselben Regeln wie tools/smoke/bedienung.mjs
// (dazu je Bildschirm ein Bild nach tools/smoke/out/gesang-hoeren/, zum Ansehen)
const BED = [], bedienung = async (pg, name) => { await kurz(250); const s = await scanIn(pg, '#einfach', 48); BED.push({ name, n: s ? s.n : -1, gelb: s ? s.gelb : [], klein: s ? s.klein : ['kein Bildschirm'], fach: s ? fachIn(s.text) : [], glas: glasFehler(await glasIn(pg)) }); await pg.screenshot({ path: path.join(DIR, `bild-${BED.length}.png`) }).catch(() => {}); };
const toene = y => { const r = messen(LIED, LIED.x, y), T = r.noten.filter(t => isFinite(t.nachher)), vb = r.noten.filter(t => t.vib && isFinite(t.wi) && t.wi > 0).map(t => t.wo / t.wi); return { mittel: T.reduce((s, t) => s + Math.abs(t.nachher), 0) / T.length, maxi: Math.max(...T.map(t => Math.abs(t.nachher))), vib: vb.reduce((s, v) => s + v, 0) / vb.length, klicks: r.klicks, je: r.noten.map(t => t.nachher) }; };

/* ---------- ein gesungenes Video ---------- */
const page = await seite();
await waehlen(page, V('gesang')); const t1 = Date.now(), ok1 = await los(page); E.lauf1 = (Date.now() - t1) / 1000;
const L0 = await lage(page); await bedienung(page, 'fertig (Gesang)');

/* I19: die Zeile, der Bildschirm, die Vorschau */
const t19 = Date.now(); if (L0.zeile) await page.locator('#ef-gesang').tap(); const b19 = await bereit(page); E.oeffnen = Date.now() - t19; await kurz(300);
const S19 = await page.evaluate(() => {
  const g = window.SP_GESANG.offen(), z = g ? g.z : null, c = document.getElementById('ef-gs-bild'); let gelb = 0, hell = 0;
  if (c && c.width) { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 60) continue; if (d[i] > 200 && d[i + 1] > 150 && d[i + 2] < 110) gelb++; else if (d[i] > 180 && d[i + 1] > 180 && d[i + 2] > 180) hell++; } }      // gelb: gestimmt; hell: gesungen (halb durchsichtig, darum zählt schon wenig Deckkraft)
  return { screen: SP.einfach.bildschirm(), bereit: !!(z && z.bereit), fehler: z ? z.fehler : 'keine Vorschau', dev: z && z.dev, ms: z && z.ms, stellen: z ? z.stellen.length : 0, dauer: z && z.roh ? z.roh.duration : 0, gelb, hell, wert: (document.getElementById('ef-gs-wert') || {}).textContent, zahl: (document.getElementById('ef-gs-zahl') || {}).textContent, play: !(document.getElementById('ef-gs-play') || {}).disabled, regler: (document.getElementById('ef-gs-regler') || {}).value };
});
E.I19 = { ...S19, zeile: L0.zeile, lauf: E.lauf1, oeffnen: E.oeffnen };
check(ok1 && L0.screen === 'fertig' && /Gesang gestimmt: 75 % \(Pop\)/.test(L0.zeile) && L0.multi && L0.multi.tune === 0.75 && b19 && S19.screen === 'gesang' && S19.bereit && !S19.fehler && E.oeffnen <= 10000 && S19.gelb > 400 && S19.hell > 100 && S19.wert === '75 %' && S19.regler === '75' && S19.play
  && S19.dev && S19.dev[0] >= 20 && S19.dev[0] <= 36 && S19.dev[1] <= 4 && /^Im Mittel liegst du \d+ % eines Halbtons daneben, gestimmt noch \d+ %\./.test(S19.zahl || ''),
  'I19 unter dem fertigen Video steht „Gesang gestimmt: 75 % (Pop)“; „Gesang stimmen“ öffnet sich, die Vorschau ist in höchstens 10 s bereit, das Bild der Tonhöhe ist gezeichnet, die Abweichung steht da',
  `„${(L0.zeile || '').replace(/\n/g, ' · ')}“; bereit nach ${z(E.oeffnen / 1000)} s (Stelle ${z(S19.dauer)} s, gestimmt in ${S19.ms} ms); Bild ${S19.gelb} gelbe, ${S19.hell} helle Punkte; „${S19.zahl}“${S19.fehler ? ' · ' + S19.fehler : ''}`);

await bedienung(page, 'Gesang stimmen (Regler)');
// für I28: Tonart und Stimmung der Planung gegen die Rechnung, die „Trotzdem stimmen“ nimmt (hier am gesungenen Video)
const T19 = await page.evaluate(async () => { const t = await SP.voxTonart(false), m = SP.P.multi; return { plan: JSON.stringify({ key: m.key, tuning: m.tuning || 0 }), neu: JSON.stringify(t), name: m.key ? SP.keyName(m.key) : '' }; });

/* I20: abspielen und umschalten */
await page.locator('#ef-gs-play').tap(); await kurz(900);
const A1 = await page.evaluate(() => { const g = window.SP_GESANG.offen(); return { spielt: g.spielt(), hoert: g.hoert(), pos: g.pos(), ctx: SP.audioCtx().state, knopf: document.getElementById('ef-gs-play').getAttribute('aria-label') }; });
await page.locator('#ef-gs-roh').tap(); await kurz(700);
const A2 = await page.evaluate(() => { const g = window.SP_GESANG.offen(); return { spielt: g.spielt(), hoert: g.hoert(), pos: g.pos(), roh: document.getElementById('ef-gs-roh').getAttribute('aria-pressed'), fertig: document.getElementById('ef-gs-fertig').getAttribute('aria-pressed') }; });
await page.locator('#ef-gs-fertig').tap(); await kurz(200);
// gleich laut (mit dem Pegel, mit dem sie gespielt werden); „Original“ gegen die gelesene Aufnahme
const A3 = await page.evaluate(() => {
  const g = window.SP_GESANG.offen(), zz = g.z, mal = (b, k) => [b.getChannelData(0).map(v => v * k), b.getChannelData(1).map(v => v * k)], [rl, rr] = mal(zz.roh, zz.pegelRoh), [fl, fr] = mal(zz.fertig, zz.pegel);
  const A = SP.A.get(SP.P.multi.tracks[0].asset), a = SP.monoOf(A.audio), s0 = Math.round(zz.ort.T0 * 48000); let xy = 0, xx = 0, yy = 0, pk = 0;
  for (let i = 2400; i < rl.length - 2400; i++) { const u = rl[i], v = a[s0 + i] || 0; xy += u * v; xx += u * u; yy += v * v; } for (const q of [rl, rr, fl, fr]) for (let i = 0; i < q.length; i++) pk = Math.max(pk, Math.abs(q[i]));
  return { roh: SP.lufs(rl, rr), fertig: SP.lufs(fl, fr), korr: xy / Math.sqrt(xx * yy + 1e-20), spitze: pk, hoert: g.hoert() };
});
E.I20 = { A1, A2, A3 };
check(A1.spielt && A1.hoert === 'fertig' && A1.ctx === 'running' && A1.pos > 0 && A1.knopf === 'Anhalten' && A2.spielt && A2.hoert === 'roh' && A2.roh === 'true' && A2.fertig === 'false' && A2.pos !== A1.pos && A3.hoert === 'fertig'
  && Math.abs(A3.roh - A3.fertig) <= 0.5 && A3.korr >= 0.98 && A3.spitze <= 1,
  'I20 abspielen und umschalten: Die Stelle läuft, „Original“ und „Bearbeitet“ wechseln ohne Halt und sind gleich laut (höchstens 0,5 LU Unterschied, nichts übersteuert); „Original“ ist die Aufnahme, unbearbeitet',
  `läuft (${A1.ctx}), Stelle ${z(A1.pos * 100, 0)} % → ${z(A2.pos * 100, 0)} %; Original ${z(A3.roh)} LUFS, Bearbeitet ${z(A3.fertig)} LUFS, Spitze ${z(A3.spitze, 2)}; Original gegen die Aufnahme: Gleichlauf ${z(A3.korr, 3)}`);

/* I21: der Regler */
const B0 = await page.evaluate(() => { const g = window.SP_GESANG.offen(), K = g.bild(); let s = 0, n = 0; for (let i = 0; i < K.n; i++) if (K.vor[i] === K.vor[i]) { s += Math.abs(K.nach[i] - K.vor[i]); n++; } return { bild: s / n, stand: JSON.stringify(SP.P) === SP.exportState.stand }; });
await regler(page, 92, false); const t21a = Date.now();
// Bild und Abweichung gehören zur Stärke unter dem Finger, sobald das Ziel dafür gerechnet ist
const b21 = await until(page, () => { const g = window.SP_GESANG.offen(); return g.gezeigt() === 0.92 && !!g.z.zeig && g.z.zeig.tune === 0.92 && document.getElementById('ef-gs-wert').textContent === '92 %'; }, 5000); E.bewegen = Date.now() - t21a;
const weg = () => { const K = window.SP_GESANG.offen().bild(); let w = 0; for (let i = 1; i < K.n; i++) if (K.nach[i] === K.nach[i] && K.nach[i - 1] === K.nach[i - 1]) w += Math.abs(K.nach[i] - K.nach[i - 1]); return { weg: w, nach: Array.from(K.nach) }; };      // Weg der gestimmten Linie auf und ab, in Cent
const W92 = await page.evaluate(weg);
const B1 = await page.evaluate(() => { const g = window.SP_GESANG.offen(); return { wert: document.getElementById('ef-gs-wert').textContent, text: document.getElementById('ef-gs-text').textContent, zahl: document.getElementById('ef-gs-zahl').textContent, dev: g.dev(), tune: g.z.tune, klang: SP.P.multi.klang.tune, spielt: g.spielt(), valuetext: document.getElementById('ef-gs-regler').getAttribute('aria-valuetext') }; });
await regler(page, 75, false); await until(page, () => { const g = window.SP_GESANG.offen(); return g.gezeigt() === 0.75 && (g.z.zeig ? g.z.zeig.tune : g.z.tune) === 0.75; }, 5000);
const W75 = await page.evaluate(weg); let dBild = 0, nBild = 0; for (let i = 0; i < W75.nach.length; i++) if (W75.nach[i] !== null && W92.nach[i] !== null && isFinite(W75.nach[i]) && isFinite(W92.nach[i])) { dBild += Math.abs(W75.nach[i] - W92.nach[i]); nBild++; } dBild /= Math.max(1, nBild);

/* I36: Der Ton folgt dem Regler schon beim Ziehen (der Finger bleibt drauf, nichts wird losgelassen) */
// Zieht auf v und wartet, bis die Fassung mit der Stärke ziel als „Bearbeitet“ läuft. ms: bis die neue Fassung eingeblendet
// wird (dazu kommen 0,09 s Blende); aus: Sie lag schon im Vorrat.
const folgt = (page, v, ziel, ms) => page.evaluate(async ([v, ziel, ms]) => {
  const g = window.SP_GESANG.offen(), r = document.getElementById('ef-gs-regler'), t0 = performance.now();
  r.value = String(v); r.dispatchEvent(new Event('input', { bubbles: true }));
  for (;;) {
    if (Math.abs(g.z.tune - ziel) < 0.004 && g.hoertFassung() === g.z.tune) return { ms: Math.round(performance.now() - t0), aus: g.z.ausVorrat, spielt: g.spielt(), klang: SP.P.multi.klang.tune, wert: document.getElementById('ef-gs-wert').textContent, fehler: g.z.fehler };
    if (performance.now() - t0 > ms) return { ms: -1, aus: null, tune: g.z.tune, fehler: g.z.fehler, spielt: g.spielt() };
    await new Promise(q => setTimeout(q, 15));
  }
}, [v, ziel, ms]);
const Z1 = await folgt(page, 55, 0.55, 12000), Z2 = await folgt(page, 30, 0.3, 12000), Z3 = await folgt(page, 55, 0.55, 5000);
// der Regler ruht: Die Vorschau stimmt die Nachbarn vor (5 und 10 % darüber und darunter)
const t36 = Date.now(), v36 = await until(page, () => { const v = window.SP_GESANG.offen().vorrat(); return v.includes(0.6) && v.includes(0.5); }, 40000); E.vorrat = Date.now() - t36;
const Z4 = await folgt(page, 60, 0.6, 5000), Z5 = await folgt(page, 52, 0.5, 5000);
// einmal quer über den Regler, alle 30 ms ein Wert, am Ende bei 70 % halten: Der letzte Wert gewinnt, der Vorrat bleibt klein
const t36b = Date.now(); for (const v of [10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 85, 70]) { await regler(page, v, false); await kurz(30); }
const s36 = await until(page, () => { const g = window.SP_GESANG.offen(); return Math.abs(g.z.tune - 0.7) < 0.004 && !g.z.rechnet && g.hoertFassung() === g.z.tune; }, 30000); E.quer = Date.now() - t36b;
const Q36 = await page.evaluate(() => { const g = window.SP_GESANG.offen(); return { vorrat: g.vorrat(), tune: g.z.tune, gezeigt: g.gezeigt(), klang: SP.P.multi.klang.tune, spielt: g.spielt(), fehler: g.z.fehler, wert: document.getElementById('ef-gs-wert').textContent, stand: JSON.stringify(SP.P).replace(/"updated":\d+,?/, '') === SP.exportState.stand.replace(/"updated":\d+,?/, '') }; });
E.I36 = { Z1, Z2, Z3, Z4, Z5, vorrat: E.vorrat, quer: E.quer, Q36 };
check([Z1, Z2].every(f => f.ms > 0 && f.ms <= 8000 && f.aus === false && f.spielt && f.klang === 0.75 && !f.fehler) && [Z3, Z4, Z5].every(f => f.ms >= 0 && f.ms <= 300 && f.aus === true && f.spielt && f.klang === 0.75 && !f.fehler) && Z1.wert === '55 %' && Z5.wert === '52 %'
  && v36 && s36 && Q36.tune === 0.7 && Q36.gezeigt === 0.7 && Q36.wert === '70 %' && Q36.klang === 0.75 && Q36.stand && Q36.spielt && !Q36.fehler && Q36.vorrat.length <= 9,
  'I36 der Ton folgt dem Regler schon beim Ziehen: Wer auf eine neue Stärke zieht und dort bleibt, hört sie nach höchstens 8 s (im Raster von 5 %), ohne loszulassen; eine Stärke, die schon dran war, und ihre Nachbarn (5 und 10 % daneben, vorbereitet, während der Regler ruht) nach höchstens 0,3 s; quer über den Regler gewinnt der letzte Wert; es läuft weiter, das Projekt bleibt, wie es ist; höchstens 9 Fassungen im Vorrat',
  `auf 55 %: zu hören nach ${Z1.ms} ms, auf 30 %: ${Z2.ms} ms, zurück auf 55 %: ${Z3.ms} ms (aus dem Vorrat); Nachbarn bereit nach ${z(E.vorrat / 1000)} s; auf 60 %: ${Z4.ms} ms, auf 52 %: ${Z5.ms} ms; quer über den Regler: nach ${z(E.quer / 1000)} s bei ${Q36.wert}, Vorrat ${Q36.vorrat.length} (${Q36.vorrat.map(v => Math.round(v * 100)).join(', ')} %), Projekt ${Q36.klang}${[Z1, Z2, Z3, Z4, Z5, Q36].map(f => f.fehler).filter(Boolean).join(' ')}`);

await regler(page, 92, false); const t21 = Date.now(); await regler(page, 92, true); const ok21 = await gestimmt(page, 0.92); E.loslassen = Date.now() - t21;
const B2 = await page.evaluate(() => { const g = window.SP_GESANG.offen(); return { tune: g.z.tune, ms: g.z.ms, spielt: g.spielt(), klang: SP.P.multi.klang.tune, hard: SP.P.multi.klang.hard, veraltet: JSON.stringify(SP.P).replace(/"updated":\d+,?/, '') !== SP.exportState.stand.replace(/"updated":\d+,?/, ''), rechnetVideo: !!SP.exportState.run, screen: SP.einfach.bildschirm() }; });
E.I21 = { B0, B1, weg75: W75.weg, weg92: W92.weg, dBild, B2, bewegen: E.bewegen, loslassen: E.loslassen };
check(b21 && B1.wert === '92 %' && /^Deutlich\./.test(B1.text) && /92 %, Deutlich/.test(B1.valuetext || '') && B1.klang === 0.75 && B1.dev && B1.dev[1] < S19.dev[1] && dBild >= 1.5 && W92.weg <= 0.8 * W75.weg && E.bewegen <= 1500
  && ok21 && B2.tune === 0.92 && B2.klang === 0.92 && B2.hard === false && B2.spielt && !B2.rechnetVideo && B2.screen === 'gesang' && E.loslassen <= 8000,
  'I21 der Regler: Beim Bewegen folgen Zahl, Name, Abweichung und Bild sofort (höchstens 1,5 s), das Projekt bleibt dabei, wie es ist; beim Loslassen ist der Ausschnitt in höchstens 8 s mit genau dieser Stärke gestimmt und spielt weiter, das Video wird dabei nicht neu berechnet',
  `bewegt auf 92 %: „${B1.text}“ nach ${E.bewegen} ms, die Linie im Bild im Mittel ${z(dBild)} Cent anders und ruhiger (Weg auf und ab ${z(W92.weg, 0)} statt ${z(W75.weg, 0)} Cent), Projekt noch ${B1.klang}; losgelassen: neu gestimmt nach ${E.loslassen} ms (gerechnet ${B2.ms} ms), spielt weiter`);

/* I22: die gestimmte Stimme in der App gegen die Wahrheit (vor Hall und Mischung) */
const G22 = {};
for (const st of [0.4, 0.75, 0.9, 1]) {
  const d = await page.evaluate(async st => { const k = SP.P.multi.tracks[0], A = SP.A.get(k.asset), r = await SP.voxTeil(k, 0, A.va.f0.length, st); return r ? window.__s16(r.buf.getChannelData(0)) : ''; }, st);
  G22[st] = d ? toene(f32(d)) : null;
}
const G22roh = toene(f32(await page.evaluate(() => window.__s16(SP.monoOf(SP.A.get(SP.P.multi.tracks[0].asset).audio)))));
E.I22 = { roh: G22roh, ...G22 };
check(Object.values(G22).every(Boolean) && G22[0.4].mittel <= 9 && G22[0.4].maxi <= 14 && G22[0.4].vib >= 0.9 && G22[0.75].mittel <= 2.5 && G22[0.75].maxi <= 6 && G22[0.75].vib >= 0.9 && G22[0.75].vib <= 1.15
  && G22[0.9].mittel <= 2.5 && G22[0.9].maxi <= 6 && G22[0.9].vib >= 0.4 && G22[0.9].vib <= 0.7 && G22[1].mittel <= 2 && G22[1].maxi <= 5 && G22[1].vib <= 0.4 && Object.values(G22).every(r => r.klicks === 0),
  'I22 in der App so genau wie im Arbeiter allein (I1, I16): die gestimmte Stimme gegen die Wahrheit, im Mittel und höchstens: 40 % 9 und 14 Cent, 75 % 2,5 und 6, 90 % 2,5 und 6 mit ruhigerem Vibrato (0,4- bis 0,7-mal), 100 % 2 und 5 ohne Vibrato; keine Klicks',
  `gesungen ${z(G22roh.mittel)} / ${z(G22roh.maxi)} Cent · ` + Object.entries(G22).map(([st, r]) => r ? `${Math.round(st * 100)} %: ${z(r.mittel)} / ${z(r.maxi)}, Vibrato ${z(r.vib, 2)}` : `${st}: nichts`).join(' · '));

/* I23: übernehmen, dann das fertige Video gegen die Vorschau */
await regler(page, 90, true); await gestimmt(page, 0.9);
const P23 = await page.evaluate(() => { const zz = window.SP_GESANG.offen().z; return { d: window.__s16(zz.fertig.getChannelData(0)), T0: zz.ort.T0, T1: zz.ort.T1, pegel: zz.pegel }; });
const schritte = pg => pg.evaluate(() => [...document.querySelectorAll('#ef-schritte li')].map(li => li.textContent.trim()));      // die Schritte, die beim Berechnen dastehen
await page.locator('#ef-gs-ok').tap(); const t23 = Date.now(); await until(page, () => window.SP.einfach.bildschirm() === 'arbeit', 15000); await kurz(400); const s23 = await schritte(page);
const ok23 = await arbeit(page); E.lauf2 = (Date.now() - t23) / 1000;
const L23 = await lage(page), X23 = await page.evaluate(async () => { const E2 = SP.exportState; if (!E2.res || !E2.res.blob) return null; const b = await SP.audioCtx().decodeAudioData(await E2.res.blob.arrayBuffer()); return { sr: b.sampleRate, d: window.__s16(b.getChannelData(0)), offen: !!window.SP_GESANG.offen(), ruhe: !!SP.voxRuhe, pruefung: (E2.res.check || []).filter(c => !c.ok).map(c => c.text) }; });
let G23 = null;
if (X23 && X23.sr === SR) {
  const vor = f32(P23.d), b = Buffer.from(X23.d, 'base64'), ex = new Int16Array(b.buffer, b.byteOffset, b.length >> 1), o = Math.round(P23.T0 * SR), n = Math.min(N, Math.round((P23.T1 - P23.T0) * SR));
  // Versatz (der Ton des Videos ist einmal verpackt und wieder gelesen), dann Gleichlauf und Pegel
  let best = -Infinity, lag = 0; for (let l = -2880; l <= 2880; l += 2) { let s = 0; for (let i = 24000; i < n - 24000; i += 5) s += vor[i] * (ex[o + i + l] || 0); if (s > best) { best = s; lag = l; } }
  const exa = new Float32Array(N); for (let i = 0; i < n; i++) exa[i] = (ex[o + i + lag] || 0) / 32768; let xy = 0, xx = 0, yy = 0; for (let i = 24000; i < n - 24000; i++) { xy += vor[i] * exa[i]; xx += vor[i] * vor[i]; yy += exa[i] * exa[i]; }
  const a = toene(vor), c = toene(exa); G23 = { lag, korr: xy / Math.sqrt(xx * yy + 1e-20), pegel: 10 * Math.log10((yy + 1e-20) / (xx + 1e-20)), ton: Math.max(...a.je.map((v, i) => Math.abs(v - c.je[i]))), vib: [a.vib, c.vib] };
}
E.I23 = { G23, zeile: L23.zeile, lauf: E.lauf2, pruefung: X23 && X23.pruefung, schritte: s23 };
check(ok23 && s23.length === 5 && s23[2] === 'Gesang stimmen und abmischen' && !s23.some(t => /Versprecher|mitschreiben/.test(t)) && L23.screen === 'fertig' && /Gesang gestimmt: 90 % \(Deutlich\)/.test(L23.zeile) && L23.multi.tune === 0.9 && L23.gemerkt === 0.9 && L23.sichern && !L23.neu && X23 && !X23.offen && !X23.ruhe && !X23.pruefung.length
  && G23 && G23.korr >= 0.99 && Math.abs(G23.pegel) <= 0.5 && G23.ton <= 3 && Math.abs(G23.vib[0] - G23.vib[1]) <= 0.08,
  'I23 „Übernehmen“ bei 90 %: Beim Berechnen stehen die Schritte des Lieds da; das fertige Video klingt an der Stelle wie die Vorschau (Gleichlauf der Wellenform mindestens 0,99, Pegel höchstens 0,5 dB anders, jeder Ton höchstens 3 Cent anders); die Stärke ist gemerkt',
  G23 ? `Gleichlauf ${z(G23.korr, 4)}, Pegel ${z(G23.pegel, 2)} dB, Töne höchstens ${z(G23.ton)} Cent anders, Vibrato ${z(G23.vib[0], 2)} und ${z(G23.vib[1], 2)}; „${(L23.zeile || '').replace(/\n/g, ' · ')}“; neu berechnet in ${z(E.lauf2, 0)} s` : 'kein Ton im fertigen Video');

/* I27: der Regler, bevor die Vorschau bereit ist (Öffnen und Stellen in einem Zug: Die Vorschau hat noch nichts gerechnet) */
const R27 = await page.evaluate(() => {
  document.getElementById('ef-gesang').click(); const g = window.SP_GESANG.offen(), r = document.getElementById('ef-gs-regler'), vor = { screen: SP.einfach.bildschirm(), offen: !!g, bereit: !!(g && g.z.bereit), roh: !!(g && g.z.roh), regler: r ? r.value : '' };
  if (r) { r.value = '40'; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); } return vor;
});
const ok27 = await gestimmt(page, 0.4), S27 = await page.evaluate(() => { const g = window.SP_GESANG.offen(); return { tune: g.z.tune, dev: g.dev(), klang: SP.P.multi.klang.tune, wert: document.getElementById('ef-gs-wert').textContent, zahl: document.getElementById('ef-gs-zahl').textContent, warte: document.getElementById('ef-gs-warte').textContent }; });
E.I27 = { R27, S27 };
check(R27.screen === 'gesang' && R27.offen && !R27.bereit && !R27.roh && R27.regler === '90' && ok27 && S27.tune === 0.4 && S27.klang === 0.4 && S27.wert === '40 %' && S27.dev && S27.dev[1] >= 4 && S27.dev[1] <= 10 && !S27.warte,
  'I27 der Regler, bevor die Vorschau bereit ist: Die Vorschau kommt mit der gewählten Stärke (40 %), nicht mit der alten (90 %); Zahl und Abweichung passen dazu',
  `geöffnet bei ${R27.regler} %, sofort auf 40 % gestellt: Vorschau mit ${Math.round(S27.tune * 100)} %, „${S27.zahl}“`);

/* I24: Zurück verwirft */
const C1 = await lage(page); await zurueck(page); const C2 = await lage(page);
E.I24 = { C1: C1.multi, C2: { ...C2.multi, screen: C2.screen, neu: C2.neu, sichern: C2.sichern } };
check(C1.multi.tune === 0.4 && C2.screen === 'fertig' && C2.multi.tune === 0.9 && C2.sichern && !C2.neu && C2.gemerkt === 0.9 && /90 %/.test(C2.zeile),
  'I24 „Zurück“ verwirft: Die Stärke steht wieder wie vorher, das fertige Video gilt weiter (kein „Neu berechnen“), gemerkt bleibt die alte', `im Bildschirm ${C1.multi.tune}, nach Zurück ${C2.multi.tune}; ${C2.neu ? '„Neu berechnen“' : '„Video sichern“'}`);

/* I25: „Etwas ändern“ bei Gesang */
await page.locator('#ef-aendern').tap(); await kurz(700); await bedienung(page, 'Ändern (Gesang)'); const D1 = await lage(page), z25 = await page.evaluate(() => (document.getElementById('ef-gesang') || {}).innerText || '');
// Seit 3.0: Bereiche statt einer Liste. Ein Lied hat keinen Schnitt als Text; offen ist der Ton, dort steht „Gesang stimmen“ als Erstes
const o25 = await bereiche(page), erstes = await page.evaluate(() => { const f = document.getElementById('ef-feld'); return f && f.firstElementChild ? f.firstElementChild.id : ''; }), t25 = await alleBereiche(page);
await page.locator('#ef-gesang').tap(); await bereit(page); await regler(page, 60, true); await gestimmt(page, 0.6); await zurueck(page);
const D2 = await lage(page), z25b = await page.evaluate(() => (document.getElementById('ef-gesang') || {}).innerText || ''); await zurueck(page); const D3 = await lage(page);
E.I25 = { text: t25, zeile: z25, zeile2: z25b, nach: D3.multi, bereiche: o25 };
check(D1.screen === 'aendern' && !o25.some(b => /^Schnitt/.test(b)) && o25.includes('Ton*') && erstes === 'ef-gesang' && !/Wie viel rausschneiden/.test(t25) && !/Musik hinzufügen/.test(t25) && !/Rauschen/.test(t25) && /Stil/.test(t25) && /Helligkeit und Farben/.test(t25) && /^Gesang stimmen\s+90 %, Deutlich\./.test(z25)
  && D2.screen === 'aendern' && D2.multi.tune === 0.6 && /60 %, Pop\./.test(z25b) && D3.screen === 'fertig' && D3.multi.tune === 0.9 && D3.sichern && !D3.neu,
  'I25 „Ändern“ bei Gesang: nur was dort wirkt (kein Schnitt als Text, kein „Wie viel rausschneiden?“, keine Musik, kein Rauschen); offen ist der Ton, „Gesang stimmen“ steht dort als Erstes und nennt die Stärke; eine neue Stärke bleibt bis „Zurück, nichts ändern“',
  `${o25.join(' ')}; „${z25.replace(/\n/g, ' · ')}“ → „${z25b.replace(/\n/g, ' · ')}“ → nach „Zurück, nichts ändern“ ${D3.multi.tune}`);
await page.close();

/* ---------- ein Sprechvideo ---------- */
/* I26: von Hand einschalten, gemerkte Stärke, und zurück */
const p2 = await seite();
await waehlen(p2, V('sprache')); const okS = await los(p2), F0 = await lage(p2);
await p2.locator('#ef-aendern').tap(); await kurz(700); await bereich(p2, 'ton'); const F1 = await p2.evaluate(() => (document.getElementById('ef-gesang') || {}).innerText || ''), o26 = await p2.evaluate(() => [...document.getElementById('ef-feld').children].filter(e => e.getBoundingClientRect().height > 0).map(e => e.id || e.querySelector('h2').textContent));
await p2.locator('#ef-gesang').tap(); await kurz(300); const F2 = await lage(p2); await bedienung(p2, 'Gesang stimmen (Sprechvideo)');
await p2.locator('#ef-gs-an').tap(); await until(p2, () => window.SP.einfach.bildschirm() === 'arbeit', 15000); await kurz(300); const s26 = await schritte(p2);
const okG = await arbeit(p2), F3 = await lage(p2);
if (F3.zeile) await p2.locator('#ef-gesang').tap(); const bG = await bereit(p2), F4 = await p2.evaluate(() => { const g = window.SP_GESANG.offen(), zz = g ? g.z : null; return { bereit: !!(zz && zz.bereit), fehler: zz ? zz.fehler : 'keine Vorschau', keine: !!(zz && zz.keine), regler: (document.getElementById('ef-gs-regler') || {}).value, link: !!document.getElementById('ef-gs-sprache') }; });
/* I28: ein Projekt als Gesang, dessen Stimme die App für gesprochen hält. So sähe es aus, wenn die Automatik (oder jemand in
   den Werkzeugen für Profis) „Gesang“ gewählt hätte, ohne „Als Gesang bearbeiten“: nichts gestimmt, keine Tonart. */
await zurueck(p2); await kurz(200);
const K0 = await p2.evaluate(() => { const m = SP.P.multi, vor = { key: JSON.stringify(m.key || null), tuning: m.tuning || 0, art: SP.voiceKind(SP.A.get(m.tracks[0].asset).va) }; SP.edit('Probe', P => { P.multi.klang.alle = false; P.multi.key = null; P.multi.tuning = 0; }); SP.einfach.zeigen(); vor.singt = SP.voxSingt(SP.P.multi.tracks[0]); return vor; });
await kurz(300); const K1 = await lage(p2);
if (K1.zeile) await p2.locator('#ef-gesang').tap(); await kurz(300); const K2 = await lage(p2); await bedienung(p2, 'Gesang stimmen (Stimme gilt als gesprochen)');
if (/Trotzdem stimmen/.test(K2.text)) await p2.locator('#ef-gs-an').tap(); const okT = await until(p2, () => !!document.getElementById('ef-gs-regler'), 10000), bT = okT && await bereit(p2);
const K3 = await p2.evaluate(() => { const g = window.SP_GESANG.offen(), zz = g ? g.z : null, m = SP.P.multi; return { screen: SP.einfach.bildschirm(), alle: !!m.klang.alle, key: JSON.stringify(m.key || null), tuning: m.tuning || 0, bereit: !!(zz && zz.bereit), fehler: zz ? zz.fehler : 'keine Vorschau', regler: (document.getElementById('ef-gs-regler') || {}).value || '', singt: SP.voxSingt(m.tracks[0]), bewegt: zz && zz.shift ? Array.from(zz.shift).filter(x => Math.abs(x) > 1).length : 0, zahl: (document.getElementById('ef-gs-zahl') || {}).textContent || '' }; });
await zurueck(p2); await kurz(200); const K4 = await lage(p2);
// wieder der Stand des fertigen Videos (für den Rückweg zum Sprechvideo)
await p2.evaluate(k => { SP.edit('Probe', P => { P.multi.klang.alle = true; P.multi.key = JSON.parse(k.key); P.multi.tuning = k.tuning; }); SP.einfach.zeigen(); }, K0); await kurz(300);
const K5 = await lage(p2);
E.I28 = { T19, K0, K1: { zeile: K1.zeile, neu: K1.neu }, K2: K2.text, K3, K4: { screen: K4.screen, multi: K4.multi }, K5: { zeile: K5.zeile, neu: K5.neu, sichern: K5.sichern } };
check(T19.plan === T19.neu && K0.art === 'sprache' && !K0.singt && /Gesang nicht gestimmt\s+Die App hat keinen Gesang erkannt\./.test(K1.zeile) && K2.screen === 'gesang' && /hält diese Stimme für gesprochen/.test(K2.text) && /Trotzdem stimmen/.test(K2.text)
  && okT && bT && K3.screen === 'gesang' && K3.alle && K3.key === K0.key && K3.tuning === K0.tuning && K3.bereit && !K3.fehler && K3.regler === '90' && K3.singt && K3.bewegt >= 20 && /keine gehaltenen Töne/.test(K3.zahl)
  && K4.screen === 'fertig' && K4.multi && !K4.multi.alle && /Gesang gestimmt: 90 %/.test(K5.zeile) && K5.sichern && !K5.neu,
  'I28 ein Projekt als Gesang, dessen Stimme die App für gesprochen hält: Die Zeile sagt „Gesang nicht gestimmt“; „Trotzdem stimmen“ schaltet das Stimmen ein, mit derselben Tonart und Stimmung wie „Als Gesang bearbeiten“ (dieselbe Rechnung wie die Planung, auch am gesungenen Video), die Vorschau geht und stimmt; ohne gehaltene Töne sagt der Bildschirm das, statt eine Zahl zu zeigen; „Zurück“ verwirft',
  `„${(K1.zeile || '').replace(/\n/g, ' · ')}“ → Regler ${K3.regler} %, Tonart ${K3.key === K0.key ? 'gleich' : 'anders: ' + K3.key + ' statt ' + K0.key}, ${K3.bewegt} Bilder (je 10 ms) gestimmt, „${K3.zahl}“; nach „Zurück“ ${K4.multi && !K4.multi.alle ? 'wieder aus' : 'noch an'}; gesungenes Video: ${T19.name}, Planung und Rechnung ${T19.plan === T19.neu ? 'gleich' : 'verschieden: ' + T19.plan + ' / ' + T19.neu}`);

if (K5.zeile) await p2.locator('#ef-gesang').tap(); await bereit(p2);
if (F4.link) await p2.locator('#ef-gs-sprache').tap(); const okZ = await arbeit(p2), F5 = await lage(p2);
E.I26 = { F0: { mode: F0.mode, zeile: F0.zeile }, F1, reihen: o26, schritte: s26, F2: F2.text, F3: { mode: F3.mode, multi: F3.multi, zeile: F3.zeile, art: F3.art }, F4, F5: { mode: F5.mode, multi: F5.multi, art: F5.art } };
check(okS && F0.mode === 'sprache' && !F0.zeile && /^Hier wird gesungen\s+Gesang stimmen: aus\./.test(F1) && o26.length > 2 && o26.at(-1) === 'ef-gesang' && F2.screen === 'gesang' && /Sprache gehört, keinen Gesang/.test(F2.text) && /Als Gesang bearbeiten/.test(F2.text)
  && s26[0] === 'Stimmen erkennen' && okG && F3.screen === 'fertig' && F3.mode === 'gesang' && F3.multi && F3.multi.alle && F3.multi.tune === 0.9 && F3.art === 'gesang' && /Gesang gestimmt: 90 %/.test(F3.zeile) && bG && F4.bereit && !F4.fehler && F4.regler === '90'
  && okZ && F5.screen === 'fertig' && F5.mode === 'sprache' && !F5.multi && F5.art === 'sprache',
  'I26 Sprechvideo: Unter „Ändern“ steht im Bereich Ton „Hier wird gesungen“ als letzte Zeile; der Bildschirm sagt, dass die App Sprache gehört hat; „Als Gesang bearbeiten“ rechnet neu als Gesang und stimmt mit der gemerkten Stärke (90 %), die Vorschau geht; „Hier wird gesprochen, nicht gesungen“ führt zurück zum Sprechvideo',
  `erst „${F0.mode}“, Zeile „${F1.replace(/\n/g, ' · ')}“ → „${F3.mode}“ mit ${F3.multi ? Math.round(F3.multi.tune * 100) + ' %' : '–'} → wieder „${F5.mode}“`);
const meld = await p2.evaluate(() => window.__t.meldungen); await p2.close();

/* I29: Bedienung auf den Bildschirmen, die nur ein gesungenes Video zeigt (E2, E3, E6 wie in tools/smoke/bedienung.mjs) */
E.I29 = BED; const schlecht29 = BED.filter(b => b.gelb.length > 1 || b.n > 8 || b.n < 1 || b.fach.length || b.klein.length || b.glas.length);
check(BED.length === 5 && !schlecht29.length,
  'I29 Bedienung: fertiges Video, „Gesang stimmen“ (Regler; Sprechvideo; Stimme gilt als gesprochen) und „Etwas ändern“ bei Gesang haben höchstens 1 gelben Knopf und 8 Bedienelemente, keine Fachwörter, Tippflächen mindestens 48 × 48',
  BED.map(b => `${b.name}: ${b.gelb.length} gelb, ${b.n} Bedienelemente${b.fach.length ? ', Fachwörter: ' + b.fach.join(', ') : ''}${b.klein.length ? ', zu klein: ' + b.klein.slice(0, 4).join('; ') : ''}${b.glas.length ? ', Glas: ' + b.glas.join('; ') : ''}`).join(' · '));

/* I37: ein echtes gesungenes Video (eine Stimme aus vocadito, 9 s) geht den einfachen Weg */
{
  const p5 = await seite();
  await waehlen(p5, V('echt'));
  // M7: ein Bild in Schritt 2 dazu. In einem Lied wird es nicht eingeblendet, und der fertige Clip sagt es
  { const B = path.join(DIR, 'm7-bild.png'); if (!fs.existsSync(B)) ff('-f', 'lavfi', '-i', 'testsrc2=s=720x900', '-frames:v', '1', B); const c = p5.waitForEvent('filechooser'); await p5.locator('#ef-bilder').tap(); await (await c).setFiles(B); await kurz(300); await until(p5, () => !window.SP.importing(), 60000); await kurz(500); await p5.locator('#ef-bilder-ok').tap(); await kurz(500); }      // M14: Die Felder gehen von selbst auf
  const ok5 = await los(p5), L5 = await lage(p5);
  if (L5.zeile) await p5.locator('#ef-gesang').tap(); let b5 = L5.zeile ? await bereit(p5) : false;
  if (b5) { await regler(p5, 75, true); b5 = await gestimmt(p5, 0.75); }      // die gemerkte Stärke kommt aus den Prüfungen davor
  await kurz(300);
  const S5 = await p5.evaluate(() => { const g = window.SP_GESANG.offen(), zz = g ? g.z : null, A = SP.P.multi ? SP.A.get(SP.P.multi.tracks[0].asset) : null, v = A && A.va; return { screen: SP.einfach.bildschirm(), bereit: !!(zz && zz.bereit), fehler: zz ? zz.fehler : 'keine Vorschau', dev: zz && zz.dev, zahl: (document.getElementById('ef-gs-zahl') || {}).textContent, sing: v ? v.sing : null, art: v ? SP.voiceKind(v) : '' }; });
  await p5.locator('#ef-gs-play').tap().catch(() => {}); await kurz(700);
  const A5 = await p5.evaluate(() => { const g = window.SP_GESANG.offen(); return g ? { spielt: g.spielt(), fassung: g.hoertFassung() } : {}; });
  E.I37 = { L5, S5, A5 };
  check(ok5 && L5.screen === 'fertig' && L5.multi && L5.multi.kind === 'gesang' && L5.multi.tune > 0 && /Gesang gestimmt: \d+ % \(/.test(L5.zeile || '') && b5 && S5.screen === 'gesang' && S5.bereit && !S5.fehler && S5.art === 'gesang' && S5.sing >= 0.55
    && S5.dev && S5.dev[0] >= 10 && S5.dev[1] <= 0.5 * S5.dev[0] && /^Im Mittel liegst du \d+ % eines Halbtons daneben, gestimmt noch \d+ %\./.test(S5.zahl || '') && A5.spielt && A5.fassung === 0.75,
    'I37 ein echtes gesungenes Video (eine Stimme, 9 s, ohne Musik) im einfachen Weg: als Gesang erkannt und gestimmt; unter dem fertigen Video steht „Gesang gestimmt: …“, die Vorschau geht und spielt, bei 75 % sinkt die Abweichung mindestens auf die Hälfte',
    `${L5.multi ? L5.multi.kind : 'kein Projekt'}${S5.sing !== null ? `, Gesang ${z(S5.sing, 2)}` : ''}; „${(L5.zeile || '').replace(/\n/g, ' · ')}“; „${S5.zahl || ''}“${S5.fehler ? ' · ' + S5.fehler : ''}`);
  check(/Deine Bilder bleiben draußen: In einem Lied blendet die App keine ein\./.test(L5.text) && !/Bilder bleiben draußen/.test(L0.text),
    'M7 Ein Lied mit einem Bild aus Schritt 2: Unter dem fertigen Clip steht, dass Bilder in einem Lied nicht eingeblendet werden; ohne Bild steht es nicht da',
    `mit Bild: „${(L5.text.match(/Als [^\n]*/) || [''])[0]}“; ohne: „${(L0.text.match(/Als [^\n]*/) || [''])[0]}“`);
  await p5.close();
}

/* I38: Musik unter einem gesungenen Video: eine Tonspur, sie endet mit dem Clip, eine andere Musik ersetzt sie */
{
  const p6 = await seite(), M = [['m1', 330, 40], ['m2', 220, 40]].map(([n, f, d]) => { const o = path.join(DIR, n + '.m4a'); ff('-f', 'lavfi', '-i', `sine=f=${f}:d=${d}`, '-af', 'volume=0.4', '-c:a', 'aac', o); return o; });
  const dazu = async (sel, f) => { const c = p6.waitForEvent('filechooser'); await p6.locator(sel).tap(); await (await c).setFiles(f); await kurz(400); await until(p6, () => !window.SP.importing(), 60000); await kurz(600); };
  const spuren = () => p6.evaluate(() => { const SP = window.SP, m = SP.P.multi; return { ton: m ? m.tracks.filter(t => SP.P.assets[t.asset].kind === 'audio').map(t => SP.P.assets[t.asset].name) : [], dur: SP.tl.dur, lied: !!m }; });
  await waehlen(p6, V('echt')); await dazu('#ef-musik', M[0]); const h6 = await p6.evaluate(() => document.getElementById('ef-musik').getAttribute('aria-label'));
  const ok6 = await los(p6), A6 = await spuren(), T6 = await p6.evaluate(() => (document.querySelector('#einfach .ef-s') || {}).innerText || '');
  // Zurück zu Schritt 2: Die Musik steht noch da, eine andere ersetzt sie
  await zurueck(p6); await kurz(600); if (await p6.evaluate(() => window.SP.einfach.bildschirm()) === 'start') { await p6.locator('#ef-weiter').tap(); await kurz(700); } const s6 = await p6.evaluate(() => ({ screen: window.SP.einfach.bildschirm(), musik: (document.getElementById('ef-musik') || { getAttribute: () => '' }).getAttribute('aria-label') }));
  let B6 = null, ok7 = false; if (s6.screen === 'stil') { await dazu('#ef-musik', M[1]); ok7 = await los(p6); B6 = await spuren(); }
  E.I38 = { h6, A6, T6, s6, B6 };
  check(ok6 && A6.lied && A6.ton.length === 1 && /m1/.test(A6.ton[0]) && Math.abs(A6.dur - 9.1) < 0.7, 'I38 Musik unter einem gesungenen Video: eine Tonspur, und der Clip hört mit dem Video auf (die Musik läuft nicht ohne Bild weiter)', `${A6.ton.join(', ')}; ${z(A6.dur)} s (Video 9,1 s, Musik 40 s)`);
  check(/Musik ist dabei: m1/.test(h6) && s6.screen === 'stil' && /Musik ist dabei: m1/.test(s6.musik) && ok7 && B6 && B6.ton.length === 1 && /m2/.test(B6.ton[0]), 'I38 In Schritt 2 steht die Musik eines Liedes weiter mit Haken da, und eine andere ersetzt sie', `„${s6.musik}“ → ${B6 ? B6.ton.join(', ') : s6.screen}`);
  await p6.close();
}

check(!errors.length, 'keine Fehler in der Seite', errors.slice(0, 3).join(' | '));
E.meldungen = meld; E.sek = (Date.now() - t00) / 1000;
fs.writeFileSync(path.join(OUT, 'gesang-hoeren.json'), JSON.stringify({ rows, E }, null, 1));
await browser.close(); server.close();
console.log(`  (${Math.round(E.sek)} s; Werte in tools/smoke/out/gesang-hoeren.json)`);
if (fails.length) { console.error(`\nGesang hören: ${fails.length} Prüfung(en) nicht bestanden.`); process.exit(1); }
console.log('\nGesang hören: alle Prüfungen bestanden.');
