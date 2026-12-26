// Misst, ob ein Video ohne Sprecher im fertigen Ton so laut bleibt, wie es aufgenommen wurde (docs/ABNAHME.md, T4):
//   node tools/smoke/ton-ohne-sprecher.mjs
// Anlass (14. Dezember 2026): „Pegel ausgleichen“ hielt das Hintergrundgeräusch eines Videos ohne Sprache für eine sehr
// leise Stimme und drehte es um bis zu 14 dB auf; die Stimmbearbeitung legte noch einmal etwa 7 dB dazu. Und die Automatik
// stellte wegen eines solchen Videos das Entrauschen auf die höchste Stufe, für alle Videos, auch für die Stimme.
// Drei Videos laufen durch die Automatik: die Vergleichsaufnahme A (Stimme), ein Video mit gleichmäßigem Rauschen und eines
// mit unruhigem Geräusch (schwillt alle 0,75 s an und ab, wie Musik oder Brandung). Gemessen wird die Mischung der App: einmal
// vor dem letzten Schritt (der hebt das ganze Video auf −14 LUFS) und einmal danach, so wie der Export sie schreibt.
// Gegenprobe: ein zweiter Lauf mit ausgeschalteter Erkennung. Dieselbe Messung muss dort den alten Fehler zeigen, sonst misst sie nichts.
// Mitgeschrieben wird hier nicht (SP.asr.start gibt „nichts verstanden“), damit der Lauf überall dasselbe ergibt.
import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const DIRS = [path.join(ROOT, 'android/app/src/main/assets'), path.join(ROOT, 'android/model/src/main/assets')];
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', txt: 'text/plain', wasm: 'application/wasm', woff2: 'font/woff2', onnx: 'application/octet-stream', mp4: 'video/mp4', svg: 'image/svg+xml' };
const CHROME = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'].find(p => fs.existsSync(p));
const OUT = path.join(ROOT, 'tools/smoke/out'), REF = path.join(ROOT, 'tools/quality/referenz');
fs.mkdirSync(OUT, { recursive: true });
const CSP = (fs.readFileSync(path.join(ROOT, 'android/app/src/main/java/de/schnittplatz/app/AssetServer.java'), 'utf8').match(/String CSP = "([^"]+)"/) || [])[1];
if (!CSP) { console.error('CSP in AssetServer.java nicht gefunden.'); process.exit(1); }

// Zwei Videos ohne Sprecher. Fester Anfangswert und -aac_pns 0, damit jeder Decoder dasselbe Rauschen liefert (wie in hintergrund.mjs).
const video = (name, farbe, ton) => execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `color=c=${farbe}:s=540x960:r=30:d=6`, '-f', 'lavfi', '-i', ton,
  '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-g', '30', '-c:a', 'aac', '-aac_pns', '0', '-b:a', '192k', '-ar', '48000', '-ac', '2', '-shortest', path.join(OUT, name)]);
video('ohne-sprecher.mp4', '0x208040', 'anoisesrc=r=48000:d=6:c=pink:a=0.02:seed=11');
video('ohne-sprecher-unruhig.mp4', '0x804020', "anoisesrc=r=48000:d=6:c=pink:a=0.3:seed=12,volume='0.1+0.9*abs(sin(PI*t/0.75))':eval=frame");
const DATEI = { 'sprache.mp4': path.join(REF, 'sprache.mp4'), 'ohne-sprecher.mp4': path.join(OUT, 'ohne-sprecher.mp4'), 'ohne-sprecher-unruhig.mp4': path.join(OUT, 'ohne-sprecher-unruhig.mp4') };
const WOERTER = JSON.parse(fs.readFileSync(path.join(REF, 'sprache-woerter.json'), 'utf8')).woerter.map(w => ({ s: w.s, e: w.e, t: w.t }));

const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'), rel = decodeURIComponent(u.pathname).replace(/^\/assets\//, '');
  if (!u.pathname.startsWith('/assets/www/') || rel.includes('..')) { res.writeHead(404).end(); return; }
  const mess = u.pathname.startsWith('/assets/www/_mess/') && DATEI[path.basename(u.pathname)];
  const file = mess || DIRS.map(d => path.join(d, rel)).find(f => fs.existsSync(f) && fs.statSync(f).isFile());
  if (!file) { res.writeHead(404).end(); return; }
  const head = { 'content-type': MIME[path.extname(file).slice(1)] || 'application/octet-stream', 'cache-control': 'no-store' };
  if (file.endsWith('.html')) head['content-security-policy'] = CSP;
  res.writeHead(200, head); fs.createReadStream(file).pipe(res);
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const base = `http://127.0.0.1:${server.address().port}`;

