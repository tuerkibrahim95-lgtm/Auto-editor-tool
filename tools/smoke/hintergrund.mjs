// Misst das Arbeiten im Hintergrund und das Laden (docs/ABNAHME.md, G2 bis G5, L1 bis L3): die Seite der App in Chrome
// mit Handy-Maßen. Ein echtes Handy lässt sich hier nicht sperren; nachgestellt wird, was eine verdeckte Seite erlebt:
//   – kein Bildtakt mehr (requestAnimationFrame kommt nicht),
//   – Zeitgeber frühestens zur nächsten vollen Sekunde (so bremst Chrome verdeckte Seiten),
//   – document.visibilityState „hidden“ samt Ereignis.
// Das ist der schlechteste Fall. In der App hält MainActivity die Ansicht während der Arbeit sichtbar (G1, am Handy: H8).
//   G2  einfacher Weg, nach „Los geht’s“ verdeckt: läuft bis zum fertigen Video, gleiches Ergebnis wie sichtbar,
//       höchstens 25 % langsamer (oder 20 s)
//   G3  die App erfährt Beginn, Fortschritt und Ende; am Ende „Dein Clip ist fertig“
//   G4  zurück im Vordergrund: Bildschirm „fertig“, Video da, nichts neu geladen
//   G5  Abbrechen und Fehler beenden die Meldung an die App
//   G7  am gesperrten Handy fertig geworden (die App hält die Ansicht dabei sichtbar): Der Clip liegt schon in der Galerie, und er
//       läuft erst los, wenn die App wieder vorn ist; zweimal „Clip sichern“ legt ihn nicht zweimal ab
//   L1  Laden liest höchstens das Doppelte des Tons aus der Datei
//   L2  Laden bei verdeckter Seite dauert höchstens 50 % länger als sichtbar (oder 2 s)
//   L3  „Los geht’s“ ist sofort tippbar, auch wenn das Video noch gelesen wird
//   L4  mehrere Decoder nebeneinander liefern denselben Ton wie einer nach dem anderen (kein Loch, Abstand mindestens 60 dB)
//   P1  die App behält Kopien der Videos nur für die letzten drei Projekte
//   K1 bis K6  Korrekturen nach dem ersten Testclip vom Handy: Untertitel unter dem Gesicht, Bild am Motiv gemessen (K3 seit B4 bis B16 mit Mitten),
//       eindeutige Erkennungsfehler berichtigt, kein Titel, der nur den ersten Satz wiederholt
// Aufruf: node tools/smoke/hintergrund.mjs   (vorher: python3 tools/prepare_assets.py)
// Ergebnis: tools/smoke/out/hintergrund.json
import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { inRuhe } from './tippen.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const DIRS = [path.join(ROOT, 'android/app/src/main/assets'), path.join(ROOT, 'android/model/src/main/assets')];
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', txt: 'text/plain', wasm: 'application/wasm', woff2: 'font/woff2', onnx: 'application/octet-stream', mp4: 'video/mp4', svg: 'image/svg+xml' };
const CHROME = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'].find(p => fs.existsSync(p));
const OUT = path.join(ROOT, 'tools/smoke/out');
fs.mkdirSync(OUT, { recursive: true });
const CSP = (fs.readFileSync(path.join(ROOT, 'android/app/src/main/java/de/schnittplatz/app/AssetServer.java'), 'utf8').match(/String CSP = "([^"]+)"/) || [])[1];
if (!CSP) { console.error('CSP in AssetServer.java nicht gefunden.'); process.exit(1); }

// Vergleichsaufnahme A mit einem Versprecher (wie tools/smoke/bedienung.mjs): Die Automatik hat etwas zu schneiden
const VIDEO = path.join(OUT, 'versprecher.mp4');
{
  const A = path.join(ROOT, 'tools/quality/referenz/sprache.mp4'), teile = [[0, 4.77], [2.44, 2.74], [2.44, 2.74], [2.7, null]];
  const f = teile.map(([a, b], i) => `[0:v]trim=start=${a}${b ? ':end=' + b : ''},setpts=PTS-STARTPTS[v${i}];[0:a]atrim=start=${a}${b ? ':end=' + b : ''},asetpts=PTS-STARTPTS[a${i}]`).join(';')
    + ';' + teile.map((_, i) => `[v${i}][a${i}]`).join('') + `concat=n=${teile.length}:v=1:a=1[v][a]`;
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', A, '-filter_complex', f, '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', '30', '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', VIDEO]);
}
// Zum Laden: zwei Minuten, Bild und Ton im Sekundentakt abwechselnd wie in einer Handy-Aufnahme (-chunk_duration).
// Das Rauschen im Ton hat einen festen Anfangswert (seed), und der Kodierer darf Rauschen nicht selbst ersetzen
// (-aac_pns 0). Sonst würfelt der Decoder solche Stellen, und zwei Decoder würfeln verschieden: L4 verlangt dann zu
// Unrecht Gleichheit. So scheiterte Lauf 33 (Abweichung 53 dB unter dem Ton), nachdem derselbe Code in Lauf 32 und am
// Rechner bestanden hatte; mit zufälligem Rauschen trat das in vier von sechs Versuchen auf (docs/ABNAHME.md).
const LANG = path.join(OUT, 'laden-2min.mp4');
execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=1280x720:r=30,noise=alls=12:allf=t', '-f', 'lavfi', '-i', 'sine=f=220:r=48000,volume=0.3', '-f', 'lavfi', '-i', 'anoisesrc=r=48000:a=0.05:seed=7',
  '-filter_complex', '[1:a][2:a]amix=2,pan=stereo|c0=c0|c1=c0[a]', '-map', '0:v', '-map', '[a]', '-t', '120', '-c:v', 'libx264', '-preset', 'ultrafast', '-b:v', '6M', '-minrate', '6M', '-maxrate', '6M', '-bufsize', '12M',
  '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-aac_pns', '0', '-chunk_duration', '1000000', LANG]);
const tonBytes = (() => { const o = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'packet=size', '-of', 'csv=p=0', LANG], { encoding: 'utf8', maxBuffer: 1 << 26 }); return o.split('\n').reduce((n, l) => n + (parseInt(l, 10) || 0), 0); })();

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

// Eine frische Seite wie beim ersten Öffnen der App, mit der App-Brücke als Attrappe und dem Schalter „verdeckt“
// merk: was der einfache Weg sich gemerkt haben soll (zum Beispiel { regie: 'an' }); ohne Angabe wie beim ersten Öffnen
const seite = async (merk = null) => {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.6, isMobile: true, hasTouch: true });
  const page = inRuhe(await ctx.newPage()), errors = [];
  page.on('pageerror', e => errors.push(String(e && e.message || e)));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|csp-probe\.invalid/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.addInitScript(() => {
    const T = (window.__t = { saves: {}, work: [], screen: [], t0: performance.now() });
    window.SPAppNative = {
      info: () => JSON.stringify({ version: 'test', build: 0, model: 'claude-sonnet-5-5', webview: 'chrome' }), hasKey: () => false, immersive() {}, openSettings() {},
      keepScreenOn: on => { T.screen.push({ t: performance.now(), on: !!on }); },
      work: s => { T.work.push({ t: performance.now(), ...JSON.parse(s) }); },
      saveBegin: (name, mime) => { const id = 's' + Object.keys(T.saves).length; T.saves[id] = { name, mime, bytes: 0, done: null }; return id; },
      saveChunk: (id, b64) => { T.saves[id].bytes += atob(b64).length; return true; },
      saveEnd: (id, ok) => { T.saves[id].done = ok; return ok ? 'Filme/Schnittplatz' : ''; },
      shareLast: () => false, claude: () => {}, claudeCancel: () => {}, askKey: () => {}
    };
    // Was liest die Seite aus großen Dateien? (für L1)
    // bremse: so viele Millisekunden wartet jedes Lesen zusätzlich (für L3: ein Video, das spürbar lange lädt)
    const M = (window.__lese = { n: 0, bytes: 0, bremse: 0 }), warte = window.setTimeout.bind(window);
    const sl = Blob.prototype.slice, ab = Blob.prototype.arrayBuffer;
    Blob.prototype.slice = function (...a) { const b = sl.apply(this, a); if (this.size > 5e6 || this.__teil) b.__teil = true; return b; };
    Blob.prototype.arrayBuffer = function () { const gross = this.__teil || this.size > 5e6; if (gross) { M.n++; M.bytes += this.size; } const p = ab.call(this); return gross && M.bremse ? p.then(x => new Promise(r => warte(() => r(x), M.bremse))) : p; };
    // Verdeckt wie am gesperrten Handy: kein Bildtakt, Zeitgeber frühestens zur nächsten vollen Sekunde
    const H = { an: false, raf: 0, timer: 0 }, rAF = window.requestAnimationFrame.bind(window), cAF = window.cancelAnimationFrame.bind(window), sT = window.setTimeout.bind(window), sI = window.setInterval.bind(window);
    let vis = 'visible', rid = 1e9; const wartend = new Map();
    Object.defineProperty(document, 'visibilityState', { get: () => vis, configurable: true });
    Object.defineProperty(document, 'hidden', { get: () => vis === 'hidden', configurable: true });
    window.requestAnimationFrame = fn => { if (!H.an) return rAF(fn); const id = ++rid; wartend.set(id, fn); H.raf++; return id; };
    window.cancelAnimationFrame = id => { if (!wartend.delete(id)) cAF(id); };
    window.setTimeout = (fn, ms, ...a) => { if (!H.an) return sT(fn, ms, ...a); H.timer++; const now = performance.now(), due = Math.ceil((now + (+ms || 0)) / 1000) * 1000; return sT(fn, Math.max(1, due - now), ...a); };
    window.setInterval = (fn, ms, ...a) => sI(fn, H.an ? Math.max(1000, +ms || 0) : ms, ...a);
    window.__hg = { H, set(on) { H.an = !!on; vis = on ? 'hidden' : 'visible'; document.dispatchEvent(new Event('visibilitychange')); if (!on) { const l = [...wartend.values()]; wartend.clear(); for (const f of l) rAF(f); } } };
  });
  if (merk) await page.addInitScript(m => { try { if (!localStorage.getItem('sp-einfach')) localStorage.setItem('sp-einfach', JSON.stringify(m)); } catch (e) { /* ohne Speicher */ } }, merk);
  await page.goto(`${base}/assets/www/index.html`);
  await page.waitForFunction(() => window.SP && window.SP.ready === true, null, { timeout: 120000 });
  await page.waitForFunction(() => !(window.SP.importing && window.SP.importing()), null, { timeout: 120000 });
  return { ctx, page, errors };
};
const until = async (page, fn, ms, what) => { const t = Date.now(); for (;;) { if (await page.evaluate(fn)) return true; if (Date.now() - t > ms) { console.log(`     (Zeit abgelaufen: ${what})`); return false; } await new Promise(r => setTimeout(r, 250)); } };
const waehlen = async (page, file) => { const chooser = page.waitForEvent('filechooser'); await page.locator('#ef-waehlen').first().tap(); await (await chooser).setFiles(file); };
const stand = page => page.evaluate(() => {
  const SP = window.SP, E = SP.exportState, R = E.res && E.res.report;
  return { screen: SP.einfach.bildschirm(), kept: SP.P.takes.map(k => k.kept.map(r => [+r[0].toFixed(3), +r[1].toFixed(3)])), frames: SP.tl.frames, woerter: Object.values(SP.P.words || {}).reduce((n, w) => n + w.length, 0), karten: SP.cards().length,
    unten: (() => { const f = SP.canvasSize(SP.P), cv = document.createElement('canvas').getContext('2d'); let o = 1, u = 0; for (const c of SP.cards()) { const b = SP.capBox(cv, c, f.w, f.h); o = Math.min(o, b.y / f.h); u = Math.max(u, (b.y + b.h) / f.h); } return { oben: +o.toFixed(3), unten: +u.toFixed(3), y: SP.P.captions.y }; })(),
    video: R ? { w: R.w, h: R.h, frames: R.frames, dur: +R.dur.toFixed(3), size: E.res.blob.size, hw: R.hw || '' } : null, pruefung: E.res ? (E.res.check || []).filter(c => !c.ok).map(c => c.text) : ['kein Video'], work: window.__t.work, bildschirmAn: window.__t.screen, hg: { ...window.__hg.H }, url: E.url || '' };
});

/* ---------- L1, L2: Laden ---------- */
const laden = async verdeckt => {
  const { ctx, page, errors } = await seite();
  await page.evaluate(n => { const T = (window.__lade = { id: '', t0: 0, t1: 0 }); window.SP.on('import', e => { if (e.name === n && !T.id) { T.id = e.id; T.t0 = performance.now(); } if (e.id === T.id && e.done) T.t1 = performance.now(); }); window.__lese.n = 0; window.__lese.bytes = 0; }, path.basename(LANG));
  if (verdeckt) await page.evaluate(() => { window.__hgBald = () => window.__hg.set(true); window.SP.on('import', e => { if (window.__hgBald && !e.done) { const f = window.__hgBald; window.__hgBald = null; f(); } }); });   // mit dem ersten Schritt des Ladens
  await waehlen(page, LANG);
  const ok = await until(page, () => window.__lade.t1 > 0, 600000, 'Laden');
  const r = await page.evaluate(() => { const A = window.SP.A.get(window.__lade.id); return { sek: (window.__lade.t1 - window.__lade.t0) / 1000, lese: { ...window.__lese }, ton: A && A.audio ? A.audio.duration : 0, env: !!(A && A.env) }; });
  // L4: derselbe Ton mit einem Decoder und mit vieren nebeneinander, Probe für Probe verglichen
  let gleich = null;
  if (!verdeckt && ok) gleich = await page.evaluate(async () => {
    const SP = window.SP, A = SP.A.get(window.__lade.id), T = A.dm.audio;
    for (let last = -1, still = 0; still < 4; ) { const n = (A.thumbs || []).length; if (n === last) still++; else { still = 0; last = n; } await new Promise(r => setTimeout(r, 500)); }   // erst Ruhe: Vorschaubilder fertig
    const lauf = async k => { const t = performance.now(), b = await SP.decodeAudioTrack(A.file, T, { teile: k }); return { ms: performance.now() - t, b }; };
    const e = await lauf(1), v = await lauf(4), a = e.b.getChannelData(0), b = v.b.getChannelData(0);
    let max = 0, sum = 0, ref = 0, loch = 0, lang = 0;
    for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - (b[i] || 0)); if (d > max) max = d; sum += d * d; ref += a[i] * a[i]; if (b[i] === 0 && a[i] !== 0) { if (++lang === 64) loch++; } else lang = 0; }
    return { n: T.n, len: [a.length, b.length], max, db: ref ? 10 * Math.log10((sum || 1e-30) / ref) : 0, loch, ms1: e.ms, ms4: v.ms };
  });
  await ctx.close();
  return { ok, ...r, gleich, errors };
};
const l1 = await laden(false), l2 = await laden(true);
const lim = Math.max(l1.sek * 1.5, l1.sek + 2);
check(l1.ok && l1.ton > 119 && l1.env, 'Laden sichtbar: zwei Minuten Video mit Ton gelesen und ausgewertet', `${l1.sek.toFixed(1)} s`);
check(l1.lese.bytes <= tonBytes * 2 + 4e6, 'L1 Laden liest höchstens das Doppelte des Tons aus der Datei', `${(l1.lese.bytes / 1e6).toFixed(1)} MB gelesen, Ton ${(tonBytes / 1e6).toFixed(1)} MB, Datei ${(fs.statSync(LANG).size / 1e6).toFixed(0)} MB, ${l1.lese.n} Stücke`);
check(l2.ok && l2.ton > 119 && l2.env && l2.sek <= lim, 'L2 Laden bei verdeckter Seite höchstens 50 % länger (oder 2 s)', `${l2.sek.toFixed(1)} s verdeckt, ${l1.sek.toFixed(1)} s sichtbar, Grenze ${lim.toFixed(1)} s`);
{ const g = l1.gleich || {}; check(!!l1.gleich && g.len[0] === g.len[1] && g.loch === 0 && g.db <= -60, 'L4 vier Decoder nebeneinander liefern denselben Ton wie einer nach dem anderen', l1.gleich ? `größte Abweichung ${g.max.toExponential(1)}, Abstand ${g.db.toFixed(0)} dB, ${g.loch} Löcher, ${g.n} Tonstücke; einer ${(g.ms1 / 1000).toFixed(2)} s, vier ${(g.ms4 / 1000).toFixed(2)} s` : 'nicht gemessen'); }
check(!l1.errors.length && !l2.errors.length, 'Laden ohne Fehler der Seite', [...l1.errors, ...l2.errors].slice(0, 3).join(' | '));

