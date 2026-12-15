// Misst, ob die Stimmbearbeitung den Raum in Sprechpausen lauter macht (docs/ABNAHME.md, T5):
//   node tools/smoke/ton-pausen.mjs
// Anlass (15. Dezember 2026): In Ibos fertigem Video lag in jeder Sprechpause ein Rauschen nur rund 20 dB unter der Stimme.
// Nachgemessen: Der Kompressor der Stimmbearbeitung hebt alles Leise um rund 7 dB an, also auch den Raum zwischen den Sätzen.
// Jetzt senkt die App Sprechpausen vor dem Kompressor ab (SP.pauseCurve): so viel, wie er anhebt, bei lautem Raum mehr
// (höchstens 16 dB; ohne Mitschrift höchstens 7 dB, weil dann kein Wort die leise Sprache schützt).
// Drei Aufnahmen aus tools/quality/make_raum.py: die Vergleichsstimme mit acht Sprechpausen und einem Raumgeräusch
// 35 dB (leiser Raum), 24 dB (lauter Raum) und 60 dB (Studio) unter der Stimme. Jede läuft durch die Automatik; die wählt
// den Ton (auch das Entrauschen). Gemessen wird mit diesem Ton am ungeschnittenen Video, denn die Automatik kürzt Pausen
// auf rund 0,25 s, und in so kurzen Pausen lässt sich der Raum nicht messen. Gemischt wird wie beim Export.
// Gegenprobe: dieselbe Mischung ohne die Absenkung. Sie muss den alten Fehler zeigen, sonst misst die Messung nichts.
// Mitgeschrieben wird hier nicht; die Wortzeiten kommen aus make_raum.py.
import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const DIRS = [path.join(ROOT, 'android/app/src/main/assets'), path.join(ROOT, 'android/model/src/main/assets')];
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', txt: 'text/plain', wasm: 'application/wasm', woff2: 'font/woff2', onnx: 'application/octet-stream', mp4: 'video/mp4' };
const CHROME = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'].find(p => fs.existsSync(p));
const OUT = path.join(ROOT, 'tools/smoke/out');
fs.mkdirSync(OUT, { recursive: true });
const CSP = (fs.readFileSync(path.join(ROOT, 'android/app/src/main/java/de/schnittplatz/app/AssetServer.java'), 'utf8').match(/String CSP = "([^"]+)"/) || [])[1];
if (!CSP) { console.error('CSP in AssetServer.java nicht gefunden.'); process.exit(1); }

console.log(execFileSync('python3', [path.join(ROOT, 'tools/quality/make_raum.py'), path.join(ROOT, 'tools/quality/referenz'), OUT], { encoding: 'utf8' }).trim());
const WOERTER = JSON.parse(fs.readFileSync(path.join(OUT, 'raum-woerter.json'), 'utf8'));