const fails = [];
const check = (ok, what, info = '') => { console.log(`${ok ? 'OK  ' : 'FEHL'} ${what}${info ? ': ' + info : ''}`); if (!ok) fails.push(what); };
const z = (x, n = 1) => (x < 0 ? '−' : '') + Math.abs(x).toFixed(n).replace('.', ',');

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
// Ein Lauf: drei Videos laden, Automatik, dann mischen wie der Export. erkennung=false ist die Gegenprobe: Von Anfang an gilt
// wieder jedes Video mit Ton als Sprecher, so wie vor der Korrektur.
const lauf = async erkennung => {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true }), page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(String(e.message || e)));
  await page.addInitScript(() => {
    try { localStorage.setItem('sp-einfach', JSON.stringify({ aussehen: 2, modus: 'profi' })); } catch (e) {}
    window.SPAppNative = { info: () => '{}', hasKey: () => false, keepScreenOn() {}, immersive() {}, openSettings() {}, work() {}, claude() {}, claudeCancel() {}, askKey() {}, shareLast: () => false };
  });
  await page.goto(`${base}/assets/www/index.html`);
  await page.waitForFunction(() => window.SP && window.SP.ready === true, null, { timeout: 120000 });
  const r = await page.evaluate(async ({ base, W, erkennung }) => {
    const SP = window.SP; SP.startFresh('Ton ohne Sprecher'); const jetzt = Date.now();
    if (!erkennung) SP.hasSpeaker = A => !!(A && A.env);
    const datei = async (f, zeit) => new File([await (await fetch(`${base}/assets/www/_mess/${f}`)).blob()], f, { type: 'video/mp4', lastModified: zeit });
    await SP.importFiles([await datei('sprache.mp4', jetzt - 9000), await datei('ohne-sprecher.mp4', jetzt - 8000), await datei('ohne-sprecher-unruhig.mp4', jetzt - 7000)]);
    const nameVon = id => (SP.P.assets[id] || {}).name || '', ids = Object.keys(SP.P.assets), id = re => ids.find(x => re.test(nameVon(x)));
    const S = id(/^sprache/), N = id(/^ohne-sprecher\./), U = id(/unruhig/);
    const lage = () => Object.fromEntries([['stimme', S], ['rauschen', N], ['unruhig', U]].map(([k, x]) => [k, { sprecher: SP.hasSpeaker(SP.A.get(x)), ausgleich: SP.takeGain(SP.A.get(x)), kurve: !!SP.levelCurve(SP.A.get(x)) }]));
    const ohneText = lage();                                   // noch keine Mitschrift im Projekt
    SP.setWords(S, W, 'json');
    if (SP.asr) SP.asr.start = async () => false;              // hier wird nicht mitgeschrieben
    const lief = await SP.auto.start({ style: 'kino', menge: 'normal', caps: true, export: false, mode: 'auto' });
    const db = v => 20 * Math.log10(Math.max(v, 1e-9));
    // Mischen wie der Export: erst entrauschen (falls gewählt) und die Stimmen einmessen, dann mischen, dann der letzte Schritt
    if (SP.P.audio.nr > 0) await SP.prepareAudio(); await SP.prepareAdapt(); await SP.prepareVoices();
    // Geht die Stimme so in die Mischung, wie sie aufgenommen wurde? (Entrauschen verändert sie: Rest in dB unter der Stimme)
    const AS = SP.A.get(S), a0 = AS.audio.getChannelData(0), c0 = SP.audioOf(AS).getChannelData(0); let rest = null;
    if (c0 !== a0) { let sa = 0, sd = 0; const n = Math.min(a0.length, c0.length); for (let i = 0; i < n; i++) { sa += a0[i] * a0[i]; const d = a0[i] - c0[i]; sd += d * d; } rest = 10 * Math.log10(Math.max(sd, 1e-12) / Math.max(sa, 1e-12)); }
    const b = await SP.mixdown(), L = b.getChannelData(0), R = b.numberOfChannels > 1 ? b.getChannelData(1) : L;
    const L0 = L.slice(), m = SP.master(L, R, { target: SP.P.audio.target, on: SP.P.audio.loud });      // L0: vor dem letzten Schritt
    const segs = [];
    for (const g of SP.tl.segs) {
      const A = SP.A.get(g.asset); if (!A || !A.audio || g.t1 - g.t0 < 2 || Math.abs((g.b - g.a) - (g.t1 - g.t0)) > 0.01) continue;
      const X = A.audio.getChannelData(0), sr = A.audio.sampleRate, rand = 0.6, n = Math.floor((g.t1 - g.t0 - 2 * rand) * 48000), o0 = Math.round((g.t0 + rand) * 48000);   // A.audio: die Aufnahme selbst
      const an = i => { const x = (g.a + rand + i / 48000) * sr, k = Math.floor(x), f = x - k; return k < 0 || k + 1 >= X.length ? 0 : X[k] * (1 - f) + X[k + 1] * f; };
      let so = 0, ss = 0, sm = 0; for (let i = 0; i < n; i++) { const q = an(i); ss += q * q; so += L[o0 + i] * L[o0 + i]; sm += L0[o0 + i] * L0[o0 + i]; }
      // Zeitversatz zur Aufnahme: beste Übereinstimmung im Bereich ±10 ms (nur für Videos ohne Stimmbearbeitung sinnvoll)
      let lag = null; if (!SP.hasSpeaker(A)) { const m2 = Math.min(n, 24000); let best = -Infinity; for (let d = -480; d <= 480; d++) { let c = 0; for (let i = 0; i < m2; i += 2) c += an(i) * L[o0 + i + d]; if (c > best) { best = c; lag = d; } } }
      segs.push({ was: g.asset === S ? 'stimme' : g.asset === N ? 'rauschen' : 'unruhig', dauer: +(g.t1 - g.t0).toFixed(2), quelle: db(Math.sqrt(ss / n)), mischung: db(Math.sqrt(sm / n)), fertig: db(Math.sqrt(so / n)), lag });
    }
    return { lief: !!lief, fehler: (SP.auto && SP.auto.err) || '', rest, ohneText, mitText: lage(), vorher: m.before, nachher: m.after, segs, dauer: SP.tl.dur, ton: { level: SP.P.audio.level, clean: SP.P.audio.clean, loud: SP.P.audio.loud, nr: SP.P.audio.nr } };
  }, { base, W: WOERTER, erkennung });
  await ctx.close(); r.errors = errors; return r;
};
const N = await lauf(true), G = await lauf(false);
await browser.close(); server.close();