/* ---------- K3 bis K6: Korrekturen nach dem ersten Testclip (reine Funktionen der Seite) ---------- */
{
  const { ctx, page } = await seite();
  const k = await page.evaluate(() => {
    const SP = window.SP;
    // Bilder für die Messung: Motiv in der Mitte (dunkel oder hell) vor einer Wand (hell oder mittel)
    const bild = (motiv, wand) => { const c = document.createElement('canvas'); c.width = 54; c.height = 96; const g = c.getContext('2d'); g.fillStyle = `rgb(${wand},${wand},${wand})`; g.fillRect(0, 0, 54, 96); g.fillStyle = `rgb(${motiv},${Math.round(motiv * 0.8)},${Math.round(motiv * 0.65)})`; g.fillRect(14, 24, 26, 44); g.fillStyle = 'rgb(12,12,12)'; g.fillRect(14, 60, 26, 12); return { c }; };
    const mess = (motiv, wand) => SP.autoCorr({ id: 'k', thumbs: Array.from({ length: 6 }, () => bild(motiv, wand)), subject: { x: 0.5, y: 0.45, conf: 0.9 } });
    const W = window.SP_WORTSCHUTZ([{ t: 'negerianischen' }, { t: 'Negerianer,' }, { t: 'Nigeria' }, { t: 'Kater' }]).map(w => w.t);
    return { schatten: mess(55, 215), hell: mess(175, 215), wort: W,
      titel: [SP.autoTitle('Fragen wir einfach mal jetzt, was Gismur davon haltet.', 'Was sagt ihr?'), SP.autoTitle('Heute zeige ich euch drei Fehler, die fast jeder macht.', ''), SP.autoTitle('Das ist mein Kater.', ''), SP.autoTitle('Hallo und herzlich willkommen zurück.', 'Heute zeige ich dir drei Tricks für bessere Videos.'), SP.autoTitle('Hallo und herzlich willkommen zurück.', 'Heute zeige ich dir, wie du aus einem langen Video einen kurzen Clip machst.')] };
  });
  // Seit Belichtung und Kontrast (B4 bis B16, app/belichtung.js) hebt die Automatik das Gesicht mit den Mitten statt mit den Tiefen;
  // ein Motiv im Zielbereich (Haut 0,52 bis 0,64) bleibt, wie es ist. Die Messbilder haben weder Schwarz noch Weiß (dunkelste Stelle 0,05,
  // Wand 0,84): Sie sind flau und bekommen beide dieselbe Belichtung; über die Mitten entscheidet das Gesicht.
  check(k.schatten && k.schatten.mt >= 0.3 && k.schatten.sh === 0 && k.schatten.exp > 0 && k.hell && k.hell.mt === 0 && k.hell.sh === 0 && k.hell.exp === k.schatten.exp, 'K3 Motiv im Schatten vor heller Wand wird aufgehellt (Mitten), ein richtig helles Motiv nicht', `Schatten: Mitten ${k.schatten.mt}, Belichtung ${k.schatten.exp}; hell: Mitten ${k.hell.mt}, Belichtung ${k.hell.exp}`);
  check(k.wort.join(' ') === 'nigerianischen Nigerianer, Nigeria Kater', 'K5 eindeutige Erkennungsfehler werden berichtigt, alles andere bleibt', k.wort.join(' '));
  check(k.titel[0] === '' && k.titel[1] === 'Drei Fehler, die fast jeder macht' && k.titel[2] === 'Das ist mein Kater' && k.titel[3] === 'Drei Tricks für bessere Videos' && k.titel[4] === '', 'K6 kein Titel, der nur den ersten Satz wiederholt; eine Begrüßung ist kein Titel; ein gekürzter oder kurzer Titel bleibt', JSON.stringify(k.titel));
  // F1, F3: Bewegung beim Bildschirmwechsel, Tastimpuls nur zu Auswahl und Hauptknopf
  const b = await page.evaluate(() => {
    const root = document.getElementById('einfach'), s = () => root.querySelector('.ef-s'), rolle = () => root.querySelector('.ef-rolle'), tipps = [];      // der Inhalt blendet ein, Bild und Glas bleiben stehen (Z4)
    window.SPAppNative = Object.assign(window.SPAppNative || {}, { haptic: a => tipps.push(a) });
    const name = () => getComputedStyle(rolle()).animationName + (s().classList.contains('ef-zur') ? ' zurück' : '');
    const start = !!root.querySelector('#ef-karte'); if (!start) return { start };
    root.querySelector('#ef-karte').click(); const vor = name(), dauer = parseFloat(getComputedStyle(rolle()).animationDuration);
    root.querySelector('.ef-kopf.zurueck .ef-ib').click(); const zur = name();
    const knopf = attr => { const t = document.createElement('button'); if (attr) t.setAttribute(attr, 'false'); root.append(t); t.click(); t.remove(); };
    knopf('aria-pressed'); knopf('');
    return { start, vor, zur, dauer, tipps };
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const ruhig = await page.evaluate(() => { const root = document.getElementById('einfach'); root.querySelector('#ef-karte').click(); const n = getComputedStyle(root.querySelector('.ef-rolle')).animationName; root.querySelector('.ef-kopf.zurueck .ef-ib').click(); return n; });
  await page.emulateMedia({ reducedMotion: null });
  check(b.start && b.vor === 'ef-rein' && b.zur === 'ef-rein-z zurück' && b.dauer <= 0.2 && ruhig === 'none', 'F1 ein neuer Bildschirm blendet ein (vor und zurück), höchstens 200 ms; bei „Bewegung reduzieren“ nicht', JSON.stringify({ ...b, ruhig }));
  check(b.start && b.tipps.join(',') === 'tipp', 'F3 Tastimpuls zu einer Auswahl, nicht zu jedem Knopf', JSON.stringify(b.tipps));
  await ctx.close();
}

/* ---------- N6: Eine Berichtigung übersteht das erneute Schneiden (Stilwechsel): Die Automatik hört nur zu, wo noch keine Wörter sind ---------- */
{
  const { ctx, page, errors } = await seite();
  const w = await page.evaluate(async () => {
    const SP = window.SP; await SP.loadDemo(); for (let i = 0; i < 100 && (SP.importing() || !SP.P.takes.length); i++) await SP.sleep(100);
    const lauf = stil => SP.auto.start({ style: stil, menge: 'normal', caps: true, export: false, mode: 'sprache' });
    const r1 = await lauf('kino'); const z = SP.cards()[2] || SP.cards()[0]; if (!z) return { karten: 0 };
    const asset = z.words[0].seg.asset, ids = z.words.map(x => x.w.i), alt = z.words.map(x => x.w.t).join(' '), tok = alt.split(' '); tok[0] = 'Prüfwort';
    SP.retext(asset, ids, tok.join(' '));
    const r2 = await lauf('tiktok');
    return { karten: SP.cards().length, alt, text: SP.cards().map(c => c.words.map(x => x.w.t).join(' ')).join(' '), r1: !!r1, r2: !!r2, look: SP.P.look && SP.P.look.id };
  });
  const m = await page.evaluate(() => { const T = window.SP_SCHREIBWEISEN, vor = T.liste().length; T.merken('Gismur', 'Gizmo'); const a = window.SP_WORTSCHUTZ([{ s: 0, e: 1, t: '„gismur!“' }, { s: 1, e: 2, t: 'Gismurs' }]).map(x => x.t).join(' '); T.merken('Gizmo', 'Gismo'); const l = T.liste().map(x => x.von + '>' + x.zu).join(','); T.merken('Gismo', 'Gizmo'); const l2 = T.liste().map(x => x.von + '>' + x.zu).join(','); T.vergessen('Gismo'); T.vergessen('Gismur'); return { a, l, l2, leer: T.liste().length === vor }; });
  check(m.a === '„Gizmo!“ Gismurs' && m.l2 === 'Gismo>Gizmo,Gismur>Gizmo' && m.leer, 'N5 gemerkte Schreibweise: ganzes Wort ohne Satzzeichen, Groß und Klein gleich; die Gegenrichtung hebt eine alte Regel auf', `${m.a} · ${m.l} · ${m.l2}`);
  check(w.karten > 0 && w.r1 && w.r2 && w.text.includes('Prüfwort') && !errors.length, 'N6 eine Berichtigung übersteht den Stilwechsel (die Automatik schneidet neu, schreibt aber nicht neu mit)', `„${w.alt || ''}“ → steht nach dem zweiten Lauf noch berichtigt da` + (errors.length ? ' · Fehler: ' + errors.slice(0, 2).join(' | ') : ''));
  await ctx.close();
}

/* ---------- L5 bis L7: Das Laden bleibt sichtbar und heil, wenn man währenddessen die Ansicht wechselt ---------- */
{
  const { ctx, page, errors } = await seite();
  await page.evaluate(() => { window.__lese.bremse = 600; });          // das Lesen dauert so lange genug für alle Wechsel
  await waehlen(page, LANG);
  await until(page, () => window.SP.einfach.bildschirm() === 'stil', 10000, 'Stil');
  const lage = () => page.evaluate(() => { const los = document.getElementById('ef-los'); return { b: window.SP.einfach.bildschirm(), an: window.SP.einfach.an(), laedt: !!window.SP.importing() || window.SP.einfach.laedt(), n: window.__lese.n, titel: (document.querySelector('#einfach .ef-mittel-t') || {}).textContent || '', weiter: (document.getElementById('ef-weiter') || {}).textContent || '', takes: window.SP.P.takes.length, los: !!los && !los.disabled, projekt: window.SP.P.id }; });
  const kurz = ms => new Promise(r => setTimeout(r, ms)), zurueck = () => page.locator('#einfach .ef-kopf.zurueck .ef-ib').first().tap(), L = {};
  // zum Start zurück: Das ladende Video steht dort und führt wieder zum Stil
  await zurueck(); await kurz(300); L.start = await lage();
  // in die Profi-Werkzeuge, dort den Bereich wechseln, zurück in den einfachen Modus: wieder „Stil“ mit dem Ladefortschritt
  await page.locator('#ef-profi').first().tap(); await page.evaluate(() => { window.SP.showTab('material'); window.SP.showTab('auto'); }); await kurz(600); L.profi = await lage();
  await page.locator('#b-einfach').first().tap(); await kurz(300); L.wieder = await lage();
  await zurueck(); await kurz(300); L.start2 = await lage();
  await page.locator('#ef-weiter').first().tap(); await kurz(300); L.stil2 = await lage();
  // noch einmal dasselbe Video wählen, während das erste gelesen wird: ein neues Projekt mit einem Video, nicht zwei in einem
  await zurueck(); await kurz(200); L.vorZweit = await lage();
  await waehlen(page, LANG); await until(page, () => window.SP.einfach.bildschirm() === 'stil', 3000, 'zweites Video'); await kurz(200); L.zweit = await lage();
  const geladen = await until(page, () => !window.SP.importing() && window.SP.P.takes.length >= 1, 180000, 'geladen'); await kurz(500); L.ende = await lage();
  const gel = t => /wird geladen/.test(t);
  check(L.wieder.b === 'stil' && gel(L.wieder.titel) && L.wieder.laedt && L.profi.n > L.start.n && geladen && /^Dein Video, \d+:\d\d/.test(L.ende.titel) && L.ende.los && !errors.length, 'L5 Wechsel in die Profi-Werkzeuge und zurück, während das Video gelesen wird: Das Lesen läuft weiter, der einfache Modus zeigt wieder den Ladefortschritt', `zurück: „${L.wieder.titel}“, gelesen ${L.start.n} → ${L.profi.n} Stücke, am Ende „${L.ende.titel}“` + (errors.length ? ' · Fehler: ' + errors.slice(0, 2).join(' | ') : ''));
  check(L.start.b === 'start' && gel(L.start.weiter) && gel(L.start2.weiter) && L.stil2.b === 'stil' && gel(L.stil2.titel), 'L6 am Start steht das ladende Video und führt zurück zum Stil', `„${L.start2.weiter}“`);
  check(L.vorZweit.laedt && L.zweit.b === 'stil' && L.zweit.projekt !== L.vorZweit.projekt && L.ende.takes === 1, 'L7 ein weiteres Video während des Ladens ist ein neues Projekt mit einem Video', `Videos im Projekt: ${L.ende.takes}`);
  // L8: Wer nur auswählt und die App verlässt, sieht in der Benachrichtigung das Lesen in Prozent und am Ende „geladen“
  await until(page, () => { const w = window.__t.work; return w.length > 0 && !w[w.length - 1].on; }, 15000, 'Meldung nach dem Laden');
  const W = await page.evaluate(() => window.__t.work), anW = W.filter(x => x.on), ausW = W.filter(x => !x.on), letzte = W[W.length - 1] || {};
  check(anW.length >= 2 && anW.every(x => /^Video wird gelesen/.test(x.text) && x.p === -1) && anW.some(x => /\d+ %$/.test(x.text)) && ausW.length >= 1 && letzte.title === 'Dein Video ist geladen', 'L8 die Benachrichtigung zeigt das Lesen in Prozent und meldet am Ende „Dein Video ist geladen“', `${anW.length} Meldungen, zuletzt „${(anW[anW.length - 1] || {}).text || ''}“, dann „${letzte.title || ''}“`);
  if (fails.length) console.log('     ' + JSON.stringify(L));
  await ctx.close();
}

/* ---------- A1 bis A6: Studio-Look – jede Szene für sich gemessen (web/app/studio.js) ---------- */
{
  const ff = (name, quelle, filter, dauer) => { const f = path.join(OUT, name); execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', quelle, ...(filter ? ['-vf', filter] : []), '-t', String(dauer), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', '30', '-g', '30', f]); return f; };
  const BILD = 'testsrc2=s=640x360:r=30';
  // drei Szenen: dunkel und blass bis 4,2 s; hell bis 7,9 s; danach dunkler und blaustichig. Harte Schnitte, nicht auf dem Raster der Vorschaubilder.
  // Die dritte Szene ist seit B4 bis B16 auch dunkler: Nur blaustichig brauchte sie dieselbe Korrektur wie die helle (beide richtig belichtet,
  // den Stich erkennt der Weißabgleich in diesem Testbild nicht) und galt nach A2 mit ihr als eine Szene.
  const DREI = ff('szenen-drei.mp4', BILD, "eq=brightness='if(lt(n,126),-0.28,if(lt(n,237),0.10,-0.12))':saturation='if(lt(n,126),0.7,1)':gamma_b='if(gte(n,237),1.6,1)':eval=frame", 12);       // Bild 126 = 4,2 s, Bild 237 = 7,9 s
  const RAMPE = ff('szenen-rampe.mp4', BILD, "eq=brightness='-0.28+0.4*t/10':eval=frame", 10);        // langsam heller: kein Schnitt
  const SPRUNG = ff('szenen-sprung.mp4', BILD, "select='lt(t,5)+gte(t,20)',setpts=N/30/TB", 10);          // Sprung im selben Licht: kein anderer Look nötig
  const BLITZ = ff('szenen-blitz.mp4', BILD, "eq=brightness='if(between(n,150,152),0.6,0)':eval=frame", 10);  // drei helle Bilder: keine Szene
  const { ctx, page, errors } = await seite();
  const lade = async datei => {
    if (await page.evaluate(() => window.SP.einfach.bildschirm() !== 'start')) { await page.locator('#einfach .ef-kopf.zurueck .ef-ib').first().tap(); await new Promise(r => setTimeout(r, 300)); }
    await waehlen(page, datei);
    await until(page, () => !window.SP.importing() && window.SP.P.takes.length === 1, 60000, 'geladen');
    // die Vorschaubilder kommen nach dem Laden: warten, bis ihre Zahl steht
    await page.evaluate(async () => { const A = window.SP.A.get(window.SP.P.takes[0].asset); let n = -1, gleich = 0; for (let i = 0; i < 80 && gleich < 5; i++) { await window.SP.sleep(250); const m = (A.thumbs || []).length; gleich = m >= 4 && m === n ? gleich + 1 : 0; n = m; } });
  };
  const miss = () => page.evaluate(async () => { const SP = window.SP, A = SP.A.get(SP.P.takes[0].asset), sz = await window.SP_STUDIO.messen(A); return { sz, z: window.SP_STUDIO.messen.zuletzt, thumbs: A.thumbs.length, dur: A.dur }; });
  await lade(DREI);
  const d = await miss(), c = (d.sz && d.sz.cuts) || [];
  const imBild = (t, soll) => t >= soll - 0.002 && t <= soll + 0.0345;          // die gefundene Stelle liegt im ersten Bild der neuen Szene
  check(c.length === 2 && imBild(c[0].t, 4.2) && imBild(c[1].t, 7.9), 'A1 harte Schnitte mit anderem Licht werden auf ein Bild genau gefunden', `${c.map(x => x.t.toFixed(3)).join(' und ') || 'keine'} s (soll 4,200 und 7,900) · ${d.z.griffe} Bilder geholt, ${d.z.ms} ms, ${d.thumbs} Vorschaubilder`);
  check(c.length === 2 && d.sz.a0.exp > c[0].a.exp + 0.15, 'A2 jede Szene bekommt ihre eigene Korrektur: die dunkle wird stärker aufgehellt als die helle', c.length === 2 ? `Belichtung ${d.sz.a0.exp.toFixed(2)} · ${c[0].a.exp.toFixed(2)} · ${c[1].a.exp.toFixed(2)}` : '');
  // A3: Die Seite fragt je Bild; nah am Schnitt entscheidet das Bild selbst
  const g = await page.evaluate(async sz => {
    const SP = window.SP, id = SP.P.takes[0].asset, A = SP.A.get(id);
    SP.edit('Farbe', P => { P.corr[id] = { ...(P.corr[id] || {}), auto: true, a: SP.autoCorr(A), sz }; });
    const G = (s, S) => { const x = SP.gradeFor(id, SP.P, { ...SP.P.look, name: 'natur', amount: 0 }, s, S); return x ? +x.exp.toFixed(3) : 0; };
    const v = SP.makeVideo(A.url); await new Promise(r => { if (v.readyState >= 2) r(); else v.addEventListener('loadeddata', r, { once: true }); });
    const bild = async t => { await SP.seekVideo(v, t); const c = document.createElement('canvas'); c.width = 320; c.height = 180; c.getContext('2d').drawImage(v, 0, 0, 320, 180); return { img: c, w: 320, h: 180, rot: 0 }; };
    const vor = await bild(4.1), nach = await bild(4.3);
    // durch das Zeichnen der Seite hindurch: dasselbe Bild, an verschiedenen Stellen der Zeitleiste gezeichnet
    const zeichne = (t, S) => { const c = document.createElement('canvas'); c.width = 180; c.height = 320; const x = c.getContext('2d', { alpha: false, willReadFrequently: true }); SP.render(x, 180, 320, t, () => S, { bare: true, purpose: 'muster' }); const d = x.getImageData(0, 0, 180, 320).data; let m = 0; for (let i = 0; i < d.length; i += 4) m += d[i] + d[i + 1] + d[i + 2]; return +(m / (d.length / 4 * 3)).toFixed(2); };
    const Z = { neuFrueh: zeichne(4.19, nach), neuMitte: zeichne(5, nach), altSpaet: zeichne(4.21, vor), altMitte: zeichne(2, vor), neuFalsch: zeichne(2, nach) };
    return { s1: G(2), s2: G(5), s3: G(10), ohne: G(undefined), soll: [sz.a0, ...sz.cuts.map(c => c.a)].map(a => +a.exp.toFixed(3)).concat([NaN, NaN]).slice(0, 3), ganz: +SP.autoCorr(A).exp.toFixed(3),
      // die Zeit sagt „alte Szene“, das Bild ist schon das neue – und umgekehrt
      Z, frueh: G(4.19, nach), spaet: G(4.21, vor), passend: [G(4.19, vor), G(4.21, nach)], fremd: SP.gradeFor(id + 'x', SP.P, SP.P.look, 5) === undefined ? 0 : 1 };
  }, d.sz);
  check(g.s1 === g.soll[0] && g.s2 === g.soll[1] && g.s3 === g.soll[2] && g.ohne === g.ganz, 'A3 beim Zeichnen gilt je Stelle die Korrektur ihrer Szene; ohne Stelle die fürs ganze Video', `Belichtung bei 2, 5 und 10 s: ${g.s1} · ${g.s2} · ${g.s3}`);
  check(g.frueh === g.soll[1] && g.spaet === g.soll[0] && g.passend[0] === g.soll[0] && g.passend[1] === g.soll[1], 'A3 nah am Schnitt entscheidet das Bild selbst, zu welcher Szene es gehört (kein Bild mit der falschen Korrektur)', `Zeit 4,19 mit neuem Bild → ${g.frueh}; Zeit 4,21 mit altem Bild → ${g.spaet}`);
  // unter 1 von 255: Korn und Bewegung hängen an der Zeit
  check(Math.abs(g.Z.neuFrueh - g.Z.neuMitte) < 1 && Math.abs(g.Z.altSpaet - g.Z.altMitte) < 1 && Math.abs(g.Z.neuFalsch - g.Z.neuMitte) > 4, 'A3 gezeichnet: Ein Bild direkt am Schnitt sieht aus wie mitten in seiner Szene (kein Aufblitzen der Nachbar-Korrektur)', `mittlere Helligkeit neues Bild am Schnitt ${g.Z.neuFrueh}, in seiner Szene ${g.Z.neuMitte}, mit der falschen Korrektur wäre es ${g.Z.neuFalsch}`);
  // A6: Ein gespeichertes und wieder geöffnetes Projekt behält seine Szenen; Verbogenes fällt heraus
  const auf = await page.evaluate(() => { const SP = window.SP, id = SP.P.takes[0].asset, roh = JSON.parse(JSON.stringify(SP.P)), gut = SP.cleanProject(roh).corr[id]; const krumm = JSON.parse(JSON.stringify(SP.P)); krumm.corr[id].sz.cuts[0].vor = [1, 2, 'x']; const fremd = JSON.parse(JSON.stringify(SP.P)); fremd.corr[id].sz.id = 'anderes'; return { gleich: JSON.stringify(gut.sz) === JSON.stringify(SP.P.corr[id].sz), krumm: !SP.cleanProject(krumm).corr[id].sz, fremd: !SP.cleanProject(fremd).corr[id].sz }; });
  check(auf.gleich && auf.krumm && auf.fremd, 'A6 ein wieder geöffnetes Projekt behält seine Szenen; verbogene oder fremde Angaben fallen heraus', JSON.stringify(auf));
  // A3 im fertigen Video: berechnen und die Bilder direkt vor und nach jedem Schnitt mit Bildern mitten in ihrer Szene vergleichen
  const ex = await page.evaluate(async () => {
    const SP = window.SP, ok = await SP.startExport({ auto: true }); if (!ok || !SP.exportState.res) return { ok: false, fehler: SP.exportState.err || '' };
    const v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(SP.exportState.res.blob); await new Promise((r, n) => { v.addEventListener('loadeddata', r, { once: true }); v.addEventListener('error', () => n(new Error('fertiges Video lässt sich nicht öffnen')), { once: true }); });
    const c = document.createElement('canvas'); c.width = 90; c.height = 160; const x = c.getContext('2d', { willReadFrequently: true });
    const hell = async n => { await SP.seekVideo(v, (n + 0.5) / 30); x.drawImage(v, 0, 0, 90, 160); const d = x.getImageData(0, 0, 90, 160).data; let m = 0; for (let i = 0; i < d.length; i += 4) m += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; return +(m / (d.length / 4)).toFixed(1); };
    const B = {}; for (const n of [121, 124, 125, 126, 127, 130, 232, 235, 236, 237, 238, 241]) B[n] = await hell(n);
    return { ok: true, B, dur: +v.duration.toFixed(2), mb: +(SP.exportState.res.blob.size / 1e6).toFixed(1) };
  });
  // Vergleichsbilder vier Bilder vom Schnitt entfernt: Das Testbild bewegt sich, seine Helligkeit wandert mit der Zeit um einige Stufen
  const nahe = (a, b) => Math.abs(a - b) <= 2, B = ex.B || {};
  check(ex.ok && nahe(B[124], B[121]) && nahe(B[125], B[121]) && nahe(B[126], B[130]) && nahe(B[127], B[130]) && nahe(B[235], B[232]) && nahe(B[236], B[232]) && nahe(B[237], B[241]) && nahe(B[238], B[241]) && Math.abs(B[121] - B[130]) > 8 && Math.abs(B[232] - B[241]) > 4,
    'A3 im fertigen Video: die Bilder direkt vor und nach jedem Schnitt sind so hell wie ihre Szene (kein Bild mit der Korrektur der Nachbarszene)', ex.ok ? `erster Schnitt: … ${B[124]} ${B[125]} | ${B[126]} ${B[127]} … (Szenen ${B[121]} und ${B[130]}) · zweiter: … ${B[235]} ${B[236]} | ${B[237]} ${B[238]} … (Szenen ${B[232]} und ${B[241]}) · ${ex.dur} s, ${ex.mb} MB` : 'Berechnen ist gescheitert: ' + (ex.fehler || ''));
  // A6: durch die Automatik hindurch: Die Szenen stehen danach im Projekt
  const au = await page.evaluate(async () => { const SP = window.SP, id = SP.P.takes[0].asset; SP.edit('Farbe', P => { delete P.corr[id]; }); const r = await SP.auto.start({ style: 'kino', menge: 'normal', caps: false, export: false, mode: 'auto' }); const c = SP.P.corr[id] || {}; return { lief: !!r, fehler: SP.auto.err || '', auto: !!c.auto, cuts: c.sz ? c.sz.cuts.map(x => x.t) : null, z: window.SP_STUDIO.messen.zuletzt, szenen: r && r.szenen }; });
  check(au.lief && au.auto && au.cuts && au.cuts.length === 2 && au.szenen === 3, 'A6 die Automatik misst jede Szene, legt sie zur Korrektur des Videos und meldet ihre Zahl', au.cuts ? `${au.cuts.length} Schnitte im Projekt, gemeldet: ${au.szenen} Szenen` : `keine Szenen im Projekt${au.fehler ? ' · ' + au.fehler : ''}`);
  // A4: kein Schnitt, wo keiner ist
  const ohne = [];
  for (const [name, datei] of [['langsam heller', RAMPE], ['Sprung im selben Licht', SPRUNG], ['drei helle Bilder (Blitz)', BLITZ]]) { await lade(datei); const r = await miss(); ohne.push({ name, szenen: r.sz ? r.sz.cuts.length + 1 : 1, griffe: r.z.griffe, ms: r.z.ms }); }
  check(ohne.every(x => x.szenen === 1), 'A4 kein Schnitt, wo keiner ist: langsamer Wechsel, Sprung im selben Licht, Blitz', ohne.map(x => `${x.name}: ${x.szenen} Szene${x.szenen > 1 ? 'n' : ''} (${x.griffe} Bilder, ${x.ms} ms)`).join(' · '));
  // A8: Gegenprobe. Unter Last zeigt das Videoelement nach dem Springen manchmal noch das alte Bild (Lauf 57: ein Schnitt
  // mitten im langsamen Wechsel). Hier bleibt absichtlich jeder vierte Sprung aus: Es darf trotzdem kein Schnitt entstehen,
  // wo keiner ist, und im Video mit drei Szenen keiner an einer falschen Stelle.
  const traege = async datei => { await lade(datei); return page.evaluate(async () => {
    const SP = window.SP, echt = SP.seekVideo; let n = 0, aus = 0;
    SP.seekVideo = async (v, t, ms) => { if (++n % 4 === 0) { aus++; return; } return echt(v, t, ms); };
    try { const A = SP.A.get(SP.P.takes[0].asset), sz = await window.SP_STUDIO.messen(A); return { cuts: sz ? sz.cuts.map(c => c.t) : [], z: window.SP_STUDIO.messen.zuletzt, aus }; } finally { SP.seekVideo = echt; }
  }); };
  const tr = await traege(RAMPE), ts = await traege(DREI);
  check(tr.cuts.length === 0 && tr.aus >= 5 && ts.cuts.every(t => imBild(t, 4.2) || imBild(t, 7.9)) && ts.aus >= 3, 'A8 bleibt jeder vierte Sprung aus (das Element zeigt noch das alte Bild), entsteht trotzdem kein falscher Schnitt',
    `langsam heller: ${tr.cuts.length + 1} Szene${tr.cuts.length ? 'n' : ''}, ${tr.aus} Sprünge ausgeblieben, ${tr.z.verworfen || 0} verworfen · drei Szenen: Schnitte bei ${ts.cuts.map(t => t.toFixed(3)).join(' und ') || 'keiner'} s (erlaubt nur 4,200 und 7,900), ${ts.z.verworfen || 0} verworfen`);
  // A5: Geht das Holen der Bilder schief, bleibt es bei der einen Messung
  const kaputt = await page.evaluate(async () => { const SP = window.SP, A = SP.A.get(SP.P.takes[0].asset), t0 = performance.now(); let r = 'x'; try { r = await window.SP_STUDIO.messen({ ...A, url: 'blob:' + location.origin + '/gibt-es-nicht', thumbs: [{ t: 1, c: Object.assign(document.createElement('canvas'), { width: 8, height: 8 }) }, { t: 9, c: A.thumbs[0].c }] }); } catch (e) { r = 'geworfen: ' + e.message; } return { r, ms: Math.round(performance.now() - t0), z: window.SP_STUDIO.messen.zuletzt }; });
  check(kaputt.r === null && kaputt.ms < 20000 && !errors.length, 'A5 lässt sich kein Bild holen, bleibt es bei der einen Messung wie bisher', `nach ${kaputt.ms} ms: ${kaputt.z && kaputt.z.fehler ? kaputt.z.fehler : 'ohne Fehler'}` + (errors.length ? ' · Fehler: ' + errors.slice(0, 2).join(' | ') : ''));
  if (fails.length) console.log('     ' + JSON.stringify({ d: { ...d, sz: d.sz && { a0: d.sz.a0, cuts: d.sz.cuts.map(x => ({ t: x.t, a: x.a })) } }, g, au, ohne, kaputt }).slice(0, 1800));
  await ctx.close();
}

