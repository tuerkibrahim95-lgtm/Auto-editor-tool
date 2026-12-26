// Ganze Sätze (docs/ABNAHME.md, W2 bis W5): Die Automatik nimmt kein Wort weg, das gesprochen und gewollt ist.
//
//   node tools/smoke/ganze-saetze.mjs                  alles (die Aufnahmen brauchen das Sprachmodell: python3 tools/prepare_assets.py)
//   SP_NUR=korpus node tools/smoke/ganze-saetze.mjs    nur die Versprecher-Suche am Text (ohne Sprachmodell, Sekunden)
//
// Anlass (18. Dezember 2026): In Ibos Testvideo fehlte ein Stück aus „bla bla bla“, und er vermisste Wörter und Satzenden.
// Drei Ursachen, jede hier gemessen und jede mit Gegenprobe, die den alten Fehler zeigen muss (sonst misst sie nichts):
//   W2  Bei Wiederholungen blieb Whisper in einer Schleife hängen. Der Arbeiter brach dort ab, und alles danach im selben
//       Fenster (bis zu 28 s) fehlte in der Mitschrift; die Automatik schnitt die Sprache ohne Wörter dann als Geräusch heraus.
//       Aufnahme W (tools/quality/referenz/sprache-w.mp4): Jeder Satz muss in der Mitschrift stehen.
//   W3  Aufnahme W enthält nur gewollte Wiederholungen. Nach der Automatik ist jedes Wort noch ganz da.
//   W4  Versprecher-Suche am Text (tools/smoke/versprecher-korpus.json): gewollte Wiederholungen („komm, komm, komm“,
//       „wirklich, wirklich“, „und so weiter, und so weiter“) bleiben, echte Versprecher fliegen weiter raus.
//   W5  Leise Satzenden: Aufnahme C mit Satzenden 20 und 26 dB leiser und mit leisen Satzanfängen, dazu Raumrauschen
//       (mit ffmpeg aus sprache-c.mp4). Lag ein leises Ende unter der Schwelle für Sprache, nahm der Pausenschnitt es mit.
//       Nach der Automatik ist jedes Wort ganz da.
// „Ganz da“ heißt: mindestens 97 % des Worts im fertigen Video, dazu die ersten 60 ms und die letzten 80 ms je zu 90 %.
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
const NUR = process.env.SP_NUR || '';
const MODELL = fs.existsSync(path.join(DIRS[1], 'www/asr/decoder_model_merged_quantized.onnx')) && fs.existsSync(path.join(DIRS[1], 'www/asr/vosk/de/dateien.json'));
if (NUR !== 'korpus' && !MODELL) { console.error('Sprachmodell fehlt (python3 tools/prepare_assets.py). Nur den Text prüfen: SP_NUR=korpus'); process.exit(1); }

// Wörter der Vergleichsaufnahmen: Zeiten aus tools/quality/make_speech.py, Sätze aus dem Text (dieselben Wörter, dieselbe Folge)
const ref = stem => {
  const r = JSON.parse(fs.readFileSync(path.join(REF, `${stem}-woerter.json`), 'utf8')), W = r.woerter.map(w => ({ t: w.t, s: w.s, e: w.e }));
  const saetze = r.text.split(/(?<=[.!?])\s+/).map(s => s.match(/[\p{L}\p{N}_]+/gu) || []);
  if (saetze.flat().length !== W.length) throw new Error(`${stem}: Text und Wortliste passen nicht zusammen`);
  let i = 0; const S = saetze.map(s => { const a = i; i += s.length; return [a, i - 1]; });
  return { W, S, dauer: r.dauer };
};