const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'), rel = decodeURIComponent(u.pathname).replace(/^\/assets\//, '');
  if (!u.pathname.startsWith('/assets/www/') || rel.includes('..')) { res.writeHead(404).end(); return; }
  const mess = u.pathname.startsWith('/assets/www/_mess/') && /^raum\d+\.mp4$/.test(path.basename(u.pathname)) && path.join(OUT, path.basename(u.pathname));
  const file = mess || DIRS.map(d => path.join(d, rel)).find(f => fs.existsSync(f) && fs.statSync(f).isFile());
  if (!file || !fs.existsSync(file)) { res.writeHead(404).end(); return; }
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
// Ein Lauf je Aufnahme. mischen=false: nur laden und fragen, ob die App absenken würde.
const lauf = async (datei, mischen) => {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true }), page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(String(e.message || e)));
  await page.addInitScript(() => {
    try { localStorage.setItem('sp-einfach', JSON.stringify({ modus: 'profi' })); } catch (e) {}
    window.SPAppNative = { info: () => '{}', hasKey: () => false, keepScreenOn() {}, immersive() {}, openSettings() {}, work() {}, claude() {}, claudeCancel() {}, askKey() {}, shareLast: () => false };
  });
  await page.goto(`${base}/assets/www/index.html`);
  await page.waitForFunction(() => window.SP && window.SP.ready === true, null, { timeout: 120000 });
  const r = await page.evaluate(async ({ base, W, datei, mischen }) => {
    const SP = window.SP, holen = async () => new File([await (await fetch(`${base}/assets/www/_mess/${datei}.mp4`)).blob()], datei + '.mp4', { type: 'video/mp4', lastModified: Date.now() - 5000 });
    SP.startFresh('Sprechpausen'); await SP.importFiles([await holen()]);
    let S = Object.keys(SP.P.assets)[0], A = SP.A.get(S); SP.setWords(S, W, 'json');
    const kurve = () => { const c = SP.pauseCurve(A); return c ? { tiefe: c.tiefe, abstand: c.abstand, raum: c.raum } : null; };
    if (!mischen) return { kurve: kurve(), sprecher: SP.hasSpeaker(A) };
    if (SP.asr) SP.asr.start = async () => false;              // hier wird nicht mitgeschrieben
    const lief = await SP.auto.start({ style: 'kino', menge: 'normal', caps: true, export: false, mode: 'auto' });
    const ton = JSON.parse(JSON.stringify(SP.P.audio)), geschnitten = SP.tl.dur;
    // dasselbe Video ungeschnitten, mit dem Ton der Automatik (ohne Geräusche am Schnitt und am Titel)
    SP.startFresh('Sprechpausen, ganz'); await SP.importFiles([await holen()]); S = Object.keys(SP.P.assets)[0]; A = SP.A.get(S); SP.setWords(S, W, 'json');
    SP.edit('Ton wie die Automatik', P => { Object.assign(P.audio, ton, { sfx: false }); });
    if (SP.P.audio.nr > 0) await SP.prepareAudio(); await SP.prepareAdapt(); await SP.prepareVoices();
    const X = A.audio.getChannelData(0), sr = A.audio.sampleRate, db = v => 10 * Math.log10(Math.max(v, 1e-12));
    const sum = (x, a, b, rate) => { let s = 0; const i0 = Math.max(0, Math.round(a * rate)), i1 = Math.min(x.length, Math.round(b * rate)); for (let i = i0; i < i1; i++) s += x[i] * x[i]; return [s, Math.max(0, i1 - i0)]; };
    const g = SP.tl.segs[0], ganz = SP.tl.segs.length === 1 && Math.abs(g.a) < 0.01 && Math.abs(g.t0) < 0.01;
    // Stimme: in den Wörtern. Raum: mindestens 0,15 s nach einem Wort und 0,08 s vor dem nächsten. Anfänge: die ersten 80 ms eines Wortes nach einer Pause ab 0,5 s.
    const messen = (x, rate) => {
      const sp = [0, 0], ru = [0, 0], je = [], an = []; let t = 0.03;
      const dazu = (o, [s, n]) => { o[0] += s; o[1] += n; };
      W.forEach((w, i) => {
        const a = w.s + 0.02, e = w.e - 0.02; if (e - a >= 0.03) { const q = sum(x, a, e, rate); dazu(sp, q); je.push(db(q[0] / q[1])); }
        if (w.s - 0.08 - t >= 0.06) dazu(ru, sum(x, t, w.s - 0.08, rate));
        if (i && w.s - W[i - 1].e >= 0.5) { const q = sum(x, w.s, w.s + 0.08, rate); an.push(db(q[0] / q[1])); }
        t = Math.max(t, w.e + 0.15);
      });
      return { stimme: db(sp[0] / sp[1]), raum: db(ru[0] / ru[1]), ruhe: ru[1] / rate, je, an };
    };
    const mix = async () => { const b = await SP.mixdown(), L = b.getChannelData(0), R = b.numberOfChannels > 1 ? b.getChannelData(1) : L, L0 = L.slice(), m = SP.master(L, R, { target: SP.P.audio.target, on: SP.P.audio.loud }); return { mischung: messen(L0, 48000), fertig: messen(L, 48000), vorher: m.before, nachher: m.after }; };
    const mit = await mix(), k = kurve();
    const echt = SP.pauseCurve; SP.pauseCurve = () => null; const ohne = await mix(); SP.pauseCurve = echt;      // Gegenprobe
    // Ohne Mitschrift schützt kein Wort die Sprache: Dann muss die Kurve die Pausen allein am Pegel erkennen.
    SP.setWords(S, [], 'json'); const blind = await mix(), kBlind = kurve();
    return { lief: !!lief, fehler: (SP.auto && SP.auto.err) || '', ganz, geschnitten, dauer: SP.tl.dur, ton: { nr: ton.nr, clean: ton.clean, level: ton.level, loud: ton.loud }, kurve: k, kBlind, aufnahme: messen(X, sr), mit, ohne, blind };
  }, { base, W: WOERTER, datei, mischen });
  await ctx.close(); r.errors = errors; return r;
};
const leise = await lauf('raum35', true), laut = await lauf('raum24', true), studio = await lauf('raum60', false);
await browser.close(); server.close();