/* ---------- V5 bis V7: Videos per Ansage auf der Seite – einblenden (Stimme läuft weiter), reinschneiden (eigener Ton) ---------- */
{
  const ff = (name, quelle, dauer) => { const f = path.join(OUT, name); execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', quelle, '-t', String(dauer), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', '30', '-g', '30', f]); return f; };
  // Hauptvideo (bunt, darin wird „gesprochen“), ein rotes und ein blaues Zusatzvideo: im fertigen Bild leicht zu unterscheiden
  const HAUPT = ff('regie-haupt.mp4', 'testsrc2=s=640x360:r=30', 14), ROT = ff('regie-rot.mp4', 'color=c=0xC03018:s=640x360:r=30', 6), BLAU = ff('regie-blau.mp4', 'color=c=0x1838C0:s=640x360:r=30', 5);
  const { ctx, page, errors } = await seite();
  await waehlen(page, [HAUPT, ROT, BLAU]);
  await until(page, () => !window.SP.importing() && window.SP.P.takes.length === 3, 90000, 'drei Videos geladen');
  await page.evaluate(async () => { for (let i = 0; i < 80; i++) { await window.SP.sleep(250); if (window.SP.P.takes.every(k => ((window.SP.A.get(k.asset) || {}).thumbs || []).length >= 4)) break; } });
  // Mitschrift des Hauptvideos: zwei Ansagen, dazwischen und danach normale Sätze
  const SATZ = [[0.6, 'Das ist mein erster Satz hier.'], [3.4, 'Regie: nächstes Video einblenden.'], [5.6, 'Mein Kater schläft den ganzen Tag lang.'], [8.6, 'Regie: Video zwei reinschneiden.'], [10.8, 'Und jetzt geht es normal weiter.']];
  const WORTE = []; for (const [t0, satz] of SATZ) { let t = t0; for (const w of satz.split(' ')) { const d = 0.12 + w.length * 0.035; WORTE.push({ s: +t.toFixed(3), e: +(t + d).toFixed(3), t: w }); t += d + 0.06; } }
  const lauf = () => page.evaluate(async W => {
    const SP = window.SP, R = window.SP_REGIE, namen = id => (SP.P.assets[id] || {}).name || '';
    const haupt = SP.P.takes.map(k => k.asset).find(id => /haupt/.test(namen(id))) || Object.keys(SP.P.assets).find(id => /haupt/.test(namen(id)));
    if (!(SP.P.words[haupt] || []).length) SP.setWords(haupt, W, 'json');
    const r = await SP.auto.start({ style: 'kino', menge: 'normal', caps: true, export: false, mode: 'sprache', claude: false });
    const q = SP.P.regie || {}, E = R.einblendungen(SP);
    return { lief: !!r, fehler: SP.auto.err || '', reihe: SP.P.takes.map(k => namen(k.asset).replace(/^regie-|\.mp4$/g, '') + ' ' + k.a0.toFixed(1) + '–' + k.b0.toFixed(1)), dauer: +SP.tl.dur.toFixed(2),
      liste: (q.liste || []).map(e => ({ status: e.status, was: e.was })), clips: (q.clips || []).map(c => ({ video: namen(c.asset), dur: c.dur })), rein: (q.rein || []).length, park: (q.park || []).length,
      ein: E.map(c => ({ t0: +c.t0.toFixed(2), t1: +c.t1.toFixed(2), video: namen(c.seg.asset) })), blauAb: (SP.tl.segs.find(g => /blau/.test(namen(g.asset))) || { t0: 1e9 }).t0, videos: r && r.videos, text: SP.tlWords().filter(x => !x.hide).map(x => x.w.t).join(' ') };
  }, WORTE);
  const a = await lauf(), ein = a.ein[0] || {};
  check(a.lief && a.liste.length === 2 && a.liste.every(e => e.status === 'ok') && /Video 1 eingeblendet/.test(a.liste[0].was[0]) && /Video 2 hier eingefügt/.test(a.liste[1].was[0]) && !errors.length,
    'V5 zwei Ansagen verstanden: das nächste Video eingeblendet, Video zwei eingefügt', a.liste.map(e => e.was.join('; ')).join(' · ') + (a.fehler ? ' · ' + a.fehler : '') + (errors.length ? ' · Fehler: ' + errors.slice(0, 2).join(' | ') : ''));
  check(a.clips.length === 1 && /rot/.test(a.clips[0].video) && a.ein.length === 1 && ein.t1 - ein.t0 > 2 && ein.t1 - ein.t0 <= 4.01 && ein.t1 <= a.blauAb + 0.01 && a.reihe.length === 3 && /^haupt/.test(a.reihe[0]) && /^blau 0\.0–5\.0/.test(a.reihe[1]) && /^haupt/.test(a.reihe[2]) && a.rein === 1 && a.park === 2,
    'V5 einblenden: höchstens 4 s Bild aus dem roten Video und nie über das eingefügte Video hinweg, die Zeitleiste bleibt; reinschneiden: das blaue Video steht zwischen zwei Stücken des Hauptvideos; kein Zusatzvideo läuft doppelt', `Reihe: ${a.reihe.join(' | ')} · Einblendung ${ein.t0}–${ein.t1} s · ${a.dauer} s`);
  check(!/Regie|einblenden|reinschneiden/.test(a.text) && /Mein Kater schläft den ganzen Tag lang\./.test(a.text) && /Und jetzt geht es normal weiter\./.test(a.text), 'V5 die Ansagen sind herausgeschnitten, alles andere ist zu hören', a.text);
  // gezeichnet: während der Einblendung ist das Bild rot, davor und danach nicht; im eingefügten Stück blau
  const farbe = () => page.evaluate(async E => {
    const SP = window.SP, c = document.createElement('canvas'); c.width = 90; c.height = 160; const x = c.getContext('2d', { alpha: false, willReadFrequently: true });
    const leser = new Map(), bild = async (g, s) => { let v = leser.get(g.asset); if (!v) { v = SP.makeVideo(SP.A.get(g.asset).url); leser.set(g.asset, v); await new Promise(r => { if (v.readyState >= 2) r(); else v.addEventListener('loadeddata', r, { once: true }); }); } await SP.seekVideo(v, s); const k = document.createElement('canvas'); k.width = 160; k.height = 90; k.getContext('2d').drawImage(v, 0, 0, 160, 90); return { img: k, w: 160, h: 90, rot: 0 }; };
    const bei = async t => { const g = SP.segAt(t), s = SP.clamp(g.a + (t - g.t0), g.a, g.b - 0.001), eb = window.SP_REGIE.einblendung(SP, SP.P, g, t), S = eb ? await bild(eb.seg, eb.s) : await bild(g, s); SP.render(x, 90, 160, t, () => S, { bare: true, purpose: 'muster' }); const d = x.getImageData(20, 40, 50, 80).data; let r = 0, b = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; b += d[i + 2]; } return r > b * 1.6 ? 'rot' : b > r * 1.6 ? 'blau' : 'bunt'; };
    const blau = SP.tl.segs.find(g => /blau/.test((SP.P.assets[g.asset] || {}).name || ''));
    return { vor: await bei(E.t0 - 0.3), drin1: await bei(E.t0 + 0.1), drin2: await bei(E.t1 - 0.1), nach: await bei(E.t1 + 0.3), eingefuegt: blau ? await bei(blau.t0 + 1) : 'fehlt', danach: blau ? await bei(blau.t1 + 0.5) : 'fehlt' };
  }, ein);
  const f1 = await farbe();
  check(f1.vor === 'bunt' && f1.drin1 === 'rot' && f1.drin2 === 'rot' && f1.nach !== 'rot' && f1.eingefuegt === 'blau' && f1.danach === 'bunt', 'V5 gezeichnet: während der Einblendung das rote Video, direkt davor und danach das Hauptvideo; das eingefügte Stück ist blau', JSON.stringify(f1));
  // V6 im fertigen Video
  const ex = await page.evaluate(async E => {
    const SP = window.SP, ok = await SP.startExport({ auto: true }); if (!ok || !SP.exportState.res) return { ok: false, fehler: SP.exportState.err || '' };
    const v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(SP.exportState.res.blob); await new Promise((r, n) => { v.addEventListener('loadeddata', r, { once: true }); v.addEventListener('error', () => n(new Error('fertiges Video lässt sich nicht öffnen')), { once: true }); });
    const c = document.createElement('canvas'); c.width = 90; c.height = 160; const x = c.getContext('2d', { willReadFrequently: true });
    const bei = async t => { await SP.seekVideo(v, t); x.drawImage(v, 0, 0, 90, 160); const d = x.getImageData(20, 40, 50, 80).data; let r = 0, b = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; b += d[i + 2]; } return r > b * 1.6 ? 'rot' : b > r * 1.6 ? 'blau' : 'bunt'; };
    const blau = SP.tl.segs.find(g => /blau/.test((SP.P.assets[g.asset] || {}).name || '')), bild = n => (n + 0.5) / 30, n0 = Math.round(E.t0 * 30), n1 = Math.round(E.t1 * 30);
    return { ok: true, dauer: +v.duration.toFixed(2), soll: +SP.tl.dur.toFixed(2), vor: await bei(bild(n0 - 2)), erstes: await bei(bild(n0 + 1)), letztes: await bei(bild(n1 - 2)), nach: await bei(bild(n1 + 1)), eingefuegt: await bei(blau.t0 + 1), danach: await bei(blau.t1 + 0.5) };
  }, ein);
  check(ex.ok && ex.vor === 'bunt' && ex.erstes === 'rot' && ex.letztes === 'rot' && ex.nach !== 'rot' && ex.eingefuegt === 'blau' && ex.danach === 'bunt' && Math.abs(ex.dauer - ex.soll) < 0.2,
    'V6 im fertigen Video: die Einblendung beginnt und endet auf zwei Bilder genau, das eingefügte Video steht an seiner Stelle, die Länge stimmt', ex.ok ? JSON.stringify(ex) : 'Berechnen ist gescheitert: ' + (ex.fehler || ''));
  // V7 noch ein Lauf: nichts verdoppelt sich. Eine Ansage ausgeschaltet: ihr Zusatzvideo steht wieder normal in der Reihe
  const b = await lauf();
  check(JSON.stringify(b.reihe) === JSON.stringify(a.reihe) && b.clips.length === 1 && b.rein === 1 && b.dauer === a.dauer, 'V7 ein zweiter Lauf der Automatik ändert nichts (nichts doppelt, nichts geteilt)', `Reihe: ${b.reihe.join(' | ')}`);
  await page.evaluate(() => { const SP = window.SP; SP.edit('Ansage aus', P => { const q = window.SP_REGIE.von(P); P.regie = Object.assign(q, { aus: q.liste.map(e => e.key) }); }); });
  const c = await lauf();
  check(c.clips.length === 0 && c.rein === 0 && c.park === 0 && c.reihe.length === 3 && c.reihe.filter(x => /^haupt 0\.0–14\.0/.test(x)).length === 1 && /^rot/.test(c.reihe[1]) && /^blau/.test(c.reihe[2]), 'V7 Ansagen ausgeschaltet: das Hauptvideo ist wieder ein Stück, beide Zusatzvideos stehen wie vorher in der Reihe (rot, dann blau)', `Reihe: ${c.reihe.join(' | ')}`);
  // V5 „zurück“: die Einblendung läuft, bis du „Regie: zurück“ sagst
  const SATZ2 = [[0.4, 'Das ist mein erster Satz hier.'], [2.6, 'Regie: nächstes Video einblenden.'], [4.7, 'Mein Kater schläft den ganzen Tag lang.'], [7.4, 'Regie: zurück.'], [8.4, 'Und jetzt geht es normal weiter.'], [10.8, 'Regie: die letzten zwei Sekunden raus.'], [13.3, 'Schluss.']];
  const WORTE2 = []; for (const [t0, satz] of SATZ2) { let t = t0; for (const w of satz.split(' ')) { const dd = 0.12 + w.length * 0.035; WORTE2.push({ s: +t.toFixed(3), e: +(t + dd).toFixed(3), t: w }); t += dd + 0.06; } }
  await page.evaluate(W => { const SP = window.SP, haupt = Object.keys(SP.P.assets).find(id => /haupt/.test(SP.P.assets[id].name)); SP.edit('Ansagen an', P => { const q = window.SP_REGIE.von(P); P.regie = Object.assign(q, { aus: [] }); }); SP.setWords(haupt, W, 'json'); }, WORTE2);
  const z = await lauf(), ze = z.ein[0] || {};
  // Soll: von „Mein Kater …“ bis vor „Und jetzt …“; der Satz dauert in der Mitschrift rund 2,4 s
  check(z.liste.length === 3 && z.liste.every(e => e.status === 'ok') && /bis „zurück“/.test(z.liste[0].was[0]) && /Einblendung endet hier/.test(z.liste[1].was[0]) && z.ein.length === 1 && ze.t1 - ze.t0 > 1.8 && ze.t1 - ze.t0 < 3.6 && /2 Sekunden davor herausgeschnitten/.test(z.liste[2].was[0] || '') && !/geht es normal weiter/.test(z.text) && /Schluss\./.test(z.text) && /Mein Kater schläft den ganzen Tag lang\./.test(z.text),
    'V5 „zurück“ beendet die Einblendung an dieser Stelle; „die letzten zwei Sekunden raus“ nimmt den Satz davor heraus', `Einblendung ${ze.t0}–${ze.t1} s · ${z.liste.map(e => e.was.join('; ')).join(' · ')} · zu hören: ${z.text}`);
  if (fails.length) console.log('     ' + JSON.stringify({ a, f1, ex, b, c, z }).slice(0, 2600));
  await ctx.close();
}