// Aufnahme C mit leisen Satzenden oder -anfängen, dazu gleichmäßiges Raumrauschen (rosa, fester Anfangswert, −62 dBFS)
const leise = (name, welche, faktor) => {
  const { W, S } = ref('sprache-c'), idx = S.map(([a, b]) => (welche === 'ende' ? b : a)), last = S[S.length - 1][1];
  const an = idx.map(i => `between(t,${W[i].s},${i === last ? W[i].e + 0.9 : W[i].e})`).join('+');
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', path.join(REF, 'sprache-c.mp4'), '-filter_complex',
    `[0:a]volume=volume=${faktor}:enable='${an}'[v];anoisesrc=color=pink:amplitude=0.006:sample_rate=48000:seed=7,aformat=channel_layouts=stereo[n];[v][n]amix=inputs=2:duration=first:normalize=0[a]`,
    '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-aac_pns', '0', '-b:a', '160k', path.join(OUT, name)]);
  return idx.map(i => W[i].t);
};
const DATEI = { 'sprache-w.mp4': path.join(REF, 'sprache-w.mp4') };
let leiseWoerter = {};
if (NUR !== 'korpus') {
  leiseWoerter = { 'c-ende-20.mp4': leise('c-ende-20.mp4', 'ende', 0.1), 'c-ende-26.mp4': leise('c-ende-26.mp4', 'ende', 0.05), 'c-anfang-20.mp4': leise('c-anfang-20.mp4', 'anfang', 0.1) };
  for (const f of Object.keys(leiseWoerter)) DATEI[f] = path.join(OUT, f);
}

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
const z = (x, n = 1) => x.toFixed(n).replace('.', ',');
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
const seite = async () => {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true }), page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(String(e.message || e)));
  await page.addInitScript(() => {
    try { localStorage.setItem('sp-einfach', JSON.stringify({ aussehen: 2, modus: 'profi' })); } catch (e) { /* ohne Speicher */ }
    window.SPAppNative = { info: () => '{}', hasKey: () => false, keepScreenOn() {}, immersive() {}, openSettings() {}, work() {}, claude() {}, claudeCancel() {}, askKey() {}, shareLast: () => false };
  });
  await page.goto(`${base}/assets/www/index.html`);
  await page.waitForFunction(() => window.SP && window.SP.ready === true, null, { timeout: 120000 });
  return { ctx, page, errors };
};
const ergebnis = { korpus: null, aufnahmen: {} };

/* ---------- W4: Versprecher-Suche am Text ---------- */
{
  const K = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/smoke/versprecher-korpus.json'), 'utf8'));
  const { ctx, page, errors } = await seite();
  const faelle = [...K.bleibt.map(t => ({ soll: 'bleibt', t })), ...K.weg.map(t => ({ soll: 'weg', t }))];
  const r = await page.evaluate(F => {
    const SP = window.SP, NUM = { 1: 'eins', 2: 'zwei', 3: 'drei', 4: 'vier', 5: 'fünf', 6: 'sechs', 7: 'sieben', 8: 'acht', 9: 'neun', 10: 'zehn', 11: 'elf', 12: 'zwölf' };
    // Wörter wie SP.slipWords: Dauer nach Länge, 20 ms Abstand; „|“ und „/“ sind Pausen von 0,5 und 0,25 s
    return F.map(f => {
      const W = [], soll = []; let t = 0.5, gap = 9;
      for (const tok of f.t.split(/\s+/)) {
        if (tok === '|' || tok === '/') { const d = tok === '|' ? 0.5 : 0.25; gap = (W.length ? gap : 0) + d; t += d; continue; }
        const weg = /^\[.*\]$/.test(tok), raw = weg ? tok.slice(1, -1) : tok, p = SP.plain(raw).replace(/ß/g, 'ss'), d = 0.12 + p.length * 0.055;
        W.push({ k: 'k1', t: NUM[p] || p, raw, s: t, e: t + d, gap: W.length ? gap : 9 }); soll.push(weg); t += d + 0.02; gap = 0.02;
      }
      const dead = SP.findSlips(W, { fillers: SP.P.cut.fillers });
      return { soll: f.soll, text: f.t, ok: dead.every((x, i) => !!x === soll[i]), ist: W.map((w, i) => (dead[i] ? `[${w.raw}]` : w.raw)).join(' ') };
    });
  }, faelle);
  await ctx.close();
  const b = r.filter(x => x.soll === 'bleibt'), w = r.filter(x => x.soll === 'weg');
  check(!errors.length, 'W4 Versprecher-Suche läuft ohne Fehler auf der Seite', errors.slice(0, 2).join(' | '));
  check(b.every(x => x.ok), `W4 Gewollte Wiederholungen bleiben: ${b.filter(x => x.ok).length} von ${b.length} Sätzen ohne Schnitt`, b.filter(x => !x.ok).map(x => x.ist).join(' · '));
  check(w.every(x => x.ok), `W4 Echte Versprecher fliegen raus, genau die Wörter in Klammern: ${w.filter(x => x.ok).length} von ${w.length}`, w.filter(x => !x.ok).map(x => `${x.text} → ${x.ist}`).join(' · '));
  ergebnis.korpus = r;
}

