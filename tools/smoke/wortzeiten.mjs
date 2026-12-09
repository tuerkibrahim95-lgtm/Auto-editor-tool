// Werkbank für die Wortzeiten: misst, wie die Seite Wörter auf die Sprache legt, an den Vergleichsaufnahmen.
//
//   node tools/smoke/wortzeiten.mjs a            Aufnahme A (tools/quality/referenz/sprache.mp4)
//   node tools/smoke/wortzeiten.mjs b c          mehrere Aufnahmen nacheinander
//   SP_VARIANTE=datei.js node tools/smoke/wortzeiten.mjs a    mit eigenem Code, der vor dem Zuordnen läuft
//
// Die Spracherkennung läuft je Aufnahme einmal; ihr Ergebnis bleibt in tools/smoke/out/werkbank-<x>-erkennung.json
// liegen. Danach rechnet die Werkbank nur noch die Zuordnung der Wörter neu (Sekunden statt einer halben Minute) und
// misst mit tools/quality/measure_captions.py, genau wie der Lauf auf GitHub. Vorher: python3 tools/prepare_assets.py
import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const REF = path.join(ROOT, 'tools/quality/referenz');
const OUT = path.join(ROOT, 'tools/smoke/out');
const DIRS = [path.join(ROOT, 'android/app/src/main/assets'), path.join(ROOT, 'android/model/src/main/assets')];
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', wasm: 'application/wasm', woff2: 'font/woff2', mp4: 'video/mp4' };
const STEM = { a: 'sprache', b: 'sprache-b', c: 'sprache-c' };
const CHROME = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'].find(p => fs.existsSync(p));
const takes = process.argv.slice(2).filter(x => STEM[x]);
if (!takes.length) { console.error('Aufruf: node tools/smoke/wortzeiten.mjs a [b c]'); process.exit(2); }
const variant = process.env.SP_VARIANTE ? fs.readFileSync(process.env.SP_VARIANTE, 'utf8') : '';

const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname.startsWith('/ref/')) { const f = path.join(REF, path.basename(u.pathname)); if (!fs.existsSync(f)) { res.writeHead(404).end(); return; } res.writeHead(200, { 'content-type': 'video/mp4' }); fs.createReadStream(f).pipe(res); return; }
  const rel = decodeURIComponent(u.pathname).replace(/^\/assets\//, '');
  const file = DIRS.map(d => path.join(d, rel)).find(f => fs.existsSync(f) && fs.statSync(f).isFile());
  if (!file) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(file).slice(1)] || 'application/octet-stream' }); fs.createReadStream(file).pipe(res);
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', e => errors.push(String(e && e.message || e)));
await page.addInitScript(() => { window.SPAppNative = { info: () => '{}', hasKey: () => false, keepScreenOn() {}, immersive() {}, openSettings() {} }; });
await page.goto(`${base}/assets/www/index.html`);
await page.waitForFunction(() => window.SP && window.SP.ready === true, null, { timeout: 120000 });
if (variant) await page.evaluate(variant);