/* ---------- V8 bis V11: Foto per Ansage, Satz ohne „Regie“, Schnitt nach der Uhr über eine stille Stelle, Einblendung in der Vorschau, Übergänge, Look.
   Danach im selben Projekt Q2 bis Q5: Ton am Schnitt. ---------- */
{
  const ff = (name, quelle, dauer) => { const f = path.join(OUT, name); execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', quelle, '-t', String(dauer), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', '30', '-g', '30', f]); return f; };
  const HAUPT = ff('regie-haupt2.mp4', 'testsrc2=s=640x360:r=30', 18), ROT = ff('regie-rot2.mp4', 'color=c=0xC03018:s=640x360:r=30', 6);
  const { ctx, page, errors } = await seite();
  await waehlen(page, [HAUPT, ROT]);
  await until(page, () => !window.SP.importing() && window.SP.P.takes.length === 2, 90000, 'zwei Videos geladen');
  await page.evaluate(async () => { for (let i = 0; i < 80; i++) { await window.SP.sleep(250); if (window.SP.P.takes.every(k => ((window.SP.A.get(k.asset) || {}).thumbs || []).length >= 4)) break; } });
  // zwei Fotos (im einfachen Modus kämen sie über den Knopf „Bilder“): erst „garten“, dann „kater“
  await page.evaluate(async () => {
    const SP = window.SP, foto = async (name, farbe, zeit) => { const c = document.createElement('canvas'); c.width = 640; c.height = 480; const x = c.getContext('2d'); x.fillStyle = farbe; x.fillRect(0, 0, 640, 480); const b = await new Promise(r => c.toBlob(r, 'image/png')); return new File([b], name, { type: 'image/png', lastModified: zeit }); };
    await SP.addFiles([await foto('garten.png', '#2c8a3c', Date.now() - 2000), await foto('kater.png', '#d0a020', Date.now() - 1000)]);
    for (let i = 0; i < 40 && Object.values(SP.P.assets).filter(m => m.kind === 'image').length < 2; i++) await SP.sleep(250);
  });
  const SATZ = [[0.4, 'Das ist mein erster Satz hier.'], [2.5, 'Regie: nächstes Video einblenden.'], [4.7, 'Mein Kater schläft den ganzen Tag lang.'], [7.6, 'Jetzt wird mein Kater eingeblendet.'], [10.0, 'So sieht er aus.'], [13.6, 'Regie: die letzten zwei Sekunden raus.'], [16.3, 'Und Schluss damit.']];
  const WORTE = []; for (const [t0, satz] of SATZ) { let t = t0; for (const w of satz.split(' ')) { const d = 0.12 + w.length * 0.035; WORTE.push({ s: +t.toFixed(3), e: +(t + d).toFixed(3), t: w }); t += d + 0.06; } }
  const lauf = imgs => page.evaluate(async ([W, imgs]) => {
    const SP = window.SP, R = window.SP_REGIE, namen = id => (SP.P.assets[id] || {}).name || '';
    const haupt = Object.keys(SP.P.assets).find(id => /haupt/.test(namen(id)));
    if (!(SP.P.words[haupt] || []).length) SP.setWords(haupt, W, 'json');
    const r = await SP.auto.start({ style: 'kino', menge: 'normal', caps: true, export: false, mode: 'sprache', claude: false, imgs });
    const q = SP.P.regie || {}, E = R.einblendungen(SP), k = SP.P.takes.find(t => t.asset === haupt);
    return { lief: !!r, fehler: SP.auto.err || '', liste: (q.liste || []).map(e => ({ status: e.status, said: e.said, was: e.was })), videos: r && r.videos,
      bilder: SP.P.images.filter(o => o.auto).map(o => { const r = SP.itemTime(o) || {}; return { name: namen(o.asset), s: o.s, dur: o.dur, t0: +(r.t0 || 0).toFixed(2), t1: +(r.t1 || 0).toFixed(2) }; }), ein: E.map(c => ({ t0: +c.t0.toFixed(2), t1: +c.t1.toFixed(2), video: namen(c.seg.asset) })),
      still: k ? k.kept.filter(([x, y]) => y > 11.7 && x < 13.5).length : -1, text: SP.tlWords().filter(x => !x.hide).map(x => x.w.t).join(' ') };
  }, [WORTE, imgs]);
  const a = await lauf(false), w = i => (a.liste[i] && a.liste[i].was[0]) || '';
  check(a.lief && a.liste.length === 3 && a.liste.every(e => e.status === 'ok') && /^Video 1 eingeblendet, deine Stimme läuft weiter \(\d/.test(w(0)) && /^Bild 2 \(„Kater“\) eingeblendet \(\d/.test(w(1)) && /^Die 2 Sekunden davor herausgeschnitten$/.test(w(2)) && !errors.length,
    'V8 drei Ansagen: Video eingeblendet; der Satz ohne „Regie“ holt das Foto, das „Kater“ heißt; Schnitt nach der Uhr', a.liste.map(e => e.was.join('; ')).join(' · ') + (a.fehler ? ' · ' + a.fehler : '') + (errors.length ? ' · Fehler: ' + errors.slice(0, 2).join(' | ') : ''));
  check(a.bilder.length === 1 && /kater/.test(a.bilder[0].name) && Math.abs(a.bilder[0].s - 10.0) < 0.01 && a.videos && a.videos.ein === 1 && a.videos.fotos === 1 && a.videos.rein === 0,
    'V8 das Foto steht am ersten Wort nach dem Satz; ohne „Bilder einsetzen“ kommt nur das angesagte Foto', JSON.stringify(a.bilder) + ' ' + JSON.stringify(a.videos));
  check(a.still === 0 && !/Regie|eingeblendet|einblenden/.test(a.text) && /So sieht er aus\./.test(a.text) && /Und Schluss damit\./.test(a.text) && /Mein Kater schläft den ganzen Tag lang\./.test(a.text),
    'V9 „die letzten zwei Sekunden raus“ nimmt auch eine stille Stelle heraus (dort wurde nichts gesprochen); die Sätze davor und danach bleiben', `Stücke in der stillen Stelle: ${a.still} · zu hören: ${a.text}`);
  // V10 Vorschau: während der Einblendung läuft das Zusatzvideo als eigenes Element mit
  const ein = a.ein[0] || { t0: 0, t1: 0 };
  const v = await page.evaluate(async E => {
    const SP = window.SP, PL = SP.player, rot = () => { const c = PL.canvas, x = document.createElement('canvas'); x.width = 90; x.height = 160; const g = x.getContext('2d', { willReadFrequently: true }); g.drawImage(c, 0, 0, 90, 160); const d = g.getImageData(20, 40, 50, 80).data; let r = 0, b = 0, gr = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; gr += d[i + 1]; b += d[i + 2]; } return r > b * 1.6 && r > gr * 1.6; };
    PL.seek(E.t0 + 0.3); for (let i = 0; i < 40; i++) { await SP.sleep(100); const s = PL.einStand()[0]; if (s && s.bereit >= 2 && Math.abs(s.t - 0.3) < 0.1) break; }   // bereit zählt erst, wenn der Sprung fertig ist
    await SP.sleep(120); PL.draw(); const steht = { stand: PL.einStand(), rot: rot() };
    // Im Takt: sechsmal im Abstand von 250 ms nachsehen, jeweils Zusatzvideo gegen die Uhr der Vorschau von genau diesem
    // Augenblick (PL.t stammt vom letzten gezeichneten Bild und kann unter Last eine halbe Sekunde alt sein)
    await PL.play(); const neben = [];
    for (let i = 0; i < 6; i++) { await SP.sleep(250); const s = PL.einStand()[0]; if (s) neben.push(+(s.t - (PL.jetzt() - E.t0)).toFixed(2)); }
    const laeuft = { stand: PL.einStand(), rot: rot(), t: +(PL.jetzt() - E.t0).toFixed(2), spielt: PL.playing, neben, mitte: neben.slice().sort((a, b) => Math.abs(a) - Math.abs(b))[Math.floor(neben.length / 2)] };
    PL.pause(); PL.seek(Math.max(0, E.t0 - 2.5)); await SP.sleep(300); PL.draw();
    return { steht, laeuft, davor: { stand: PL.einStand(), rot: rot() } };
  }, ein);
  const sl = v.laeuft.stand[0] || {};
  check(v.steht.stand.length === 1 && v.steht.stand[0].bereit >= 2 && Math.abs(v.steht.stand[0].t - 0.3) < 0.1 && v.steht.rot && v.laeuft.spielt && v.laeuft.rot && sl.bereit >= 2 && v.laeuft.t > 0.6 && v.laeuft.neben.length === 6 && Math.abs(v.laeuft.mitte) < 0.3 && v.laeuft.neben.every(d => d < 0.6) && !v.davor.rot && v.davor.stand.length === 0,
    'V10 Vorschau: das Zusatzvideo steht an der richtigen Stelle, läuft beim Abspielen im Takt mit und ist davor wieder weg', JSON.stringify(v));
  // mit „Bilder einsetzen“: das angesagte Foto bleibt an seiner Stelle, das andere verteilt die Automatik
  const b = await lauf(true), kater = b.bilder.find(o => /kater/.test(o.name)), garten = b.bilder.find(o => /garten/.test(o.name)), eb = b.ein[0] || { t0: 0, t1: 0 };
  check(b.bilder.length === 2 && kater && garten && Math.abs(kater.s - 10.0) < 0.01 && (garten.t1 <= eb.t0 || garten.t0 >= eb.t1) && (garten.t1 <= kater.t0 || garten.t0 >= kater.t1) && b.liste.length === 3 && b.liste.every(e => e.status === 'ok') && b.ein.length === 1 && b.still === 0,
    'V8 mit „Bilder einsetzen“: das angesagte Foto bleibt an seiner Stelle, das zweite liegt weder auf der Einblendung noch auf dem ersten; ein zweiter Lauf verdoppelt nichts', JSON.stringify(b.bilder) + ' · Einblendung ' + eb.t0 + '–' + eb.t1 + ' s');
  // Werkzeuge für Profis: die Zeitleiste zeichnet die Einblendung als Feld (ohne Fehler)
  const tlz = await page.evaluate(async () => { const SP = window.SP; SP.einfach.profi(); await SP.sleep(600); SP.timeline.draw(); await SP.sleep(300); return { profi: !SP.einfach.an(), felder: window.SP_REGIE.einblendungen(SP).length }; }).catch(e => ({ fehler: String(e) }));
  check(tlz.profi && tlz.felder === 1 && !errors.length, 'V10 Werkzeuge für Profis: die Zeitleiste mit der Einblendung zeichnet ohne Fehler', JSON.stringify(tlz) + (errors.length ? ' · Fehler: ' + errors.slice(0, 2).join(' | ') : ''));
  // V11 Übergänge: mit „an jedem Schnitt überblenden“ wird in der Einblendung und an ihrem Ende trotzdem hart geschnitten
  const ue = await page.evaluate(async () => {
    const SP = window.SP; SP.edit('Übergänge', P => { P.motion.trans = 'ueber'; P.motion.transAll = true; }); await SP.sleep(100);
    const E = window.SP_REGIE.einblendungen(SP)[0];
    return { ein: E ? [+E.t0.toFixed(2), +E.t1.toFixed(2)] : null, schnitte: SP.tl.segs.filter(g => g.i > 0 && !g.cont).map(g => ({ t: +g.t0.toFixed(2), art: SP.transOf(g) || 'hart', drin: !!E && g.t0 > E.t0 + 0.02 && g.t0 < E.t1 + 0.05 })) };
  });
  check(ue.ein && ue.schnitte.some(c => c.drin) && ue.schnitte.filter(c => c.drin).every(c => c.art === 'hart') && ue.schnitte.some(c => !c.drin && c.art === 'ueber'),
    'V11 Schnitte in der Einblendung und an ihrem Ende bleiben hart, alle anderen blenden über (sonst käme im Übergang das Hauptvideo durch)', JSON.stringify(ue));
  // V11 Farbe: Gilt an dieser Stelle im Hauptvideo „Schwarzweiß“ (per Ansage), ist auch die Einblendung schwarzweiß
  const sw = await page.evaluate(async E => {
    const SP = window.SP, PL = SP.player, haupt = Object.keys(SP.P.assets).find(id => /haupt/.test(SP.P.assets[id].name));
    const farbe = () => { const x = document.createElement('canvas'); x.width = 90; x.height = 160; const g = x.getContext('2d', { willReadFrequently: true }); g.drawImage(PL.canvas, 0, 0, 90, 160); const d = g.getImageData(20, 40, 50, 80).data; let r = 0, b = 0, gr = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; gr += d[i + 1]; b += d[i + 2]; } return r > b * 1.6 && r > gr * 1.6 ? 'rot' : Math.max(r, gr, b) - Math.min(r, gr, b) < 0.06 * Math.max(r, gr, b) ? 'grau' : 'bunt'; };
    const zeig = async () => { PL.seek(E.t0 + 0.5); for (let i = 0; i < 40; i++) { await SP.sleep(100); const s = PL.einStand()[0]; if (s && s.bereit >= 2 && Math.abs(s.t - 0.5) < 0.1) break; } PL.draw(); return farbe(); };
    const vorher = await zeig();
    SP.edit('Probe', P => { const q = window.SP_REGIE.von(P); q.zonen.push({ asset: haupt, a: 0, b: 99, ord: 0, key: 'probe', look: 'sw' }); P.regie = q; }); window.SP_REGIE.zurueck(); await SP.sleep(100);
    return { vorher, mitSchwarzweiss: await zeig() };
  }, ein);
  check(sw.vorher === 'rot' && sw.mitSchwarzweiss === 'grau', 'V11 die Einblendung trägt den Look, der an dieser Stelle im Hauptvideo gilt', JSON.stringify(sw));
  // ---------- Q2 bis Q4: Ton am Schnitt (docs/ABNAHME.md). Das Projekt hat jetzt Übergänge an zwei Schnitten. ----------
  const ton = await page.evaluate(async () => {
    const SP = window.SP, T = window.SP_TON, out = { arten: {}, fehler: '' };
    try {
      SP.edit('Probe', P => { P.audio.sfx = true; P.audio.fx = 'leicht'; });
      const schnitte = SP.tl.segs.filter(g => { const t = SP.transOf(g); return t && t !== 'keiner'; }).map(g => g.t0), sr = 48000;
      out.schnitte = schnitte.map(t => +t.toFixed(3));
      const mix = async k => { SP.edit('Probe', P => { P.audio.cut = k; }); const b = await SP.mixdown(); return b.getChannelData(0).slice(); };
      const still = await mix('aus'), sonst = SP.fxEvents().length; out.sonst = sonst;
      for (const k of T.LISTE) {
        if (k === 'aus') continue;
        const A = T.ARTEN[k], m = await mix(k), E = SP.fxEvents(), len = A.len || { wisch: 0.42, plopp: 0.16 }[k];
        const treffer = schnitte.filter(t => E.some(e => e.kind === k && e.vol === A.vol && Math.abs(e.t - Math.max(0, t - A.vor)) < 0.0005)).length;
        // Unterschied zum Video ohne Ton am Schnitt: Er darf nur dort liegen, wo ein Schnitt ist
        let innen = 0, aussen = 0, erst = -1, pk = 0;
        for (let i = 0; i < m.length; i++) { const d = m[i] - still[i]; if (!d) continue; const t = i / sr; if (schnitte.some(x => t >= x - A.vor - 0.012 && t <= x - A.vor + len + 0.03)) innen += d * d; else aussen += d * d; if (erst < 0 && Math.abs(d) > 2e-4) erst = t; if (Math.abs(d) > pk) pk = Math.abs(d); }
        out.arten[k] = { treffer, mehr: E.length - sonst, innen: +innen.toFixed(4), aussen: +aussen.toFixed(6), erst: +erst.toFixed(3), soll: +Math.max(0, schnitte[0] - A.vor).toFixed(3), pk: +pk.toFixed(3) };
      }
      // Speichern und Öffnen: Die Wahl bleibt, Unbekanntes wird zum Wisch, alte Projekte ohne Wahl bekommen den Wisch
      SP.edit('Probe', P => { P.audio.cut = 'kamera'; });
      const roh = JSON.parse(JSON.stringify(SP.P)), alt = JSON.parse(JSON.stringify(SP.P)), falsch = JSON.parse(JSON.stringify(SP.P)); delete alt.audio.cut; falsch.audio.cut = 'quatsch';
      out.oeffnen = [SP.cleanProject(roh).audio.cut, SP.cleanProject(alt).audio.cut, SP.cleanProject(falsch).audio.cut];
      // Werkzeuge für Profis: Ton → Effekte → „Ton am Schnitt“, die Wahl ist sofort zu hören
      SP.showTab('ton'); await SP.sleep(300);
      const zeile = [...document.querySelectorAll('#panel .reg.sel')].find(r => (r.querySelector('label') || {}).textContent === 'Ton am Schnitt'), sel = zeile && zeile.querySelector('select'), vor = T.stand.gespielt;
      if (sel) { sel.value = 'klick'; sel.dispatchEvent(new Event('change', { bubbles: true })); await SP.sleep(200); }
      out.profi = { da: !!sel, wahl: sel ? [...sel.options].map(o => o.textContent) : [], cut: SP.P.audio.cut, gespielt: T.stand.gespielt - vor, zuletzt: T.stand.zuletzt };
      // Automatik: Der ausgesuchte Ton gilt auch in einem Stil ohne Geräusche; ohne Wahl bleibt der Ton des Projekts, der Stil entscheidet nur über an oder aus
      const start = o => SP.auto.start({ style: 'podcast', menge: 'normal', caps: true, export: false, mode: 'sprache', claude: false, imgs: false, ...o });
      await start({ schnitt: 'wumms' }); out.auto1 = { cut: SP.P.audio.cut, sfx: SP.P.audio.sfx };
      await start({}); out.auto2 = { cut: SP.P.audio.cut, sfx: SP.P.audio.sfx };
      await start({ schnitt: 'aus' }); out.auto3 = { cut: SP.P.audio.cut, sfx: SP.P.audio.sfx };
    } catch (e) { out.fehler = String(e && e.stack || e).slice(0, 400); }
    return out;
  });
  const TA = Object.entries(ton.arten || {}), nS = (ton.schnitte || []).length;
  check(!ton.fehler && nS >= 2 && TA.length === 6 && TA.every(([, x]) => x.treffer === nS && x.mehr === nS), 'Q2 an jedem Übergang steht der gewählte Ton, mit seinem Vorlauf und seiner Lautstärke; „Kein Ton“ lässt die übrigen Geräusche stehen',
    `${nS} Übergänge, ${ton.sonst} andere Geräusche · ` + TA.map(([k, x]) => `${k} ${x.treffer}`).join(', ') + (ton.fehler ? ' · ' + ton.fehler : ''));
  check(!ton.fehler && TA.length === 6 && TA.every(([, x]) => x.innen > 0.5 && x.aussen < x.innen * 0.01 && x.erst >= x.soll - 0.002 && x.erst <= x.soll + 0.03 && x.pk > 0.15 && x.pk < 0.7), 'Q3 im fertigen Ton: Der Unterschied zu „Kein Ton“ liegt nur an den Schnitten, beginnt zur richtigen Zeit (auf 30 ms, ein Wisch schwillt erst an) und übersteuert nicht',
    TA.map(([k, x]) => `${k}: ab ${x.erst} s (soll ${x.soll}), Spitze ${x.pk}, daneben ${(100 * x.aussen / Math.max(1e-9, x.innen)).toFixed(2)} %`).join(' · '));
  check(!ton.fehler && JSON.stringify(ton.oeffnen) === JSON.stringify(['kamera', 'wisch', 'wisch']), 'Q4 Speichern und Öffnen: Die Wahl bleibt; ein altes Projekt und ein unbekannter Wert bekommen den Wisch', JSON.stringify(ton.oeffnen));
  check(!ton.fehler && ton.profi && ton.profi.da && ton.profi.wahl.length === 7 && ton.profi.cut === 'klick' && ton.profi.gespielt === 1 && ton.profi.zuletzt === 'klick', 'Q5 Werkzeuge für Profis: „Ton am Schnitt“ unter Ton → Effekte, sieben Möglichkeiten, die Wahl ist sofort zu hören', JSON.stringify(ton.profi));
  check(!ton.fehler && ton.auto1 && ton.auto1.cut === 'wumms' && ton.auto1.sfx === true && ton.auto2.cut === 'wumms' && ton.auto2.sfx === false && ton.auto3.cut === 'aus' && ton.auto3.sfx === false && !errors.length,
    'Q4 Automatik: Der ausgesuchte Ton gilt auch im Stil ohne Geräusche; ohne Wahl entscheidet der Stil, der Ton des Projekts bleibt', JSON.stringify([ton.auto1, ton.auto2, ton.auto3]) + (errors.length ? ' · Fehler: ' + errors.slice(0, 2).join(' | ') : ''));
  if (fails.length) console.log('     ' + JSON.stringify({ a, v, b, ton }).slice(0, 3400));
  await ctx.close();
}