/* ---------- W2, W3, W5: Aufnahmen durch die Automatik ---------- */
// Ein Lauf: Video laden, mitschreiben (Whisper, dann Vosk), Automatik wie im einfachen Weg (ohne Export).
//   schleife: Gegenprobe zu W2, der Arbeiter bricht an der ersten Schleife ab wie vor der Korrektur
//   gegenprobe: danach ein zweiter Lauf der Automatik ohne gehörte Grenzen (Gegenprobe zu W5, Pausen wie vor der Korrektur)
const lauf = async (datei, o = {}) => {
  const { ctx, page, errors } = await seite();
  const r = await page.evaluate(async ({ base, datei, o }) => {
    const SP = window.SP; SP.startFresh('Ganze Sätze');
    if (o.schleife) window.SP_ASR = window.SP_ASR.replace('if (heal >= 3 || ', 'if (heal >= 0 || ');   // wie vorher: Schluss an der ersten Schleife
    const f = new File([await (await fetch(`${base}/assets/www/_mess/${datei}`)).blob()], datei, { type: 'video/mp4' });
    const id = (await SP.importFiles([f])).find(a => a.kind === 'video').id, A = SP.A.get(id);
    SP.asr.lang = 'de';
    const t0 = performance.now(), mit = await SP.asr.start(id, { quiet: true }), sec = (performance.now() - t0) / 1000;
    const last = SP.asr.last || {}, heal = (last.res || []).map(x => x.heal || 0), loop = (last.res || []).some(x => x.loop);
    const auto = async () => {
      const lief = await SP.auto.start({ style: 'kino', menge: 'normal', caps: true, export: false, mode: 'sprache' }), R = SP.auto.res || {};
      const k = SP.P.takes.find(t => t.asset === id);
      return { lief: !!lief || !!R.after, fehler: SP.auto.err || '', kept: k ? k.kept : [], pausen: R.pauses || 0, geraeusche: R.noise || 0,
        schnitte: (R.runs || []).map(x => ({ art: x.kind, text: x.text || '' })) };
    };
    const neu = await auto();
    let alt = null;
    if (o.gegenprobe) { for (const w of SP.P.words[id] || []) delete w.h; alt = await auto(); }
    return { mit, sec, heal, loop, dauer: A.dur, woerter: (SP.P.words[id] || []).map(w => ({ t: w.t, s: w.s, e: w.e })), neu, alt };
  }, { base, datei, o });
  await ctx.close(); r.errors = errors; return r;
};
// Wie viel von [a, b] steht im fertigen Video
const drin = (kept, a, b) => { let s = 0; for (const [x, y] of kept) s += Math.max(0, Math.min(b, y) - Math.max(a, x)); return s / Math.max(1e-6, b - a); };
const angeschnitten = (W, kept) => W.filter(w => drin(kept, w.s, w.e) < 0.97 || drin(kept, w.s, Math.min(w.e, w.s + 0.06)) < 0.9 || drin(kept, Math.max(w.s, w.e - 0.08), w.e) < 0.9);
const liste = (W, kept) => angeschnitten(W, kept).map(w => `„${w.t}“ ${z(w.s, 2)} s (${Math.round(100 * drin(kept, w.s, w.e))} % drin, Ende ${Math.round(100 * drin(kept, Math.max(w.s, w.e - 0.08), w.e))} %)`).join(', ');
// Sätze in der Mitschrift: so viele erkannte Wörter liegen in der Zeit des Satzes (mindestens 60 % seiner Wörter)
const saetzeDa = (R, erkannt) => R.S.map(([a, b]) => { const s = R.W[a].s - 0.15, e = R.W[b].e + 0.15, n = erkannt.filter(w => (w.s + w.e) / 2 >= s && (w.s + w.e) / 2 <= e).length; return n >= 0.6 * (b - a + 1); });