const abst = m => m.stimme - m.raum;
for (const [name, r] of [['Leiser Raum (35 dB unter der Stimme)', leise], ['Lauter Raum (24 dB unter der Stimme)', laut]]) {
  check(r.lief && !r.fehler && !r.errors.length && r.ganz && r.ton.clean && r.ton.level && r.ton.loud && r.aufnahme.ruhe >= 8, `T5 Aufbau ${name}: Ton der Automatik, Video ungeschnitten gemischt`,
    r.fehler || r.errors.join(' | ') || `Entrauschen ${z(r.ton.nr, 2)}, ${z(r.dauer)} s (geschnitten wären es ${z(r.geschnitten)} s), Raum gemessen in ${z(r.aufnahme.ruhe)} s Pause`);
}
if (leise.lief && laut.lief && leise.ganz && laut.ganz) {
  const q = leise, a0 = abst(q.aufnahme), a1 = abst(q.mit.fertig), a2 = abst(q.ohne.fertig);
  check(q.kurve && a1 >= a0 - 1, 'T5 Leiser Raum: der Raum liegt im fertigen Video mindestens so weit unter der Stimme wie in der Aufnahme (1 dB Spielraum)',
    `Aufnahme ${z(a0)} dB, fertig ${z(a1)} dB (Stimme ${z(q.mit.fertig.stimme)}, Raum ${z(q.mit.fertig.raum)} dBFS); Absenkung in den Pausen ${q.kurve ? z(q.kurve.tiefe) : '–'} dB`);
  check(a2 <= a0 - 3, 'T5 Gegenprobe leiser Raum: ohne die Absenkung zeigt dieselbe Messung den alten Fehler (Raum mindestens 3 dB näher an der Stimme)', `Aufnahme ${z(a0)} dB, fertig ${z(a2)} dB`);
  const p = laut, b0 = abst(p.aufnahme), b1 = abst(p.mit.fertig), b2 = abst(p.ohne.fertig);
  check(p.kurve && b1 >= b0 + 6, 'T5 Lauter Raum: der Raum liegt im fertigen Video mindestens 6 dB weiter unter der Stimme als in der Aufnahme',
    `Aufnahme ${z(b0)} dB, fertig ${z(b1)} dB (Stimme ${z(p.mit.fertig.stimme)}, Raum ${z(p.mit.fertig.raum)} dBFS); Absenkung in den Pausen ${p.kurve ? z(p.kurve.tiefe) : '–'} dB, Entrauschen ${z(p.ton.nr, 2)}`);
  check(b1 - b2 >= 6, 'T5 Gegenprobe lauter Raum: ohne die Absenkung liegt der Raum mindestens 6 dB näher an der Stimme', `ohne ${z(b2)} dB, mit ${z(b1)} dB`);
  check(q.kurve && p.kurve && q.kurve.tiefe <= 16.01 && p.kurve.tiefe <= 16.01 && q.kurve.tiefe < p.kurve.tiefe, 'T5 Die Absenkung richtet sich nach dem Raum und bleibt bei höchstens 16 dB',
    `leiser Raum ${q.kurve ? z(q.kurve.tiefe) : '–'} dB (Abstand laut App ${q.kurve ? z(q.kurve.abstand) : '–'} dB), lauter Raum ${p.kurve ? z(p.kurve.tiefe) : '–'} dB (${p.kurve ? z(p.kurve.abstand) : '–'} dB)`);
  for (const [name, r] of [['leiser Raum', leise], ['lauter Raum', laut]]) {
    const d = r.mit.mischung.je.map((v, i) => v - r.ohne.mischung.je[i]), an = r.mit.mischung.an.map((v, i) => v - r.ohne.mischung.an[i]), mittel = L => L.reduce((s, v) => s + v, 0) / L.length;
    check(Math.abs(r.mit.mischung.stimme - r.ohne.mischung.stimme) <= 0.5 && Math.min(...d) >= -2, `T5 Stimme, ${name}: die Wörter bleiben so laut wie ohne die Absenkung (zusammen höchstens 0,5 dB, kein Wort mehr als 2 dB leiser)`,
      `zusammen ${z(r.mit.mischung.stimme - r.ohne.mischung.stimme, 2)} dB, leisestes Wort ${z(Math.min(...d))} dB, ${d.length} Wörter`);
    check(an.length >= 6 && mittel(an) >= -1 && Math.min(...an) >= -3, `T5 Wortanfänge, ${name}: die ersten 80 ms nach einer Pause sind nicht abgeschnitten (im Mittel höchstens 1 dB leiser, keiner mehr als 3 dB)`,
      `${an.length} Anfänge, im Mittel ${z(mittel(an))} dB, der schlechteste ${z(Math.min(...an))} dB`);
    const db = r.blind.mischung.je.map((v, i) => v - r.ohne.mischung.je[i]), ab = r.blind.mischung.an.map((v, i) => v - r.ohne.mischung.an[i]);
    check(r.kBlind && r.kBlind.tiefe <= 7.01 && abst(r.blind.fertig) >= abst(r.aufnahme) - 1 && Math.abs(r.blind.mischung.stimme - r.ohne.mischung.stimme) <= 0.5 && Math.min(...db) >= -3 && mittel(ab) >= -1.5 && Math.min(...ab) >= -4,
      `T5 Ohne Mitschrift, ${name}: höchstens 7 dB Absenkung, die Pausen erkennt die Kurve am Pegel, der Raum wird nicht lauter als in der Aufnahme, die Sprache bleibt (Wörter zusammen höchstens 0,5 dB, keines mehr als 3 dB leiser; Anfänge im Mittel höchstens 1,5 dB, keiner mehr als 4 dB)`,
      `Absenkung ${r.kBlind ? z(r.kBlind.tiefe) : '–'} dB, Abstand Stimme–Raum ${z(abst(r.blind.fertig))} dB (Aufnahme ${z(abst(r.aufnahme))} dB); Wörter zusammen ${z(r.blind.mischung.stimme - r.ohne.mischung.stimme, 2)} dB, leisestes ${z(Math.min(...db))} dB; Anfänge im Mittel ${z(mittel(ab))} dB, schlechtester ${z(Math.min(...ab))} dB`);
  }
}
check(studio.sprecher && studio.kurve === null && !studio.errors.length, 'T5 Studio (Raum 60 dB unter der Stimme): keine Absenkung, der Ton bleibt, wie er war', studio.kurve ? `Absenkung ${z(studio.kurve.tiefe)} dB` : 'keine');
console.log(fails.length ? `\n${fails.length} Prüfung(en) nicht bestanden:\n  ` + fails.join('\n  ') : '\nSprechpausen: alle Prüfungen bestanden.');
process.exit(fails.length ? 1 : 0);