/* ---------- V15, V14: Die Karte zeigt den Kern. Bilder per Ansage („Bild zwei“, „Bild Strand“): an ihrer Stelle, so lange wie
   angesagt, bis „zurück“, bildfüllend mit „groß“, das nächste Bild beendet das vorige, dasselbe Bild auch zweimal.
   Die Bilder kommen über den Knopf „Bilder“; Schritt 2 zeigt ihre Nummern. ---------- */
{
  const ff = (name, quelle, dauer) => { const f = path.join(OUT, name); execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', quelle, '-t', String(dauer), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', '30', '-g', '30', f]); return f; };
  // drei Bilder als Dateien; aufgenommen in der Reihenfolge Garten, Kater, Strand (Zeit der Datei), ausgewählt wird anders herum
  const png = (name, farbe, alter) => { const f = path.join(OUT, name); execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `color=c=${farbe}:s=640x480`, '-frames:v', '1', f]); const t = Date.now() / 1000 - alter; fs.utimesSync(f, t, t); return f; };
  const HAUPT = ff('regie-haupt3.mp4', 'testsrc2=s=640x360:r=30', 38), GARTEN = png('garten.png', '0x18a030', 3000), KATER = png('kater.png', '0xe0c000', 2000), STRAND = png('strand.png', '0x1030e0', 1000);
  const { ctx, page, errors } = await seite();   // Regie ist an (M2): Schritt 2 zeigt die Bildnummern
  const karte = await page.evaluate(async () => {
    const root = document.getElementById('einfach'), R = window.SP_REGIE; root.querySelector('#ef-karte').click(); await window.SP.sleep(500);
    const k = root.querySelector('.ef-regie'), bsp = [...k.querySelectorAll('q')].map(q => q.textContent);
    const out = { gruppen: [...k.querySelectorAll('h2')].map(h => h.textContent.trim()), bsp, unverstanden: bsp.filter(b => { const v = R.verstehen(b.replace(/^Regie: /, '').split(' ')).aktionen; return v.length !== 1 || !['raus', 'rein', 'video', 'zurueck'].includes(v[0].typ); }), alle: R.KARTE.length, hinweis: [...root.querySelectorAll('.ef-hinweis')].map(p => p.textContent).join(' ') };
    root.querySelector('#ef-karte-ok').click(); await window.SP.sleep(500); return out;
  });
  check(karte.gruppen.length === 2 && /Schneiden/.test(karte.gruppen[0]) && /Videos und Bilder/.test(karte.gruppen[1]) && karte.bsp.length >= 6 && karte.bsp.length <= 10 && karte.bsp.includes('Regie: Bild zwei') && !karte.unverstanden.length && karte.alle > 2 && /einmal „Regie“/.test(karte.hinweis),
    'V15 die Karte zeigt nur den Kern (Schneiden; Videos und Bilder), jedes Beispiel darauf wird verstanden, und sie sagt, wann Sätze ohne „Regie“ gelten', JSON.stringify(karte));
  await waehlen(page, [HAUPT]);
  await until(page, () => !window.SP.importing() && window.SP.P.takes.length === 1, 90000, 'ein Video geladen');
  await page.evaluate(async () => { for (let i = 0; i < 80; i++) { await window.SP.sleep(250); if (window.SP.P.takes.every(k => ((window.SP.A.get(k.asset) || {}).thumbs || []).length >= 4)) break; } });
  // Bilder über den Knopf „Bilder“ (Schritt 2; seit 3.0.x ein eigener Knopf, M5), in der falschen Reihenfolge ausgewählt
  { const chooser = page.waitForEvent('filechooser'); await page.locator('#ef-bilder').tap(); await (await chooser).setFiles([STRAND, GARTEN, KATER]); await page.locator('#ef-bilder-ok').tap({ timeout: 30000 }); }      // M14: Die Felder gehen von selbst auf
  await until(page, () => Object.values(window.SP.P.assets).filter(m => m.kind === 'image').length === 3 && document.querySelectorAll('#ef-bildnr .ef-bildnr-e').length === 3, 30000, 'drei Bilder geladen und in Schritt 2 gezeigt');
  const reihe = await page.evaluate(() => [...document.querySelectorAll('#ef-bildnr .ef-bildnr-e')].map(e => { const c = e.querySelector('canvas'), d = c.getContext('2d').getImageData(c.width >> 1, c.height >> 1, 1, 1).data; return { text: e.textContent.trim(), farbe: d[1] > 120 && d[0] < 90 ? 'grün' : d[0] > 170 && d[1] > 140 ? 'gelb' : d[2] > 150 ? 'blau' : [...d].join(',') }; }));
  check(JSON.stringify(reihe) === JSON.stringify([{ text: 'Bild 1', farbe: 'grün' }, { text: 'Bild 2', farbe: 'gelb' }, { text: 'Bild 3', farbe: 'blau' }]), 'V14 Schritt 2 zeigt deine Bilder mit ihren Nummern, in der Reihenfolge der Aufnahme (nicht der Auswahl)', JSON.stringify(reihe));
  const SATZ = [[0.4, 'Das ist mein erster Satz hier.'], [2.6, 'Regie: Bild einblenden.'], [4.4, 'Hier seht ihr meinen Garten.'], [6.6, 'Regie: Bild zwei sieben Sekunden.'], [9.8, 'Das ist mein Kater auf dem Sofa.'],
    [12.2, 'Er schläft dort fast den ganzen Tag lang.'], [15.0, 'Und er frisst auch wirklich sehr gerne Fisch.'], [18.0, 'Am Abend spielt er dann noch eine Weile.'], [21.5, 'Regie: jetzt Bild Strand groß.'], [24.0, 'Und hier waren wir am Meer.'],
    [26.2, 'Das war ein schöner Tag dort.'], [28.4, 'Regie: zurück.'], [29.6, 'Jetzt ist bald Schluss damit.'], [32.0, 'Regie: Bild eins.'], [33.4, 'Zuletzt noch einmal mein Garten im Sommer.']];
  const WORTE = []; for (const [t0, satz] of SATZ) { let t = t0; for (const w of satz.split(' ')) { const d = 0.12 + w.length * 0.035; WORTE.push({ s: +t.toFixed(3), e: +(t + d).toFixed(3), t: w }); t += d + 0.06; } }
  const a = await page.evaluate(async W => {
    const SP = window.SP, PL = SP.player, namen = id => (SP.P.assets[id] || {}).name || '', haupt = Object.keys(SP.P.assets).find(id => /haupt/.test(namen(id)));
    SP.setWords(haupt, W, 'json');
    const r = await SP.auto.start({ style: 'kino', menge: 'normal', caps: true, export: false, mode: 'sprache', claude: false, imgs: false });
    const L = SP.tlWords().filter(x => !x.hide), bei = t => { const x = L.find(x => x.w.t === t); return x ? +x.t0.toFixed(2) : -1; };
    const bilder = SP.P.images.filter(o => o.auto).map(o => { const z = SP.itemTime(o) || {}; return { name: namen(o.asset), dur: o.dur, layout: o.layout, t0: +(z.t0 || 0).toFixed(2), t1: +(z.t1 || 0).toFixed(2) }; }).sort((p, q) => p.t0 - q.t0);
    // gezeichnet: Mitten in jedem Bild die Farbe oben links in der Ecke (bildfüllend: die Farbe des Bildes; als Karte: das Hauptvideo)
    const ecke = async t => { PL.seek(t); await SP.sleep(350); PL.draw(); const x = document.createElement('canvas'); x.width = 90; x.height = 160; const g = x.getContext('2d', { willReadFrequently: true }); g.drawImage(PL.canvas, 0, 0, 90, 160); const d = g.getImageData(3, 4, 16, 16).data; let R = 0, G = 0, B = 0; for (let i = 0; i < d.length; i += 4) { R += d[i]; G += d[i + 1]; B += d[i + 2]; } const n = d.length / 4; return [Math.round(R / n), Math.round(G / n), Math.round(B / n)]; };
    const farben = []; for (const b of bilder) farben.push(await ecke((b.t0 + b.t1) / 2));
    return { lief: !!r, fehler: SP.auto.err || '', liste: ((SP.P.regie || {}).liste || []).map(e => ({ status: e.status, was: e.was })), videos: r && r.videos, bilder, farben, jetzt: bei('Jetzt'), zuletzt: bei('Zuletzt'), text: L.map(x => x.w.t).join(' ') };
  }, WORTE);
  const leer = { name: '', t0: 0, t1: 0, dur: 0 }, [garten, kater, strand, garten2] = [0, 1, 2, 3].map(i => a.bilder[i] || leer), w = i => (a.liste[i] && a.liste[i].was[0]) || '';
  check(a.lief && a.liste.length === 5 && a.liste.every(e => e.status === 'ok' && !/ging hier nicht/.test(e.was.join(' '))) && a.bilder.length === 4 && a.bilder.map(b => b.name.replace('.png', '')).join(' ') === 'garten kater strand garten' && a.videos && a.videos.fotos === 4
    && !/Regie|Bild|zurück/.test(a.text) && /Hier seht ihr meinen Garten\./.test(a.text) && /Jetzt ist bald Schluss damit\./.test(a.text) && !errors.length,
    'V14 vier Ansagen für Bilder und ein „zurück“: alle umgesetzt, jedes Bild ist das angesagte, die Ansagen sind heraus, was du dazwischen sagst, bleibt', a.liste.map(e => e.status + ': ' + e.was.join('; ')).join(' · ') + (a.fehler ? ' · ' + a.fehler : '') + (errors.length ? ' · Fehler: ' + errors.slice(0, 2).join(' | ') : ''));
  check(garten.dur >= 1.3 && garten.t1 <= kater.t0 - 0.3 && kater.t0 - garten.t1 < 0.6 && garten.dur < 3.9, 'V14 das nächste angesagte Bild beendet das vorige (sonst stünde das erste vier Sekunden und das zweite fände keinen Platz)', JSON.stringify([garten, kater]));
  check(Math.abs(kater.dur - 7) < 0.05 && /^Bild 2 eingeblendet \(7 Sekunden\)$/.test(w(1)), 'V14 „Bild zwei sieben Sekunden“: Das zweite Bild steht sieben Sekunden (die Automatik selbst zeigt Bilder höchstens 4,5)', `${kater.dur} s · ${w(1)}`);
  check(strand.layout === 'voll' && Math.abs(strand.t1 - a.jetzt) < 0.2 && strand.dur > 2 && /^Bild 3 \(„Strand“\) bildfüllend eingeblendet \(bis „zurück“/.test(w(2)) && kater.layout !== 'voll',
    'V14 „jetzt Bild Strand groß“ … „Regie: zurück“: Das Bild mit diesem Namen füllt das Bild und endet am ersten Wort nach „zurück“', `${JSON.stringify(strand)} · erstes Wort danach bei ${a.jetzt} s · ${w(2)}`);
  check(garten2.name === 'garten.png' && Math.abs(garten2.t0 + 0.12 - a.zuletzt) < 0.15 && garten2.dur >= 0.9 && /^Bild 1 eingeblendet/.test(w(4)), 'V14 „Regie: Bild eins“ am Ende: Dasselbe Bild kommt ein zweites Mal, am ersten Wort danach', `${JSON.stringify(garten2)} · Wort bei ${a.zuletzt} s · ${w(4)}`);
  const blau = c => c && c[2] > 150 && c[0] < 90 && c[1] < 110, gelb = c => c && c[0] > 170 && c[1] > 140 && c[2] < 90;
  check(blau(a.farben[2]) && !gelb(a.farben[1]), 'V14 gezeichnet: Das große Bild reicht bis in die Ecke, das Bild ohne „groß“ liegt als Karte auf dem Video', JSON.stringify(a.farben));
  if (fails.length) console.log('     ' + JSON.stringify(a).slice(0, 2600));
  await ctx.close();
}