if (NUR !== 'korpus') {
  const RW = ref('sprache-w'), RC = ref('sprache-c');
  const W = await lauf('sprache-w.mp4'), G = await lauf('sprache-w.mp4', { schleife: true });
  const da = saetzeDa(RW, W.woerter), daG = saetzeDa(RW, G.woerter);
  check(W.mit && !W.errors.length, 'W2 Aufbau: Aufnahme W mitgeschrieben', `${W.woerter.length} Wörter in ${z(W.sec, 0)} s${W.errors.length ? ', ' + W.errors[0] : ''}`);
  check(da.every(Boolean), `W2 Mitschrift ohne Lücke: ${da.filter(Boolean).length} von ${da.length} Sätzen der Aufnahme W stehen in der Mitschrift`,
    `${W.woerter.length} von ${RW.W.length} Wörtern erkannt; Schleifen überwunden: ${W.heal.reduce((a, b) => a + b, 0)}${W.loop ? ', eine blieb hängen' : ''}`);
  check(G.mit && !da.every((x, i) => x === daG[i]) && daG.filter(Boolean).length < da.filter(Boolean).length, 'W2 Gegenprobe: bricht der Arbeiter an der Schleife ab wie bisher, fehlen Sätze',
    `${daG.filter(Boolean).length} von ${daG.length} Sätzen, ${G.woerter.length} Wörter`);
  const bad = angeschnitten(RW.W, W.neu.kept);
  check(W.neu.lief && !W.neu.fehler && W.neu.pausen >= 1, 'W3 Aufbau: die Automatik lief und hat Pausen geschnitten', `${W.neu.pausen} Pausen, ${W.neu.schnitte.length} Versprecher und Füllwörter, ${W.neu.geraeusche} Geräusche${W.neu.fehler ? ', ' + W.neu.fehler : ''}`);
  check(!bad.length, `W3 Gewollte Wiederholungen: nach der Automatik sind alle ${RW.W.length} Wörter der Aufnahme W ganz da`,
    bad.length ? `angeschnitten oder weg: ${liste(RW.W, W.neu.kept)}` : `${z(W.neu.kept.reduce((s, [a, b]) => s + b - a, 0), 2)} von ${z(W.dauer, 2)} s bleiben`);
  const badG = angeschnitten(RW.W, G.neu.kept);
  check(badG.length >= 5, 'W3 Gegenprobe: mit dem Abbruch an der Schleife fehlen Wörter (mindestens 5)', `${badG.length} Wörter angeschnitten oder weg`);
  ergebnis.aufnahmen.w = { saetze: da, woerter: W.woerter, heal: W.heal, schnitte: W.neu.schnitte, angeschnitten: bad.map(w => w.t) };
  ergebnis.aufnahmen['w-gegenprobe'] = { saetze: daG, woerter: G.woerter.length, angeschnitten: badG.map(w => w.t) };

  for (const [datei, gegen] of [['c-ende-20.mp4', false], ['c-ende-26.mp4', true], ['c-anfang-20.mp4', false]]) {
    const C = await lauf(datei, { gegenprobe: gegen }), bad2 = angeschnitten(RC.W, C.neu.kept), name = datei.replace('.mp4', '');
    const was = datei.startsWith('c-ende') ? `Satzenden ${datei.slice(7, 9)} dB leiser` : 'Satzanfänge 20 dB leiser';
    check(C.mit && C.neu.lief && !C.neu.fehler && C.neu.pausen >= 1 && !C.errors.length, `W5 Aufbau: Aufnahme C, ${was}, mitgeschrieben und geschnitten`, `${C.woerter.length} Wörter, ${C.neu.pausen} Pausen geschnitten`);
    check(!bad2.length, `W5 Leise gesprochen (${was}: ${leiseWoerter[datei].join(', ')}): alle ${RC.W.length} Wörter ganz da`,
      bad2.length ? `angeschnitten oder weg: ${liste(RC.W, C.neu.kept)}` : `${z(C.neu.kept.reduce((s, [a, b]) => s + b - a, 0), 2)} von ${z(C.dauer, 2)} s bleiben`);
    ergebnis.aufnahmen[name] = { woerter: C.woerter.length, pausen: C.neu.pausen, angeschnitten: bad2.map(w => w.t) };
    if (gegen) {
      const badA = angeschnitten(RC.W, C.alt.kept);
      check(badA.length >= 1, `W5 Gegenprobe: ohne gehörte Grenzen nimmt der Pausenschnitt leisen Enden etwas weg wie bisher`, badA.length ? liste(RC.W, C.alt.kept) : 'kein Wort angeschnitten');
      ergebnis.aufnahmen[name + '-gegenprobe'] = { angeschnitten: badA.map(w => w.t) };
    }
  }
}
await browser.close(); server.close();
fs.writeFileSync(path.join(OUT, 'ganze-saetze.json'), JSON.stringify(ergebnis, null, 1));
console.log(fails.length ? `\n${fails.length} Prüfung(en) nicht bestanden:\n  ` + fails.join('\n  ') : '\nGanze Sätze: alle Prüfungen bestanden.');
process.exit(fails.length ? 1 : 0);
