// Aus einem langen Video kurze Clips (docs/ABNAHME.md, V1 bis V11): die Seite der App in Chrome mit Handy-Maßen bekommt ein langes
// Video im Querformat (tools/quality/make_long.py), hört es durch, schlägt Stellen vor und macht zwei Clips daraus. Danach ein Video mit zwei Leuten (tools/quality/make_two.py).
// Aufruf: node tools/smoke/clips.mjs   (nur die zwei Leute: SP_NUR=zwei; vorher: python3 tools/prepare_assets.py). Ergebnis: tools/smoke/out/clips.json
import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { inRuhe } from './tippen.mjs';
import { glasIn, glasFehler } from './bedien-mass.mjs';


const ROOT = path.resolve(import.meta.dirname, '..', '..');
const DIRS = [path.join(ROOT, 'android/app/src/main/assets'), path.join(ROOT, 'android/model/src/main/assets')];
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', txt: 'text/plain', wasm: 'application/wasm', woff2: 'font/woff2', onnx: 'application/octet-stream', mp4: 'video/mp4', svg: 'image/svg+xml' };
const CHROME = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'].find(p => fs.existsSync(p));
const OUT = path.join(ROOT, 'tools/smoke/out'), DIR = path.join(OUT, 'eingaben');
const CSP = (fs.readFileSync(path.join(ROOT, 'android/app/src/main/java/de/schnittplatz/app/AssetServer.java'), 'utf8').match(/String CSP = "([^"]+)"/) || [])[1];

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
const fails = [], rows = [];
const check = (ok, what, info = '') => { console.log(`${ok ? 'OK  ' : 'FEHL'} ${what}${info ? ': ' + info : ''}`); rows.push({ ok: !!ok, what, info }); if (!ok) fails.push(what); };
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
console.log(`Chrome ${browser.version()}`);
const kurz = ms => new Promise(r => setTimeout(r, ms));
const until = async (page, fn, ms) => { const t = Date.now(); for (;;) { if (await page.evaluate(fn)) return true; if (Date.now() - t > ms) return false; await kurz(300); } };
const seite = async () => {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.6, isMobile: true, hasTouch: true });
  const page = inRuhe(await ctx.newPage()), errors = [];
  page.on('pageerror', e => errors.push(String(e && e.message || e)));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|csp-probe\.invalid/.test(m.text())) errors.push('console: ' + m.text().slice(0, 300)); });
  await page.addInitScript(() => {
    const T = (window.__t = { saves: {}, meldungen: [] });
    window.SPAppNative = { info: () => JSON.stringify({ version: 'test', build: 0, model: 'claude-sonnet-5-5', webview: 'chrome' }), hasKey: () => false, immersive() {}, openSettings() {}, keepScreenOn() {}, work() {},
      saveBegin: (name, mime) => { const id = 's' + Object.keys(T.saves).length; T.saves[id] = { name, mime, bytes: 0, done: null }; return id; }, saveChunk: (id, b64) => { T.saves[id].bytes += atob(b64).length; return true; },
      saveEnd: (id, ok) => { T.saves[id].done = ok; return ok ? 'Filme/Schnittplatz' : ''; }, shareLast: () => false, shareVideo: (t, n) => { T.geteilt = n; return true; }, claude: () => {}, claudeCancel: () => {}, askKey: () => {} };
  });
  await page.goto(`${base}/assets/www/index.html`);
  await page.waitForFunction(() => window.SP && window.SP.ready === true && window.SP.einfach, null, { timeout: 120000 });
  // Meldungen mitschreiben (einmal, nach dem einfachen Modus, der sie für sich umschreibt)
  await page.evaluate(() => { const SP = window.SP, o = SP.toast; SP.toast = (m, ...a) => { window.__t.meldungen.push(String(m)); return o(m, ...a); }; });
  return { ctx, page, errors };
};
const waehlen = async (page, file) => { const ch = page.waitForEvent('filechooser'); const start = page.locator('#ef-waehlen'); await ((await start.count()) ? start.first() : page.locator('#einfach button', { hasText: /Video wählen/ }).first()).tap(); await (await ch).setFiles(file); };
const t00 = Date.now(), F = path.join(ROOT, 'tools/smoke/out/lang.mp4'), W = {}; if (!fs.existsSync(F)) execFileSync('python3', [path.join(ROOT, 'tools/quality/make_long.py'), F], { stdio: 'inherit' });
const soll = JSON.parse(fs.readFileSync(F.replace('.mp4', '.json'), 'utf8')), { page, errors, ctx } = await seite(), wo = () => page.evaluate(() => window.SP.einfach.bildschirm()), warte = async (b, ms) => { const t = Date.now(); while (await wo() !== b) { if (Date.now() - t > ms) throw new Error(`Bildschirm „${b}“ kam nicht, da ist „${await wo()}“`); await kurz(150); } await kurz(350); }, bild = n => page.screenshot({ path: path.join(OUT, 'clips-' + n + '.png') }), glas = async n => { const g = await glasIn(page), f = glasFehler(g).filter(Boolean); if (f.length) fails.push('Glas ' + n), console.log('FEHL Glas auf „' + n + '“: ' + f); await bild(n); };
const tipp = s => page.locator(s).first().tap();
if (process.env.SP_NUR !== 'zwei') try {
  const t0 = Date.now(); await waehlen(page, F); await warte('lang', 20000); W.auf = Date.now() - t0; await kurz(900); await glas('lang');
  check(W.auf < 5000 && (await page.locator('.ef-oben').innerText()).includes('4 Minuten'), 'V1 Ein langes Video (ab 3 Minuten) steht sofort da, ohne dass es geladen wird, und die App fragt, ob Clips daraus werden', `${W.auf} ms`);
  await page.locator('#einfach button', { hasText: 'Bis 30 s' }).tap(); await tipp('#ef-suchen'); await warte('suche', 5000); await kurz(5000); await glas('suche');
  W.laeuft = await page.evaluate(() => window.SP.einfach.arbeit()); const t1 = Date.now(); await warte('stellen', 600000); W.suche = (Date.now() - t1) / 1000 + 5; await kurz(600);
  W.C = await page.evaluate(() => window.SP.einfach.stellen()); const trifft = c => soll.gut.some(([a, b]) => Math.min(b, c.b) - Math.max(a, c.a) > 0.7 * Math.min(b - a, c.b - c.a) && Math.abs(c.a - a) < 5), T3 = W.C.slice(0, 3).filter(trifft).length;
  check(T3 === 3, 'V2 Die drei ersten Vorschläge sind Stellen, die für sich stehen (Frage oder starke Aussage am Anfang), nicht das Gerede dazwischen', `${T3} von 3; ${W.C.map(c => `${c.a.toFixed(1)}–${c.b.toFixed(1)} ${c.thema} (${c.grund})`).join(' | ')}`);
  check(W.C.every(c => c.b - c.a >= 12 && c.b - c.a <= 30), 'V3 Kein Vorschlag ist länger als gewählt (hier höchstens 30 s)', W.C.map(c => (c.b - c.a).toFixed(0)).join(', ') + ' s');
  check(W.laeuft && W.laeuft.p > 0 && /durchgehört/.test(W.laeuft.text), 'V4 Durchhören läuft als Vorgang der App (Benachrichtigung, auch im Hintergrund)', `${W.suche.toFixed(0)} s für ${soll.dauer.toFixed(0)} s Video`);
  await tipp('.ef-stelle-t'); await kurz(1500); W.spielt = await page.evaluate(() => { const v = document.querySelector('#ef-lang-bild video'); return [v.currentTime, v.paused]; }); await glas('stellen');
  const vor = W.C[0]; await page.locator('.ef-stelle.auf [aria-label="Ende früher"]').tap(); await kurz(700); W.C2 = await page.evaluate(() => window.SP.einfach.stellen());
  check(Math.abs(W.spielt[0] - vor.a) < 3 && W.C2[0].b < vor.b - 0.3 && W.C2[0].a === vor.a, 'V5 Ein Tipp spielt die Stelle ab; Anfang und Ende lassen sich um einen Satz verschieben', `spielt bei ${W.spielt[0].toFixed(1)} s (Stelle ab ${vor.a.toFixed(1)}), Ende ${vor.b.toFixed(1)} → ${W.C2[0].b.toFixed(1)}`);
  await tipp('#ef-eigene'); await warte('eigene', 5000); await kurz(500); await glas('eigene'); await page.evaluate(() => { const i = document.getElementById('ef-eigene-r'); i.value = 60; i.dispatchEvent(new Event('input')); i.dispatchEvent(new Event('change')); }); await kurz(500); await tipp('#ef-eigene-ok'); await warte('stellen', 5000); W.C3 = await page.evaluate(() => window.SP.einfach.stellen());
  check(W.C3.length === W.C.length + 1 && Math.abs(W.C3.at(-1).a - 60) < 6 && W.C3.at(-1).an, 'V5 Eine eigene Stelle lässt sich dazunehmen', `ab ${W.C3.at(-1).a.toFixed(1)} s`);
  // zwei Clips: die ersten beiden, der Rest wird abgewählt
  for (let i = 2; i < W.C3.length; i++) if (W.C3[i].an) { await page.locator('.ef-stelle-an').nth(i).tap(); await kurz(200); }
  const knopf = await page.locator('#ef-clips').innerText(); await tipp('#ef-clips'); await warte('stil', 20000); await until(page, () => !window.SP.importing(), 60000); await kurz(1500); await glas('stil');
  // M6: Musik und ein Bild in Schritt 2 der Reihe. Sie gelten für jeden Clip, auch wenn man ihn später wieder öffnet
  const MUSIK = path.join(OUT, 'm6-musik.wav'), BILD = path.join(OUT, 'm6-bild.png');
  if (!fs.existsSync(MUSIK)) execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=frequency=262:duration=40', '-c:a', 'pcm_s16le', '-ar', '44100', MUSIK]);
  if (!fs.existsSync(BILD)) execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=720x900', '-frames:v', '1', BILD]);
  for (const [sel, datei] of [['#ef-musik', MUSIK], ['#ef-bilder', BILD]]) { const c = page.waitForEvent('filechooser'); await tipp(sel); await (await c).setFiles(datei); await kurz(300); await until(page, () => !window.SP.importing(), 60000); await kurz(700); if (sel === '#ef-bilder') { await warte('bilder', 8000); await tipp('#ef-bilder-ok'); await kurz(500); } }      // M14: Die Felder gehen von selbst auf
  W.dabei = await page.evaluate(() => ({ musik: document.getElementById('ef-musik').getAttribute('aria-label'), bilder: document.getElementById('ef-bilder').textContent.trim() }));
  // M13: Stichwort und Quelle gehören zum Bild, auch im zweiten Clip, der die Datei neu lädt
  await page.locator('#ef-bildnr .ef-bildnr-e').first().tap(); await kurz(500); await tipp('#ef-b-wort-1'); await page.keyboard.type('Fahrrad'); await tipp('#ef-b-quelle-1'); await page.keyboard.type('Reuters'); await page.keyboard.press('Enter'); await kurz(200); await tipp('#ef-bilder-ok'); await kurz(500);
  const t2 = Date.now(); await tipp('#ef-los'); await warte('arbeit', 8000); await kurz(1500); await bild('arbeit'); W.titel = await page.locator('#einfach h1').innerText(); await warte('serie', 3000000); W.rechnen = (Date.now() - t2) / 1000; await kurz(1200); await glas('serie');
  W.S = await page.evaluate(async () => { const o = []; for (const c of window.SP.einfach.serie()) { const v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(c.blob); await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = no; }); o.push({ w: v.videoWidth, h: v.videoHeight, dur: v.duration, name: c.name, woerter: c.woerter, musik: c.musik, bilder: c.bilder }); } return o; }); W.saves = await page.evaluate(() => Object.values(window.__t.saves));
  check(/^2 Clips machen/.test(knopf) && /^Clip 1 von 2/.test(W.titel) && W.S.length === 2 && W.S.every(c => c.w === 1080 && c.h === 1920 && c.dur > 8 && c.dur <= 30.5 && c.woerter > 10), 'V6 Aus einem Querformat werden in einem Rutsch zwei fertige Clips: hochkant 1080 × 1920, geschnitten, mit Untertiteln', W.S.map(c => `${c.dur.toFixed(1)} s, ${c.woerter} Wörter`).join('; ') + `; ${W.rechnen.toFixed(0)} s gerechnet`);
  check(W.saves.length === 2 && W.saves.every(s => s.done && s.bytes > 1e5) && W.saves[0].name !== W.saves[1].name, 'V7 Beide liegen von selbst in der Galerie, jeder mit eigenem Namen', W.saves.map(s => s.name).join(', '));
  check(/^Musik ist dabei: m6-musik\.wav/.test(W.dabei.musik) && W.dabei.bilder === 'Ein Bild' && W.S.length === 2 && W.S.every(c => c.musik === 'm6-musik.wav' && (c.bilder || []).join() === 'm6-bild.png'),
    'M6 Musik und Bilder aus Schritt 2 gelten für jeden Clip der Reihe (jeder Clip ist ein eigenes Projekt)', W.S.map((c, i) => `Clip ${i + 1}: Musik „${c.musik}“, Bilder: ${(c.bilder || []).join(', ') || 'keins'}`).join('; '));
  await page.locator('.ef-clip').nth(1).tap(); await kurz(600); await tipp('#ef-clip-aendern'); await warte('fertig', 60000); W.auf2 = await page.evaluate(() => { const SP = window.SP, P = SP.P; return { alt: !!document.querySelector('#ef-neu'), name: P.name, ganz: Object.keys(P.assets).every(id => P.assets[id].virtual || SP.A.has(id)), musik: !!(P.music && SP.A.has(P.music.asset) && P.music.vol > 0), bild: Object.entries(P.assets).some(([id, a]) => a.kind === 'image' && SP.A.has(id)), angaben: Object.values(P.assets).filter(a => a.kind === 'image').map(a => `${(a.keys || []).join()}: ${a.quelle}`).join() }; }); await tipp('#ef-teilen'); await kurz(500); W.geteilt = await page.evaluate(() => window.__t.geteilt);
  check(!W.auf2.alt && /Clip 2$/.test(W.auf2.name) && W.geteilt === W.saves[1].name, 'V8 Jeder Clip lässt sich wieder öffnen, ändern und teilen, ohne ihn neu zu rechnen', `${W.auf2.name}; geteilt: ${W.geteilt}`);
  check(W.auf2.angaben === 'Fahrrad: Reuters', 'M13 Stichwort und Quelle eines Bildes gelten für jeden Clip der Reihe', `im zweiten Clip „${W.auf2.angaben}“`);
  check(W.auf2.ganz && W.auf2.musik && W.auf2.bild, 'M6 Ein wieder geöffneter Clip hat seine Musik und sein Bild: Es fehlt keine Datei', JSON.stringify({ ganz: W.auf2.ganz, musik: W.auf2.musik, bild: W.auf2.bild }));
  await page.evaluate(() => window.__spApp.back()); await warte('serie', 5000);
} catch (e) { check(false, 'Der Lauf ging bis zum Ende', String(e && e.message || e)); await bild('fehler').catch(() => {}); }
check(!errors.length, 'keine Fehler auf der Seite', errors.join(' | ').slice(0, 600));
await ctx.close();
// Zwei Leute im Querformat: Der Ausschnitt folgt dem, der spricht. Hinter dem linken ist es rot, hinter dem rechten blau; die Folie ist grün, der eine allein steht vor Gelb
const F2 = path.join(ROOT, 'tools/smoke/out/zwei.mp4'); if (!fs.existsSync(F2)) execFileSync('python3', [path.join(ROOT, 'tools/quality/make_two.py'), F2], { stdio: 'inherit' });
const zw = JSON.parse(fs.readFileSync(F2.replace('.mp4', '.json'), 'utf8')), S2 = await seite();
try {
  const page = S2.page, wo = () => page.evaluate(() => window.SP.einfach.bildschirm()), warte = async (b, ms) => { const t = Date.now(); while (await wo() !== b) { if (Date.now() - t > ms) throw new Error(`Bildschirm „${b}“ kam nicht, da ist „${await wo()}“`); await kurz(150); } await kurz(350); };
  await waehlen(page, F2); await warte('stil', 30000); await until(page, () => !window.SP.importing(), 60000); await kurz(1000); await page.locator('#ef-los').first().tap(); await warte('fertig', 1200000); await kurz(800);
  // Aus dem fertigen Video: an jeder Stelle die Farbe hinter dem Kopf (oben links und rechts) und wo das Gesicht im Bild steht
  W.zwei = await page.evaluate(async Z => {
    const SP = window.SP, k = SP.P.takes[0], v = document.createElement('video'), c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }), o = []; v.muted = true; v.src = URL.createObjectURL(SP.exportState.res.blob); await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = no; }); c.width = 108; c.height = 192;
    const ort = s => { const q = SP.tlAt(k.id, s); return q.in ? q.t + 0.02 : null; };
    for (const [wer, a, b] of Z.orte) for (const q of [0.12, 0.35, 0.6, 0.85]) { const s = a + (b - a) * q, t = ort(s); if (t === null) continue; v.currentTime = t; await new Promise(ok => { v.onseeked = ok; }); x.drawImage(v, 0, 0, 108, 192); const d = x.getImageData(0, 0, 108, 192).data, m = (x0, x1, y0, y1) => { const r = [0, 0, 0]; let n = 0; for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { for (let e = 0; e < 3; e++) r[e] += d[(j * 108 + i) * 4 + e]; n++; } return r.map(w => Math.round(w / n)); }; let sx = 0, n = 0; for (let j = 20; j < 110; j++) for (let i = 0; i < 108; i++) { const p = (j * 108 + i) * 4; if (d[p] + d[p + 1] + d[p + 2] < 150) { sx += i; n++; } } o.push({ wer, s: +s.toFixed(2), t: +t.toFixed(2), l: m(2, 14, 22, 40), r: m(94, 106, 22, 40), haar: n > 60 ? +(sx / n / 108).toFixed(2) : null }); }
    return { o, blick: k.frame.blick, kept: k.kept };
  }, zw);
  const farbe = ([r, g, b]) => (b > r * 1.3 && b > g ? 'blau' : r > g * 1.6 ? 'rot' : g > r * 1.15 && g > b ? 'gruen' : r > b * 1.5 ? 'gelb' : '?'), soll2 = { l: 'rot', r: 'blau', allein: 'gelb' }, O = W.zwei.o, R = O.filter(q => q.wer === 'l' || q.wer === 'r'), richtig = R.filter(q => farbe(q.l) === soll2[q.wer] && farbe(q.r) === soll2[q.wer]);
  check(R.length >= 9 && richtig.length === R.length, 'V9 Zwei Personen im Querformat: Zu sehen ist die, die spricht', `${richtig.length} von ${R.length} Stellen${richtig.length < R.length ? ': ' + R.filter(q => !richtig.includes(q)).map(q => `${q.wer} bei ${q.s} s ${q.l}/${q.r}`).join(', ') : ''}`);
  const E = O.filter(q => q.wer !== 'folie'); check(E.length >= 11 && E.every(q => q.haar !== null && q.haar > 0.34 && q.haar < 0.66), 'V10 Der Kopf bleibt in der Bildmitte, auch wenn jemand umhergeht', E.map(q => q.haar).join(' '));
  check((W.zwei.blick || []).some(q => q[1] < 0 && Math.abs(q[0] - zw.schnitte[0]) < 0.3) && (W.zwei.blick || []).some(q => q[1] >= 0 && Math.abs(q[0] - zw.schnitte[1]) < 0.3), 'V11 Ohne Gesicht (Folie) ist das ganze Bild zu sehen, gewechselt wird mit dem Schnitt der Aufnahme', JSON.stringify((W.zwei.blick || []).filter((q, i, L) => !i || q[1] < 0 || L[i - 1][1] < 0)));
  await page.screenshot({ path: path.join(OUT, 'clips-zwei.png') });
} catch (e) { check(false, 'Zwei Personen: Der Lauf ging bis zum Ende', String(e && e.message || e)); }
check(!S2.errors.length, 'keine Fehler auf der Seite (zwei Personen)', S2.errors.join(' | ').slice(0, 600));
fs.writeFileSync(path.join(OUT, 'clips.json'), JSON.stringify({ rows, W }, null, 1)); await S2.ctx.close(); await browser.close(); server.close();
console.log(`  (${((Date.now() - t00) / 1000).toFixed(0)} s; Werte in tools/smoke/out/clips.json)`); console.log(fails.length ? `\nClips: ${fails.length} Prüfung(en) nicht bestanden.` : '\nClips: alle Prüfungen bestanden.'); process.exit(fails.length ? 1 : 0);