/* ---------- M1 bis M4: Zurück zum Kern (15. Dezember 2026). Mehrere Videos: die Reihenfolge legt man in Schritt 2 fest;
   ein falsch ausgewähltes nimmt man dort wieder heraus (M4).
   Regie per Ansage ist an und lässt sich auf der Karte ausschalten (M2): Ausgeschaltet bleibt alles Gesagte im Video.
   Drei Videos, ausgewählt in falscher Reihenfolge; in der Mitschrift der Aufnahme steht eine Ansage („Regie: das eben raus.“).
   Mitgeschrieben wird hier nicht (die Mitschrift ist gesetzt), damit der Lauf überall dasselbe ergibt. ---------- */
{
  const alt = (f, alter) => { const t = Date.now() / 1000 - alter; fs.utimesSync(f, t, t); return f; };
  const bunt = (name, farbe, alter) => { const f = path.join(OUT, name); execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `color=c=${farbe}:s=360x640:r=30:d=4`, '-f', 'lavfi', '-i', 'anoisesrc=r=48000:d=4:c=pink:a=0.02:seed=5',
    '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-aac_pns', '0', '-b:a', '128k', '-ac', '2', '-shortest', f]); return alt(f, alter); };
  const SPRACHE = path.join(OUT, 'folge-sprache.mp4'); fs.copyFileSync(path.join(ROOT, 'tools/quality/referenz/sprache.mp4'), SPRACHE); alt(SPRACHE, 3000);
  const ROT = bunt('folge-rot.mp4', '0xd02020', 2000), BLAU = bunt('folge-blau.mp4', '0x2030d0', 1000);
  // Mitschrift der Vergleichsaufnahme; aus „Danach kommen die Untertitel“ wird die Ansage „Regie: das eben raus.“
  const W = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/quality/referenz/sprache-woerter.json'), 'utf8')).woerter.map(w => ({ s: w.s, e: w.e, t: w.t }));
  const d = W.findIndex(w => w.t === 'Danach'); ['Regie:', 'das', 'eben', 'raus.'].forEach((t, i) => { W[d + i].t = t; }); W[d - 1].t += '.'; W[W.findIndex(w => w.t === 'Zuerst') - 1].t += '.';   // der Satz davor: „Zuerst … gibt.“
  const { ctx, page, errors } = await seite();
  // Fassung 2.0.78 hatte „regie: aus“ gemerkt, ohne dass es jemand gewählt hatte: Das zählt nicht mehr
  { const alt = await seite({ regie: 'aus', stil: 'kino' }); const z = await alt.page.evaluate(() => window.SP.einfach.zustand().regie); await alt.ctx.close();
    check(z === 'an', 'M2 Das gemerkte „aus“ aus Fassung 2.0.78 gilt nicht: Die Regie ist an, solange sie niemand auf der Karte ausschaltet', `Regie ${z}`); }
  const karte = await page.evaluate(async () => {
    const root = document.getElementById('einfach'); root.querySelector('#ef-karte').click(); await window.SP.sleep(500);
    const an = () => [...root.querySelectorAll('#ef-regie-schalter .ef-seg button')].map(b => `${b.textContent.trim()}:${b.getAttribute('aria-pressed')}`).join(' ');
    const out = { zuerst: an(), merk: window.SP.einfach.zustand().regie };
    [...root.querySelectorAll('#ef-regie-schalter .ef-seg button')][0].click(); await window.SP.sleep(300);          // ausschalten
    Object.assign(out, { danach: an(), text: (root.querySelector('#ef-regie-schalter p') || {}).textContent || '', aus: window.SP.einfach.zustand().regie, gemerkt: JSON.parse(localStorage.getItem('sp-einfach') || '{}').regieWahl });
    root.querySelector('#ef-karte-ok').click(); await window.SP.sleep(500); return out;
  });
  check(karte.zuerst === 'Aus:false An:true' && karte.merk === 'an' && karte.danach === 'Aus:true An:false' && karte.aus === 'aus' && karte.gemerkt === 'aus' && /bleibt im Video/.test(karte.text),
    'M2 Regie per Ansage ist beim ersten Öffnen an; auf der Karte schaltet man sie mit „Auf Ansagen hören“ aus, und die Karte sagt, was „Aus“ heißt', JSON.stringify(karte));
  await waehlen(page, [BLAU, ROT, SPRACHE]);                       // falsch herum ausgewählt
  await until(page, () => !window.SP.importing() && window.SP.P.takes.length === 3 && document.querySelectorAll('#ef-folge .ef-folge-e').length === 3, 120000, 'drei Videos geladen, Reihenfolge in Schritt 2 gezeigt');
  const liste = () => page.evaluate(() => ({ zeilen: [...document.querySelectorAll('#ef-folge .ef-folge-e')].map(e => `${e.querySelector('.ef-folge-nr').textContent} ${e.querySelector('b').textContent}`),
    takes: window.SP.P.takes.map(k => (window.SP.P.assets[k.asset].name || '').replace(/\.[^.]+$/, '')), aus: [...document.querySelectorAll('#ef-folge .ef-ib')].map(b => (b.disabled ? '0' : '1')).join(''), bildnr: !!document.getElementById('ef-bildnr') }));
  const vor = await liste();
  check(vor.zeilen.join(' | ') === '1 folge-sprache | 2 folge-rot | 3 folge-blau' && vor.takes.join(' ') === 'folge-sprache folge-rot folge-blau' && vor.aus === '011111101' && !vor.bildnr,
    'M1 Schritt 2 zeigt mehrere Videos als Liste 1, 2, 3 in der Reihenfolge der Aufnahme; das erste lässt sich nicht nach vorn, das letzte nicht nach hinten schieben', JSON.stringify(vor));
  // das dritte nach ganz vorn: zweimal „nach vorn“
  for (let i = 0; i < 2; i++) { await page.locator('#ef-folge .ef-folge-e').filter({ hasText: 'folge-blau' }).locator('.ef-ib').first().tap(); await page.waitForTimeout(250); }
  const nach = await liste();
  check(nach.zeilen.join(' | ') === '1 folge-blau | 2 folge-sprache | 3 folge-rot' && nach.takes.join(' ') === 'folge-blau folge-sprache folge-rot', 'M1 „nach vorn“ stellt um: Liste und Projekt haben die neue Reihenfolge', JSON.stringify(nach));
  // M4: ein falsch ausgewähltes Video wieder herausnehmen, und zurückholen
  await page.locator('#ef-folge .ef-folge-e').filter({ hasText: 'folge-rot' }).locator('.ef-folge-weg').tap(); await page.waitForTimeout(300);
  const weg = await liste(), meldung = await page.evaluate(() => { const t = [...document.querySelectorAll('#toasts .toast')].pop(); return t ? { text: t.querySelector('span').textContent, knopf: (t.querySelector('.toast-btn') || {}).textContent || '' } : null; });
  check(weg.zeilen.join(' | ') === '1 folge-blau | 2 folge-sprache' && weg.takes.join(' ') === 'folge-blau folge-sprache' && !!meldung && meldung.text === 'Video entfernt.' && meldung.knopf === 'Rückgängig',
    'M4 Das Kreuz nimmt ein Video aus der Liste und aus dem Projekt; eine Meldung bietet „Rückgängig“ an', JSON.stringify({ zeilen: weg.zeilen, takes: weg.takes, meldung }));
  await page.locator('#toasts .toast-btn').last().tap(); await page.waitForTimeout(300);
  const wieder = await liste(), da = await page.evaluate(() => { const SP = window.SP, id = Object.keys(SP.P.assets).find(x => /folge-rot/.test(SP.P.assets[x].name)), A = id && SP.A.get(id); return !!(A && A.env && A.env.length); });
  check(wieder.zeilen.join(' | ') === '1 folge-blau | 2 folge-sprache | 3 folge-rot' && wieder.takes.join(' ') === 'folge-blau folge-sprache folge-rot' && da, 'M4 „Rückgängig“ holt das Video an seine Stelle zurück, mit Bild und Ton', JSON.stringify({ zeilen: wieder.zeilen, da }));
  // Namen vom Handy („VID_20261217_154512345“): In der Liste steht die Zeit der Aufnahme, wie man sie sagt, mit Sekunden, wenn zwei
  // in derselben Minute liegen; andere Namen bleiben (Politur, 17. Dezember 2026). Danach dasselbe mit heute, gestern und vor drei
  // Tagen (Z7), dann wieder die alten Namen
  const handyNamen = await page.evaluate(async () => {
    const SP = window.SP, ids = SP.P.takes.map(k => k.asset), alt = ids.map(id => SP.P.assets[id].name), neu = ['VID_20261217_154512345.mp4', 'PXL_20261217_154530999.TS.mp4', 'Mein Garten.mp4'];
    const zeilen = async () => { SP.emit('asset', SP.A.get(ids[0])); await SP.sleep(500); return [...document.querySelectorAll('#ef-folge .ef-folge-e b')].map(b => b.textContent); };
    ids.forEach((id, i) => { SP.P.assets[id].name = neu[i]; }); const z = await zeilen();
    const zz = x => String(x).padStart(2, '0'), vor = n => { const d = new Date(); d.setDate(d.getDate() - n); return `VID_${d.getFullYear()}${zz(d.getMonth() + 1)}${zz(d.getDate())}_0709080${n}.mp4`; }, d3 = new Date(); d3.setDate(d3.getDate() - 3);
    ids.forEach((id, i) => { SP.P.assets[id].name = vor([0, 1, 3][i]); }); const nah = await zeilen(), tag = d3.toLocaleDateString('de-DE', { weekday: 'long' });
    ids.forEach((id, i) => { SP.P.assets[id].name = alt[i]; }); return { z, nah, tag, zurueck: await zeilen() };
  });
  check(/^17\. Dezember( \d{4})?, 15:45:12 \| 17\. Dezember( \d{4})?, 15:45:30 \| Mein Garten$/.test(handyNamen.z.join(' | ')) && handyNamen.nah.join(' | ') === `heute, 07:09 | gestern, 07:09 | ${handyNamen.tag}, 07:09` && handyNamen.zurueck.join(' | ') === 'folge-blau | folge-sprache | folge-rot',
    'M1/Z7 Namen vom Handy: In der Liste steht statt „VID_20…“, wann aufgenommen wurde, wie man es sagt („heute“, „gestern“, der Wochentag, „17. Dezember“), andere Namen bleiben', JSON.stringify(handyNamen));
  // „Los geht’s“ mit gesetzter Mitschrift
  await page.evaluate(W => { const SP = window.SP, id = Object.keys(SP.P.assets).find(x => /folge-sprache/.test(SP.P.assets[x].name)); SP.setWords(id, W, 'json'); if (SP.asr) SP.asr.start = async () => false; }, W);
  await page.locator('#ef-los').first().tap();
  // Bis die Automatik durch ist: Danach schreibt der einfache Weg das Video (ab 75 %); das braucht diese Messung nicht
  await until(page, () => { const w = window.SP.einfach.arbeit(); return window.SP.einfach.bildschirm() === 'fertig' || !!(w && w.p >= 0.75); }, 300000, 'die Automatik ist durch');
  const lage = () => page.evaluate(() => { const SP = window.SP, name = id => (SP.P.assets[id].name || '').replace(/\.[^.]+$/, ''), folge = []; for (const g of SP.tl.segs) { const n = name(g.asset); if (folge[folge.length - 1] !== n) folge.push(n); }
    const w = SP.einfach.arbeit(); return { durch: SP.einfach.bildschirm() === 'fertig' || !!(w && w.p >= 0.75), folge, text: SP.tlWords().filter(x => !x.hide).map(x => x.w.t).join(' '), ansagen: ((SP.P.regie || {}).liste || []).length, zeile: !!document.getElementById('ef-ansagen'), dauer: +SP.tl.dur.toFixed(1) }; });
  const fertig = await lage();
  if (await page.evaluate(() => window.SP.einfach.bildschirm() !== 'fertig')) { await page.locator('#ef-abbrechen').first().tap(); await until(page, () => !window.SP.einfach.arbeit(), 60000, 'Schreiben abgebrochen'); }
  check(fertig.durch && fertig.folge.join(' ') === 'folge-blau folge-sprache folge-rot', 'M1 Das fertige Video hängt die Videos in der festgelegten Reihenfolge aneinander', `${fertig.folge.join(', ')}; ${fertig.dauer} s`);
  check(/Kurzvideo machst\. Zuerst .* Längen gibt\. Regie: das eben raus\. Wort für Wort/.test(fertig.text) && fertig.ansagen === 0 && !fertig.zeile && !errors.length, 'M2 Ausgeschaltet bleibt alles Gesagte im Video: die Ansage und der Satz davor stehen drin, es gibt keine Zeile „Deine Ansagen“',
    `Ansagen ${fertig.ansagen}; … ${(fertig.text.match(/Pausen heraus.{0,70}/) || [''])[0]} …${errors.length ? ' Fehler: ' + errors.join(' | ') : ''}`);
  // Gegenprobe: dasselbe Projekt mit eingeschalteter Regie (so startet der einfache Weg die Automatik, solange der Schalter auf „An“ steht)
  const an = await page.evaluate(async () => { const SP = window.SP, r = await SP.auto.start({ style: 'kino', menge: 'normal', caps: true, export: false, mode: 'auto', regie: true });
    return { lief: !!r, text: SP.tlWords().filter(x => !x.hide).map(x => x.w.t).join(' '), liste: ((SP.P.regie || {}).liste || []).map(e => e.status) }; });
  check(an.lief && !/Regie|Zuerst|Längen gibt/.test(an.text) && /Kurzvideo machst\. Wort für Wort/.test(an.text) && an.liste.join(' ') === 'ok', 'M3 Gegenprobe mit eingeschalteter Regie: dieselbe Ansage wird umgesetzt (der Satz davor und die Ansage sind heraus)', `${an.liste.join(' ')}; … ${(an.text.match(/Kurzvideo machst.{0,60}/) || [''])[0]} …`);
  if (fails.length) console.log('     ' + JSON.stringify({ karte, vor, nach, fertig, an }).slice(0, 2400));
  await ctx.close();
}