const mittel = (M, was, feld) => { const L = M.segs.filter(g => g.was === was); return L.length ? 10 * Math.log10(L.reduce((s, g) => s + Math.pow(10, g[feld] / 10) * g.dauer, 0) / L.reduce((s, g) => s + g.dauer, 0)) : null; };
const bild = M => { const o = {}; for (const w of ['stimme', 'rauschen', 'unruhig']) { const q = mittel(M, w, 'quelle'), m = mittel(M, w, 'mischung'), f = mittel(M, w, 'fertig'); o[w] = q === null ? null : { quelle: q, mischung: m, fertig: f, plus: m - q, schluss: f - m }; } return o; };
const neu = bild(N), alt = bild(G);

check(N.lief && G.lief && !N.fehler && !G.fehler && !N.errors.length && !G.errors.length && N.ton.level && N.ton.clean && N.ton.loud, 'T4 Aufbau: die Automatik lief mit „Pegel ausgleichen“ und Stimmbearbeitung', N.fehler || G.fehler || N.errors.concat(G.errors).join(' | ') || `${z(N.dauer)} s, Lautheit ${z(N.vorher)} → ${z(N.nachher)} LUFS`);
check(neu.stimme && neu.rauschen && neu.unruhig, 'T4 Aufbau: alle drei Videos kommen im fertigen Video vor', N.segs.map(g => `${g.was} ${z(g.dauer)} s`).join(', '));
if (neu.stimme && neu.rauschen && neu.unruhig && alt.rauschen && alt.unruhig) {
  const t = N.mitText;
  check(t.stimme.sprecher && !t.rauschen.sprecher && !t.unruhig.sprecher && t.rauschen.ausgleich === 0 && t.unruhig.ausgleich === 0 && !t.rauschen.kurve && !t.unruhig.kurve && t.stimme.kurve,
    'T4 Die App erkennt die zwei Videos ohne Sprecher und gleicht sie nicht an', `Ausgleich Rauschen ${z(t.rauschen.ausgleich, 0)} dB, unruhiges Geräusch ${z(t.unruhig.ausgleich, 0)} dB (Gegenprobe: ${z(G.mitText.rauschen.ausgleich, 0)} und ${z(G.mitText.unruhig.ausgleich, 0)} dB)`);
  check(N.ton.nr === 0 && N.rest === null && G.ton.nr > 0, 'T4 Die Automatik entrauscht nicht alle Videos, nur weil eines ohne Sprecher dabei ist: die Stimme geht unverändert in die Mischung', `Entrauschen aus (Gegenprobe: Stufe ${z(G.ton.nr, 2)} von höchstens 0,75 für alle Videos${G.rest === null ? '' : G.rest > -3 ? ', Stimme deutlich verändert' : `, Stimme verändert: Unterschied zur Aufnahme ${z(-G.rest)} dB unter der Stimme`})`);
  for (const [w, name] of [['rauschen', 'Gleichmäßiges Rauschen'], ['unruhig', 'Unruhiges Geräusch']]) {
    check(Math.abs(neu[w].plus) <= 0.5, `T4 ${name}: die Mischung lässt es so laut, wie es aufgenommen wurde (höchstens 0,5 dB Abweichung)`, `Aufnahme ${z(neu[w].quelle)} dBFS, in der Mischung ${z(neu[w].mischung)} dBFS; der letzte Schritt hebt das ganze Video um ${z(neu[w].schluss)} dB, fertig ${z(neu[w].fertig)} dBFS`);
    const a0 = neu.stimme.quelle - neu[w].quelle, a1 = neu.stimme.fertig - neu[w].fertig;
    check(a1 >= a0 - 1, `T4 ${name}: bleibt mindestens so weit unter der Stimme wie in den Aufnahmen`, `Abstand in den Aufnahmen ${z(a0)} dB, im fertigen Video ${z(a1)} dB`);
    const lags = N.segs.filter(g => g.was === w).map(g => g.lag);
    check(lags.length && lags.every(d => Math.abs(d) <= 1), `T4 ${name}: Ton nicht gegen das Bild verschoben`, `Versatz ${lags.map(d => (d / 48).toFixed(2).replace('.', ',')).join(', ')} ms`);
    check(alt[w].plus >= 10, `T4 Gegenprobe ${name}: ohne die Erkennung zeigt dieselbe Messung den alten Fehler (mindestens 10 dB zu laut)`, `${z(alt[w].plus)} dB zu laut, fertig bei ${z(alt[w].fertig)} dBFS`);
  }
  check(Math.abs(neu.stimme.mischung - alt.stimme.mischung) <= 0.5, 'T4 Die Stimme bleibt so laut wie vor der Korrektur (in der Mischung höchstens 0,5 dB Unterschied)', `Stimme in der Mischung ${z(neu.stimme.mischung, 2)} dBFS, ohne die Erkennung ${z(alt.stimme.mischung, 2)} dBFS; fertig ${z(neu.stimme.fertig)} dBFS`);
  const o = N.ohneText;
  check(o.stimme.sprecher && !o.rauschen.sprecher, 'T4 Ohne Mitschrift: gleichmäßiges Rauschen gilt trotzdem nicht als Sprecher, die Stimme schon', `unruhiges Geräusch ohne Mitschrift: ${o.unruhig.sprecher ? 'gilt als Sprecher (bekannte Grenze, siehe docs/ABNAHME.md)' : 'gilt nicht als Sprecher'}`);
}
console.log(fails.length ? `\n${fails.length} Prüfung(en) nicht bestanden:\n  ` + fails.join('\n  ') : '\nTon ohne Sprecher: alle Prüfungen bestanden.');
process.exit(fails.length ? 1 : 0);