fs.mkdirSync(OUT, { recursive: true });
let failed = false;
for (const take of takes) {
  const stem = STEM[take], refFile = path.join(REF, `${stem}-woerter.json`), cacheFile = path.join(OUT, `werkbank-${take}-erkennung.json`);
  const ref = JSON.parse(fs.readFileSync(refFile, 'utf8'));
  const cache = fs.existsSync(cacheFile) ? JSON.parse(fs.readFileSync(cacheFile, 'utf8')) : null;
  const r = await page.evaluate(async ({ url, lang, cache, styles }) => {
    const SP = window.SP;
    SP.startFresh('Werkbank');
    const blob = await (await fetch(url)).blob();
    const added = await SP.importFiles([new File([blob], 'sprache.mp4', { type: 'video/mp4' })]);
    const id = added.find(a => a.kind === 'video').id, A = SP.A.get(id);
    let res = cache && cache.res, sec = 0;
    if (!res) {
      SP.asr.lang = lang;
      const t0 = performance.now();
      if (!(await SP.asr.start(id, { quiet: true }))) return { ok: false, why: SP.asr.err || 'Erkennung gescheitert' };
      res = SP.asr.last.res.map(x => ({ segs: x.segs })); sec = (performance.now() - t0) / 1000;
    }
    // Wie die Seite nach der Erkennung: Fenster, Wörter je Fenster, Überlappungen auflösen
    const wins = SP.asrWindows(A, 0, A.dur);
    if (wins.length !== res.length) return { ok: false, why: `Fenster passen nicht zur gespeicherten Erkennung (${wins.length} statt ${res.length})` };
    const words = wins.flatMap((w, i) => SP.asrWords(A, w, res[i].segs)).sort((x, y) => x.s - y.s);
    for (let i = 1; i < words.length; i++) if (words[i - 1].e > words[i].s) words[i - 1].e = Math.max(words[i - 1].s + 0.04, words[i].s);
    SP.end(); SP.begin('Werkbank'); SP.setWords(id, words, 'whisper'); SP.end();
    const out = { ok: true, res, sec, words: SP.tlWords().map(w => ({ t: w.text, s: +w.t0.toFixed(3), e: +w.t1.toFixed(3) })), styles: {}, diag: window.__diag || null };
    window.__diag = null;
    // Schnitte: jedes Wort einzeln herausschneiden, wie beim Löschen im Text (SP.cutSlips), und den Bereich festhalten
    const take = SP.P.takes.find(k => k.asset === id), keep = JSON.stringify(take.kept);
    const CW = (SP.P.words[id] || []).map(w => ({ k: take.id, s: w.s, e: w.e, t: w.t }));
    out.cuts = CW.map((w, i) => { const r = { k: take.id, a: i, b: i }; SP.cutSlips(CW, [r]); take.kept = JSON.parse(keep); return { t: w.t, s: w.s, e: w.e, from: +r.from.toFixed(3), to: +r.to.toFixed(3) }; });
    for (const st of styles) {
      SP.edit('Stil', P => { Object.assign(P.captions, SP.CAPS[st], { style: st }); });
      const W = SP.tlWords(), at = new Map(W.map((w, i) => [w, i]));      // nach jeder Änderung baut die Seite die Liste neu
      out.styles[st] = { per: SP.P.captions.per, srt: SP.toSrt(), cues: SP.srtCues().map(c => ({ t0: +c.t0.toFixed(3), end: +c.end.toFixed(3), text: c.lines.join(' '), idx: c.words.map(w => at.get(w)) })), cards: SP.cards().map(c => ({ t0: +c.t0.toFixed(3), end: +c.end.toFixed(3), text: c.words.map(w => w.text).join(' '), idx: c.words.map(w => at.get(w)) })) };
    }
    return out;
  }, { url: `${base}/ref/${stem}.mp4`, lang: ref.lang || 'de', cache, styles: ['pop'] });
  if (!r.ok) { console.error(`Aufnahme ${take.toUpperCase()}: ${r.why}`); failed = true; continue; }
  if (!cache) { fs.writeFileSync(cacheFile, JSON.stringify({ res: r.res })); console.log(`Aufnahme ${take.toUpperCase()}: Erkennung in ${r.sec.toFixed(0)} s, gespeichert`); }
  if (r.diag) fs.writeFileSync(path.join(OUT, `werkbank-${take}-diag.json`), JSON.stringify(r.diag));   // Diagnose aus einer Variante (window.__diag)
  const st = r.styles.pop, rec = path.join(OUT, `werkbank-${take}-erkannt.json`), srt = path.join(OUT, `werkbank-${take}.srt`);
  fs.writeFileSync(rec, JSON.stringify({ words: r.words, cards: st.cards, cues: st.cues, cuts: r.cuts, captions: { style: 'pop', per: st.per } }));
  fs.writeFileSync(srt, st.srt);
  try {
    process.stdout.write(execFileSync('python3', [path.join(ROOT, 'tools/quality/measure_captions.py'), refFile, rec, srt, '--bekannt', 'U1,W1',
      '--json', path.join(OUT, `werkbank-${take}-messung.json`), '--name', `Aufnahme ${take.toUpperCase()} (${ref.stimme}, ${ref.tempo} Wörter/min)`]).toString());
  } catch (e) { process.stdout.write(String(e.stdout || '')); failed = true; }
}
if (errors.length) { console.error('Fehler in der Seite:', errors.slice(0, 3).join(' | ')); failed = true; }
await browser.close(); server.close();
process.exit(failed ? 1 : 0);