const NUR = process.env.SP_NUR || '';
if (NUR === 'laden') { await browser.close(); server.close(); console.log(fails.length ? `\n${fails.length} Prüfung(en) nicht bestanden.` : '\nLaden: alle Prüfungen bestanden.'); process.exit(fails.length ? 1 : 0); }   // nur das Laden (zum Nachmessen)

/* ---------- G2 bis G4, L3: einfacher Weg sichtbar und verdeckt ---------- */
const lauf = async verdeckt => {
  const { ctx, page, errors } = await seite();
  await waehlen(page, VIDEO);
  await until(page, () => window.SP.einfach.bildschirm() === 'stil', 10000, 'Stil');
  // L3: sofort tippbar, auch während das Video gelesen wird
  const sofort = await page.evaluate(() => { const b = document.getElementById('ef-los'); return { da: !!b, an: !!b && !b.disabled, laedt: !!window.SP.importing() }; });
  const t0 = Date.now();
  await page.locator('#ef-los').first().tap();
  const arbeit = await until(page, () => window.SP.einfach.bildschirm() === 'arbeit', 10000, 'Arbeit');
  if (verdeckt) await page.evaluate(() => window.__hg.set(true));
  const fertig = await until(page, () => !window.SP.einfach.arbeit(), 1500000, 'fertig');
  const sek = (Date.now() - t0) / 1000;
  const blind = verdeckt ? await page.evaluate(() => { const v = document.querySelector('#einfach video'); return { vis: document.visibilityState, screen: window.SP.einfach.bildschirm(), laeuft: v ? !v.paused : null }; }) : null;
  await new Promise(r => setTimeout(r, 2500));                    // die Meldung „fertig“ an die App kommt gut eine Sekunde nach der Arbeit
  if (verdeckt) await page.evaluate(() => window.__hg.set(false));
  await new Promise(r => setTimeout(r, 600));
  const s = await stand(page);
  let spielt = null;
  if (verdeckt && s.screen === 'fertig') spielt = await page.evaluate(async () => { const v = document.querySelector('#einfach video'); if (!v) return { da: false }; await new Promise(ok => { if (v.readyState >= 1) ok(); else { v.addEventListener('loadedmetadata', ok, { once: true }); setTimeout(ok, 8000); } }); await new Promise(ok => setTimeout(ok, 700)); return { da: true, dur: v.duration, w: v.videoWidth, h: v.videoHeight, laeuft: !v.paused || v.currentTime > 0 }; });
  await ctx.close();
  return { sofort, arbeit, fertig, sek, blind, spielt, errors, ...s };
};
const LEER = { sofort: { da: true, an: true }, work: [], bildschirmAn: [], errors: [], pruefung: [], kept: [], hg: {} };
const KURZ = NUR === 'speicher' || NUR === 'l3' || NUR === 'g7';
const A = KURZ ? LEER : await lauf(false), B = KURZ ? LEER : await lauf(true);
fs.writeFileSync(path.join(OUT, 'hintergrund.json'), JSON.stringify({ laden: { sichtbar: l1, verdeckt: l2, tonBytes }, sichtbar: { ...A, url: undefined }, verdeckt: { ...B, url: undefined } }, null, 1));

if (!KURZ) {
check(A.sofort.da && A.sofort.an && B.sofort.an, 'L3 „Los geht’s“ ist sofort da, ohne die Meldung „ließ sich nicht öffnen“ dazwischen', A.sofort.laedt || B.sofort.laedt ? 'während das Video noch gelesen wurde' : 'das Video war schon gelesen');
check(A.arbeit && A.fertig && A.screen === 'fertig' && A.video && !A.pruefung.length, 'Sichtbar: einfacher Weg läuft bis zum fertigen Video', `${A.sek.toFixed(0)} s`);
check(B.arbeit && B.fertig && B.blind && B.blind.vis === 'hidden', 'G2 verdeckt: einfacher Weg läuft bis zum Ende, ohne dass die Seite sichtbar wird', `${B.sek.toFixed(0)} s, ${B.hg.raf} Bildtakte und ${B.hg.timer} Zeitgeber wurden zurückgehalten`);
const gleich = JSON.stringify(A.kept) === JSON.stringify(B.kept) && A.frames === B.frames && A.woerter === B.woerter && A.karten === B.karten && !!A.video && !!B.video && A.video.frames === B.video.frames && A.video.w === B.video.w && A.video.h === B.video.h && Math.abs(A.video.dur - B.video.dur) < 0.002;
check(gleich, 'G2 verdeckt: gleiches Ergebnis wie sichtbar (Schnitte, Wörter, Untertitel, Bilder und Länge des Videos)', `Schnitte ${JSON.stringify(B.kept)}, ${B.woerter} Wörter, ${B.karten} Karten, ${B.video ? B.video.frames + ' Bilder' : 'kein Video'}`);
check(!!B.video && !B.pruefung.length, 'G2 verdeckt: das Video besteht die Prüfung der Seite', B.pruefung.join('; '));
check(A.unten && A.unten.oben >= 0.6 && A.unten.unten <= 0.79, 'K1 Untertitel stehen unter dem Gesicht: zwischen 60 % und 79 % der Höhe', A.unten ? `von ${(A.unten.oben * 100).toFixed(0)} % bis ${(A.unten.unten * 100).toFixed(0)} %` : '');
const grenze = Math.max(A.sek * 1.25, A.sek + 20);
check(B.sek <= grenze, 'G2 verdeckt: höchstens 25 % langsamer als sichtbar (oder 20 s)', `${B.sek.toFixed(0)} s verdeckt, ${A.sek.toFixed(0)} s sichtbar, Grenze ${grenze.toFixed(0)} s`);
// G3: Meldungen an die App
for (const [name, R] of [['sichtbar', A], ['verdeckt', B]]) {
  const W = R.work, an = W.filter(x => x.on), aus = W.filter(x => !x.on), ps = an.map(x => x.p).filter(p => p >= 0);
  const steigt = ps.every((p, i) => !i || p >= ps[i - 1]);
  check(W.length >= 4 && W[0].on && aus.length === 1 && !W[W.length - 1].on, `G3 ${name}: die App erfährt Beginn und genau ein Ende`, `${an.length} Meldungen „arbeitet“, ${aus.length} „fertig“`);
  check(ps.length >= 3 && steigt && ps[ps.length - 1] >= 90, `G3 ${name}: der Fortschritt steigt bis ans Ende`, `${ps[0]} % … ${ps[ps.length - 1]} %, ${new Set(an.map(x => x.text)).size} Schritte in Worten`);
  check(aus.length === 1 && aus[0].title === 'Dein Clip ist fertig', `G3 ${name}: am Ende „Dein Clip ist fertig“`, aus[0] ? aus[0].title : '');
  check(R.bildschirmAn.length >= 2 && !R.bildschirmAn[R.bildschirmAn.length - 1].on, `G3 ${name}: der Bildschirm darf danach wieder ausgehen`);
}
// G4: zurück im Vordergrund
check(B.screen === 'fertig' && B.spielt && B.spielt.da && B.spielt.dur > 1 && B.spielt.w > 0, 'G4 zurück im Vordergrund: Bildschirm „fertig“, das Video lässt sich abspielen', B.spielt ? `${B.spielt.w}×${B.spielt.h}, ${(B.spielt.dur || 0).toFixed(1)} s` : B.screen);
// E10, verdeckt: Wird im Hintergrund fertig gerechnet, bleibt der Clip still (kein Ton aus der Tasche) und läuft los, sobald man zurückkommt
check(B.blind && B.blind.laeuft === false && B.spielt && B.spielt.laeuft === true, 'E10 verdeckt fertig geworden: Der Clip läuft nicht los, solange die Seite verdeckt ist, und beginnt von selbst, sobald sie wieder zu sehen ist', `verdeckt: ${B.blind ? (B.blind.laeuft ? 'läuft' : 'still') : '–'}, zurück: ${B.spielt ? (B.spielt.laeuft ? 'läuft' : 'still') : '–'}`);
check(!A.errors.length && !B.errors.length, 'Beide Läufe ohne Fehler der Seite', [...A.errors, ...B.errors].slice(0, 3).join(' | '));

}

/* ---------- L3: „Los geht’s“ während das Video noch gelesen wird ---------- */
if (NUR !== 'speicher') {
  const { ctx, page } = await seite();
  // Das Lesen dauert so einige Sekunden. Ob danach die Automatik beginnt, zählt ihr Aufruf (ohne Sprache ist sie sofort wieder fertig)
  await page.evaluate(() => { window.__lese.bremse = 300; window.__auto = 0; const st = window.SP.auto.start; window.SP.auto.start = function (...a) { window.__auto++; return st.apply(this, a); }; });
  await waehlen(page, LANG);
  await until(page, () => window.SP.einfach.bildschirm() === 'stil', 10000, 'Stil');
  const vor = await page.evaluate(() => { const b = document.getElementById('ef-los'); return { an: !!b && !b.disabled, laedt: !!window.SP.importing(), fehler: /nicht öffnen/.test(document.getElementById('einfach').innerText), titel: (document.querySelector('.ef-mittel-t') || {}).textContent || '' }; });
  await page.locator('#ef-los').first().tap();
  const arbeit = await until(page, () => window.SP.einfach.bildschirm() === 'arbeit', 5000, 'Arbeit');
  await until(page, () => !!window.SP.importing(), 5000, 'das Lesen beginnt');      // gebremst kommt erst der Kopf der Datei, dann das Video
  const beim = await page.evaluate(() => ({ laedt: !!window.SP.importing(), a: window.SP.einfach.arbeit(), text: (document.getElementById('ef-gehoert-t') || {}).textContent || '' }));
  const frueh = await page.evaluate(() => window.__auto);                    // solange gelesen wird, darf die Automatik nicht laufen
  const weiter = frueh === 0 && await until(page, () => !window.SP.importing() && window.__auto === 1, 120000, 'Automatik beginnt nach dem Lesen');
  check(vor.an && /wird geladen/.test(vor.titel) && !vor.fehler && arbeit && beim.laedt && beim.a && /gelesen/.test(beim.a.text) && weiter, 'L3 „Los geht’s“ ist tippbar, während das Video noch gelesen wird; danach beginnt die Automatik von selbst', `Titel „${vor.titel}“, Schritt „${beim.a ? beim.a.text : ''}“` + (weiter && arbeit && vor.an && beim.laedt ? '' : ' · ' + JSON.stringify({ vor, arbeit, beim, weiter, jetzt: await page.evaluate(() => ({ imp: window.SP.importing(), auto: !!(window.SP.auto && window.SP.auto.run), screen: window.SP.einfach.bildschirm(), takes: window.SP.P.takes.length, a: window.SP.einfach.arbeit() })) })));
  await page.evaluate(() => { const b = document.getElementById('ef-abbrechen'); if (b) b.click(); });
  await until(page, () => window.SP.einfach.bildschirm() !== 'arbeit', 60000, 'beendet');
  await ctx.close();
}

/* ---------- G5: Abbrechen beendet die Meldung ---------- */
if (!KURZ) {
  const { ctx, page } = await seite();
  await waehlen(page, VIDEO);
  await until(page, () => window.SP.einfach.bildschirm() === 'stil', 10000, 'Stil');
  await page.locator('#ef-los').first().tap();
  await until(page, () => window.__t.work.some(x => x.on), 20000, 'Meldung „arbeitet“');
  await new Promise(r => setTimeout(r, 4000));
  await page.locator('#ef-abbrechen').first().tap();
  const aus = await until(page, () => window.__t.work.length > 0 && !window.__t.work[window.__t.work.length - 1].on, 60000, 'Meldung „fertig“ nach Abbrechen');
  const r = await page.evaluate(() => ({ work: window.__t.work, screen: window.SP.einfach.bildschirm(), an: window.__t.screen }));
  const last = r.work[r.work.length - 1] || {};
  check(aus && r.screen === 'stil' && last.title !== 'Dein Clip ist fertig', 'G5 Abbrechen: die Meldung an die App endet, ohne „fertig“ zu behaupten', `Bildschirm „${r.screen}“, Hinweis „${last.title || ''}“`);
  await ctx.close();
}

/* ---------- G7, E10: Am gesperrten Handy fertig geworden. MainActivity hält die Ansicht dabei sichtbar: document.visibilityState sagt
   „visible“, und nur die App-Hülle weiß, dass niemand hinsieht (vorn()). ---------- */
if (!KURZ || NUR === 'g7') {
  const { ctx, page, errors } = await seite();
  await page.evaluate(() => { window.__vorn = true; window.SPAppNative.vorn = () => window.__vorn; });
  const KLEIN = path.join(OUT, 'g7.mp4'); execFileSync('ffmpeg', ['-v', 'error', '-y', '-t', '2.5', '-i', path.join(ROOT, 'tools/quality/referenz/sprache.mp4'), '-vf', 'scale=360:-2', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26', '-pix_fmt', 'yuv420p', '-c:a', 'aac', KLEIN]);
  const clips = () => page.evaluate(() => Object.values(window.__t.saves).filter(s => s.done && s.mime === 'video/mp4').length), lage7 = () => page.evaluate(() => { const v = document.querySelector('#einfach video'); return { vis: document.visibilityState, laeuft: !!v && !v.paused, knopf: (document.getElementById('ef-sichern') || {}).textContent || '', teilen: getComputedStyle(document.getElementById('ef-teilen')).backgroundColor }; });
  await waehlen(page, KLEIN); await until(page, () => window.SP.einfach.bildschirm() === 'stil', 10000, 'Stil'); await until(page, () => !window.SP.importing(), 60000, 'gelesen');
  await page.locator('#ef-los').first().tap(); await until(page, () => window.SP.einfach.bildschirm() === 'arbeit', 10000, 'Arbeit');
  await page.evaluate(() => { window.__vorn = false; });
  const fertig7 = await until(page, () => window.SP.einfach.bildschirm() === 'fertig' && !window.SP.einfach.arbeit(), 900000, 'fertig'); await new Promise(r => setTimeout(r, 3500));
  const n1 = await clips(), Z1 = await lage7(), ende = await page.evaluate(() => window.__t.work.filter(x => !x.on).slice(-1)[0] || {});
  await page.evaluate(() => { window.__vorn = true; }); const los7 = await until(page, () => { const v = document.querySelector('#einfach video'); return !!v && !v.paused && v.currentTime > 0; }, 6000, 'Clip läuft'), Z2 = await lage7();
  check(fertig7 && n1 === 1 && Z1.vis === 'visible' && !Z1.laeuft && los7 && /Gesichert/.test(Z2.knopf) && Z2.teilen === 'rgb(242, 189, 59)' && ende.title === 'Dein Clip ist fertig' && /Galerie/.test(ende.text || ''),
    'G7/E10 am gesperrten Handy fertig geworden: Der Clip liegt schon in der Galerie, die Mitteilung sagt es, und er läuft erst los, wenn die App wieder vorn ist', `${n1} Datei gesichert; „${ende.title}: ${ende.text}“; gesperrt: ${Z1.laeuft ? 'läuft' : 'still'}, zurück: ${los7 ? 'läuft' : 'still'}`);
  // im Vordergrund fertig: nichts wird von selbst gesichert; zwei schnelle Tipps legen den Clip einmal ab
  await page.evaluate(() => { window.__t.saves = {}; }); await page.evaluate(() => window.SP.einfach.zurueck()); await until(page, () => window.SP.einfach.bildschirm() === 'start', 8000, 'Start'); await waehlen(page, KLEIN); await until(page, () => window.SP.einfach.bildschirm() === 'stil' && !window.SP.importing(), 60000, 'Stil'); await page.locator('#ef-los').first().tap(); await until(page, () => window.SP.einfach.bildschirm() === 'arbeit', 10000, 'Arbeit');
  const fertig8 = await until(page, () => window.SP.einfach.bildschirm() === 'fertig' && !window.SP.einfach.arbeit(), 900000, 'fertig'); await new Promise(r => setTimeout(r, 1500)); const n2 = await clips();
  await page.evaluate(() => { const b = document.getElementById('ef-sichern'); b.click(); b.click(); }); await new Promise(r => setTimeout(r, 2500)); const n3 = await clips();
  check(fertig8 && n2 === 0 && n3 === 1 && !errors.length, 'G7 im Vordergrund fertig geworden: Gesichert wird erst mit „Clip sichern“, und zwei schnelle Tipps legen ihn einmal ab', `vor dem Tipp ${n2}, nach zwei Tipps ${n3}${errors.length ? ' · ' + errors[0] : ''}`);
  await ctx.close();
}

/* ---------- P1: Kopien der Videos nur für die letzten drei Projekte ---------- */
if (NUR !== 'l3') {
  const { ctx, page } = await seite();
  const dateien = () => page.evaluate(() => new Promise(ok => { const r = indexedDB.open('schnittplatz', 1); r.onupgradeneeded = () => r.transaction.abort(); r.onerror = () => ok(null); r.onsuccess = () => { const d = r.result, q = d.transaction('dateien', 'readonly').objectStore('dateien').getAllKeys(); q.onsuccess = () => { d.close(); ok(q.result); }; q.onerror = () => { d.close(); ok(null); }; }; }));
  // fünf kleine Videos nacheinander: Im einfachen Modus ist jedes ein neues Projekt
  for (let i = 0; i < 5; i++) {
    const f = path.join(OUT, `speicher-${i}.mp4`);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=320x568:r=30', '-f', 'lavfi', '-i', `sine=f=${200 + i * 60}:r=48000`, '-t', String(2 + i * 0.4), '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', f]);
    if (i) await page.evaluate(() => window.SP.einfach.zurueck());
    await until(page, () => window.SP.einfach.bildschirm() === 'start', 5000, 'Start');
    await waehlen(page, f);
    await until(page, () => window.SP.P.takes.length === 1 && !window.SP.importing() && window.SP.P.name !== 'Neues Projekt', 30000, 'Video ' + (i + 1));
    const id = await page.evaluate(() => window.SP.P.takes[0].asset);
    for (let q = 0; q < 40; q++) { const k = await dateien(); if (k && k.includes(id)) break; await new Promise(r => setTimeout(r, 150)); }   // die Kopie ist geschrieben
    await page.evaluate(() => window.SP.store.flush()); await new Promise(r => setTimeout(r, 900));
  }
  const k = await dateien(), r = await page.evaluate(async () => ({ projekte: (await window.SP.store.all()).length, offen: window.SP.P.takes[0].asset }));
  check(!!k && k.length <= 3 && k.includes(r.offen) && r.projekte >= 5, 'P1 nach fünf Videos: Kopien nur für die letzten drei Projekte, alle Projekte bleiben in der Liste', `${k ? k.length : '?'} Kopien, ${r.projekte} Projekte`);
  await ctx.close();
}

await browser.close(); server.close();
fs.writeFileSync(path.join(OUT, 'hintergrund.json'), JSON.stringify({ laden: { sichtbar: l1, verdeckt: l2, tonBytes }, sichtbar: { ...A, url: undefined }, verdeckt: { ...B, url: undefined }, pruefungen: rows }, null, 1));
console.log(fails.length ? `\n${fails.length} Prüfung(en) nicht bestanden.` : '\nAlle Prüfungen bestanden.');
process.exit(fails.length ? 1 : 0);
