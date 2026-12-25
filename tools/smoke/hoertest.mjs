// Hörtest der Regie (docs/ABNAHME.md, O1 bis O3): Eine künstliche Stimme spricht einen kurzen Film mit den zehn Sätzen des
// Kerns, die Spracherkennung der App (Whisper, dann die gehörten Wortgrenzen) schreibt mit, die Automatik setzt um.
// Gemessen wird am Ergebnis, nicht an der Mitschrift: Ist der verpatzte Satz wirklich heraus? Steht das Bild an der Stelle?
// Zwei Aufnahmen: A mit Pausen wie auf der Regie-Karte, B mit anderer Stimme, schneller, mit kürzeren Pausen.
//   O1  Gegenprobe ohne Ohr (SP_HOERTEST_PROBE=1): die richtige Mitschrift an den Zeiten der Aufnahme. 10 von 10, kein Schaden.
//       Jeder Fehler der anderen Läufe geht also auf das Hören, nicht auf die Prüfung.
//   O2  Nachspiel (SP_HOERTEST_PROBE=gehoert): die Mitschrift, die Whisper im Messlauf 64 wirklich geschrieben hat
//       und im Messlauf 68 (natürliche Stimme) wirklich geschrieben hat (tools/smoke/hoertest-gehoert.json). Mindestens 8 (A),
//       6 (B), 10 (C) und 9 (D) von 10, dazu C und D aus Messlauf 69 (10 und 9) und C bis F aus Messlauf 82 (10, 10, 9, 10;
//       E und F ohne „Danke“), kein Schaden. Ohne Erkennung, jedes Mal gleich.
//   O4  Echte Erkennung mit natürlicher Stimme (Aufnahmen C und D, Piper): wie O3, aber die Stimme klingt wie ein Mensch.
//       E und F (V19): nach der Ansage ohne Pause und ohne „Danke“ weitergeredet, F dazu mit Raumgeräusch. Ein Bericht.
//   O3  Echte Erkennung (ohne Schalter): in jedem Messlauf neu gehört. Ein Bericht ohne Grenze, weil die künstliche Stimme „R“
//       und stimmhaftes „S“ so spricht, dass Whisper sie oft verliert („Egi“ statt „Regie“, „aus“ statt „raus“).
// Kein Schaden heißt: Sätze, die bleiben sollen, bleiben ganz; kein gewöhnlicher Satz wird als Ansage genommen.
// Gegenprobe der Gegenprobe (SP_HOERTEST_PROBE=taub): „Rede“ statt „Regie“ in der Mitschrift. Dann darf nichts umgesetzt sein.
// Aufruf: python3 tools/quality/make_hoertest.py tools/smoke/out && node tools/smoke/hoertest.mjs
//         (ohne espeak-ng, für O1 und O2: python3 tools/quality/make_hoertest.py tools/smoke/out --ohne-stimme)
// Ergebnis: tools/smoke/out/hoertest.json (O3), hoertest-probe.json (O1), hoertest-nachspiel.json (O2)
import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const OUT = path.join(ROOT, 'tools/smoke/out');
const DIRS = [path.join(ROOT, 'android/app/src/main/assets'), path.join(ROOT, 'android/model/src/main/assets')];
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', wasm: 'application/wasm', woff2: 'font/woff2', mp4: 'video/mp4', svg: 'image/svg+xml', png: 'image/png' };
const CHROME = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'].find(p => fs.existsSync(p));
const PROBE = !!process.env.SP_HOERTEST_PROBE;
const TAUB = process.env.SP_HOERTEST_PROBE === 'taub';
// Nachspiel (SP_HOERTEST_PROBE=gehoert): die Mitschrift, die Whisper im Messlauf 64 wirklich geschrieben hat
// (tools/smoke/hoertest-gehoert.json), Satz für Satz an die Zeiten der Aufnahme gelegt. Ohne Erkennung, also jedes Mal gleich.
const GEHOERT = process.env.SP_HOERTEST_PROBE === 'gehoert' ? JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/smoke/hoertest-gehoert.json'), 'utf8')) : null;
// So viele Ansagen muss die App aus dieser echten Mitschrift umsetzen (Stand nach der Härtung vom 14. Dezember 2026)
const NACHSPIEL = { a: 8, b: 6, c: 10, d: 9, 'c@69': 10, 'd@69': 9, 'c@82': 10, 'd@82': 10, 'e@82': 9, 'f@82': 10 };
// O3 hat keine Grenze (Bericht). Wer eine setzen will: SP_HOERTEST_A, SP_HOERTEST_B.
const GRENZE = { a: +(process.env.SP_HOERTEST_A || 0), b: +(process.env.SP_HOERTEST_B || 0), c: +(process.env.SP_HOERTEST_C || 0), d: +(process.env.SP_HOERTEST_D || 0), e: +(process.env.SP_HOERTEST_E || 0), f: +(process.env.SP_HOERTEST_F || 0) };

const fails = [];
const check = (ok, name, detail) => { console.log(`${ok ? 'OK  ' : 'FEHL'} ${name}${detail ? ': ' + detail : ''}`); if (!ok) fails.push(name); };

/* ---------- Beiwerk: zwei Videos ohne Sprache, zwei Bilder (Bild 2 ist der Kater) ---------- */
const ff = (name, args) => { const f = path.join(OUT, name); execFileSync('ffmpeg', ['-v', 'error', '-y', ...args, f]); return f; };
ff('hoertest-beet.mp4', ['-f', 'lavfi', '-i', 'color=c=0x208040:s=640x360:r=30', '-t', '8', '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-g', '30']);
ff('hoertest-bohnen.mp4', ['-f', 'lavfi', '-i', 'color=c=0x804020:s=640x360:r=30', '-t', '8', '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-g', '30']);
ff('hoertest-garten.png', ['-f', 'lavfi', '-i', 'color=c=0x18a030:s=640x480', '-frames:v', '1']);
ff('hoertest-kater.png', ['-f', 'lavfi', '-i', 'color=c=0xe0c000:s=640x480', '-frames:v', '1']);

const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname.startsWith('/out/')) { const f = path.join(OUT, path.basename(u.pathname)); if (!fs.existsSync(f)) { res.writeHead(404).end(); return; } res.writeHead(200, { 'content-type': MIME[path.extname(f).slice(1)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res); return; }
  const rel = decodeURIComponent(u.pathname).replace(/^\/assets\//, '');
  const file = DIRS.map(d => path.join(d, rel)).find(f => fs.existsSync(f) && fs.statSync(f).isFile());
  if (!file) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(file).slice(1)] || 'application/octet-stream' }); fs.createReadStream(file).pipe(res);
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });

/* ---------- eine Aufnahme durch die App ---------- */
const lauf = async (name, key) => {
  const ref = JSON.parse(fs.readFileSync(path.join(OUT, `hoertest-${name}.json`), 'utf8'));
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', e => errors.push(String(e && e.message || e)));
  await page.addInitScript(() => { try { localStorage.setItem('sp-einfach', JSON.stringify({ aussehen: 2, modus: 'profi' })); } catch (e) { /* ohne Speicher */ } window.SPAppNative = { info: () => '{}', hasKey: () => false, keepScreenOn() {}, immersive() {}, openSettings() {}, work() {}, claude() {}, claudeCancel() {}, askKey() {}, shareLast: () => false }; });
  await page.goto(`${base}/assets/www/index.html`);
  await page.waitForFunction(() => window.SP && window.SP.ready === true, null, { timeout: 120000 });
  const r = await page.evaluate(async ({ base, name, probe }) => {
    const SP = window.SP, RG = window.SP_REGIE;
    SP.startFresh('Hörtest');
    const datei = async (f, typ, zeit) => new File([await (await fetch(`${base}/out/${f}`)).blob()], f.replace('hoertest-', ''), { type: typ, lastModified: zeit });
    const jetzt = Date.now();
    // Reihenfolge der Aufnahme: der Film, dann die zwei Videos ohne Sprache, dann Garten (Bild 1) und Kater (Bild 2)
    const added = await SP.importFiles([await datei(`hoertest-${name}.mp4`, 'video/mp4', jetzt - 9000), await datei('hoertest-beet.mp4', 'video/mp4', jetzt - 8000), await datei('hoertest-bohnen.mp4', 'video/mp4', jetzt - 7000),
      await datei('hoertest-garten.png', 'image/png', jetzt - 6000), await datei('hoertest-kater.png', 'image/png', jetzt - 5000)]);
    const nameVon = id => (SP.P.assets[id] || {}).name || '', id = Object.keys(SP.P.assets).find(x => new RegExp(`^${name}\\.mp4$`).test(nameVon(x)));
    if (!id) return { ok: false, why: 'Der Film ist nicht geladen: ' + JSON.stringify((added || []).map(a => a.kind)) };
    let sek = 0;
    if (probe) SP.setWords(id, probe, 'json');
    else {
      SP.asr.lang = 'de';
      const t0 = performance.now();
      if (!(await SP.asr.start(id, { quiet: true }))) return { ok: false, why: SP.asr.err || 'Erkennung gescheitert' };
      sek = (performance.now() - t0) / 1000;                  // samt gehörter Wortgrenzen (Vosk), wie in der App
    }
    const gehoert = (SP.P.words[id] || []).map(w => ({ t: w.t, s: +w.s.toFixed(2), e: +w.e.toFixed(2), i: w.i }));
    if (!gehoert.length) return { ok: false, why: 'Die Erkennung hat keine Wörter geliefert' };
    const res = await SP.auto.start({ style: 'kino', menge: 'normal', caps: true, export: false, mode: 'sprache', claude: false, imgs: false });
    const take = SP.P.takes.find(k => k.asset === id), L = SP.tlWords().filter(x => !x.hide && x.seg.asset === id);
    return {
      ok: true, lief: !!res, fehler: SP.auto.err || '', sek, gehoert, kept: take ? take.kept : [],
      // Zeit im fertigen Video für jede Stelle der Aufnahme: die sichtbaren Wörter mit beiden Zeiten
      zeitleiste: L.map(x => ({ s: +x.w.s.toFixed(2), t0: +x.t0.toFixed(2), t: x.w.t })),
      liste: ((SP.P.regie || {}).liste || []).map(e => { const w = gehoert.find(g => e.key === id + '|' + g.i); return { s: w ? w.s : null, t: e.t, status: e.status, said: e.said, was: e.was }; }),
      ein: RG.einblendungen(SP).map(c => ({ t0: +c.t0.toFixed(2), t1: +c.t1.toFixed(2) })),
      bilder: SP.P.images.filter(o => o.auto).map(o => { const z = SP.itemTime(o) || {}; return { name: nameVon(o.asset), t0: +(z.t0 || 0).toFixed(2), t1: +(z.t1 || 0).toFixed(2) }; })
    };
  }, { base, name, probe: PROBE ? mitschrift(ref, GEHOERT ? GEHOERT[key] : null) : null });
  await page.close();
  return { ref, r, errors };
};
// Gegenprobe: die richtige Mitschrift. Jeder Satz verteilt seine Wörter gleichmäßig über seine Zeit.
function mitschrift(ref, gehoert) {
  const out = [];
  if (gehoert && gehoert.length !== ref.saetze.length) throw new Error('Nachspiel: Die Zahl der Sätze passt nicht zur Aufnahme');
  for (const [i, S] of ref.saetze.entries()) { const W = (gehoert ? gehoert[i] : S.text).split(' '), len = W.reduce((x, w) => x + w.length + 1, 0); let t = S.s; for (const w of W) { const d = (S.e - S.s) * (w.length + 1) / len; out.push({ s: +t.toFixed(3), e: +(t + d * 0.9).toFixed(3), t: TAUB ? w.replace(/^Regie:$/, 'Rede:') : w }); t += d; } }
  return out;
}

/* ---------- auswerten: am Ergebnis ---------- */
const auswerten = ({ ref, r }) => {
  const S = ref.saetze, anteil = (s, e) => { let d = 0; for (const [a, b] of r.kept) d += Math.max(0, Math.min(b, e) - Math.max(a, s)); return d / Math.max(0.001, e - s); };
  const da = x => anteil(x.s + 0.1, x.e - 0.1) >= 0.8, weg = x => anteil(x.s + 0.1, x.e - 0.1) <= 0.2;
  const imVideo = s => { const x = r.zeitleiste.find(q => q.s >= s - 0.25); return x ? x.t0 : null; };      // Zeit im fertigen Video für eine Stelle der Aufnahme
  const eintrag = x => r.liste.filter(e => e.s != null && e.s >= x.s - 1.2 && e.s <= x.e + 0.3).sort((p, q) => Math.abs(p.s - x.s) - Math.abs(q.s - x.s))[0] || null;
  const gehoert = x => r.gehoert.filter(w => w.s >= x.s - 0.3 && w.s <= x.e + 0.1).map(w => w.t).join(' ');
  const nah = (t, ziel) => t != null && ziel != null && Math.abs(t - ziel) <= 1.0;
  const zeilen = [];
  S.forEach((x, i) => {
    if (!/^A\d+$/.test(x.rolle)) return;
    const nr = +x.rolle.slice(1), e = eintrag(x), davor = [], danach = S.slice(i + 1).find(y => y.rolle === 'text');
    for (let q = i - 1; q >= 0 && S[q].rolle === 'weg'; q--) davor.unshift(S[q]);
    const stelle = danach ? imVideo(danach.s) : null;                                                           // dort soll eine Einblendung beginnen oder enden
    let ok = false, warum = '';
    // „die letzten zehn Sekunden“: verlangt sind die Sätze, die ganz in diesem Fenster liegen
    if (x.fenster) { const drin = davor.filter(y => y.s >= x.s - x.fenster - 0.05); davor.length = 0; davor.push(...drin); }
    if ([1, 2, 3, 6].includes(nr)) { ok = davor.length > 0 && davor.every(weg); warum = ok ? '' : `davor noch im Video: ${davor.filter(y => !weg(y)).map(y => '„' + y.text.slice(0, 28) + '…“').join(', ')}`; }
    else if (nr === 4) { const zw = []; for (let q = i + 1; q < S.length && !/^A/.test(S[q].rolle); q++) zw.push(S[q]); ok = zw.length > 0 && zw.every(weg); warum = ok ? '' : 'der Teil danach ist noch im Video'; }
    else if (nr === 5) { ok = !!e && e.status === 'ok' && !!danach && da(danach) && davor.every(weg); warum = ok ? '' : !e ? 'nicht als Ansage gefunden' : !danach || !da(danach) ? 'der Satz danach fehlt im Video' : 'der Teil davor ist noch im Video'; }
    else if (nr === 7) { ok = r.ein.some(c => nah(c.t0, stelle)); warum = ok ? '' : `keine Einblendung bei ${stelle} s`; }
    else if (nr === 8) { ok = r.ein.some(c => nah(c.t1, stelle)); warum = ok ? '' : `keine Einblendung endet bei ${stelle} s`; }
    else if (nr === 9) { ok = r.bilder.some(b => /kater/.test(b.name) && nah(b.t0, stelle)); warum = ok ? '' : `Bild 2 (Kater) steht nicht bei ${stelle} s`; }
    else if (nr === 10) { ok = weg(x) && (r.bilder.some(b => nah(b.t0, stelle)) || r.ein.some(c => nah(c.t0, stelle))); warum = ok ? '' : !weg(x) ? 'der Satz ist noch im Video' : `keine Einblendung bei ${stelle} s`; }
    zeilen.push({ nr, soll: x.text, gehoert: gehoert(x), status: e ? e.status : '', was: e ? (e.was || []).join('; ') : '', ok, warum, heraus: weg(x) });
  });
  const bleiben = S.filter(x => x.rolle === 'text'), fehlen = bleiben.filter(x => !da(x));
  return { zeilen, umgesetzt: zeilen.filter(z => z.ok).length, hoerbar: zeilen.filter(z => !z.heraus), bleiben: bleiben.length, fehlen };
};

const bericht = {};
// A und B: espeak-ng (müssen da sein). C bis F: die natürliche Stimme (Piper), wenn der Messlauf sie erzeugt hat.
// im Nachspiel: jede gespeicherte Mitschrift („c@69“ ist Aufnahme C, gehört im Messlauf 69)
for (const key of GEHOERT ? Object.keys(GEHOERT).filter(k => k !== 'herkunft') : ['a', 'b', 'c', 'd', 'e', 'f']) {
  const name = key[0], messlauf = key.includes('@') ? key.split('@')[1] : name < 'c' ? 64 : 68;
  if (!fs.existsSync(path.join(OUT, `hoertest-${name}.json`))) { if (name < 'c') check(false, `Aufnahme ${name.toUpperCase()} fehlt`, 'vorher: python3 tools/quality/make_hoertest.py tools/smoke/out'); continue; }
  const L = await lauf(name, key), N = name.toUpperCase(), art = GEHOERT ? `Nachspiel: Mitschrift aus Messlauf ${messlauf}` : PROBE ? 'Gegenprobe ohne Ohr' : 'echte Erkennung';
  if (!L.r.ok) { check(false, `Hörtest ${N}: die App hat die Aufnahme verarbeitet`, L.r.why); continue; }
  const A = auswerten(L);
  const pausen = L.ref.nach != null ? `${L.ref.pause} s Pause vor jeder Ansage, ${L.ref.nach} s danach (kein „Danke“)` : `${L.ref.pause} s Pause um jede Ansage`, raumg = L.ref.rauschen ? `, Raumgeräusch ${L.ref.rauschen} dB unter der Stimme` : '';
  console.log(`\nHörtest, Aufnahme ${N} (${art}; ${L.ref.stimme === 'piper' ? 'natürliche Stimme (Piper, Thorsten)' : 'Stimme ' + L.ref.stimme}, ${L.ref.stimme === 'piper' ? 'etwa ' : ''}${L.ref.tempo} Wörter je Minute, ${pausen}${raumg}${PROBE ? '' : `; Erkennung in ${L.r.sek.toFixed(0)} s`})`);
  for (const z of A.zeilen) console.log(`  ${z.ok ? 'umgesetzt' : 'NICHT    '} ${String(z.nr).padStart(2)}  gesagt: „${z.soll}“\n               gehört: „${z.gehoert}“${z.status ? `\n               App:    ${z.status}${z.was ? ', ' + z.was : ''}` : '\n               App:    nicht als Ansage gefunden'}${z.warum ? `\n               fehlt:  ${z.warum}` : ''}`);
  // was die App sonst noch als Ansage genommen hat (nicht an der Stelle einer der zehn)
  const fremd = L.r.liste.filter(e => !L.ref.saetze.some(x => /^A/.test(x.rolle) && e.s != null && e.s >= x.s - 1.2 && e.s <= x.e + 0.3));
  if (fremd.length) console.log(`  außerdem als Ansage genommen: ${fremd.map(e => `„${e.said}“ (${e.status})`).join(', ')}`);
  bericht[key] = { stimme: L.ref.stimme, tempo: L.ref.tempo, pause: L.ref.pause, nach: L.ref.nach, rauschen: L.ref.rauschen, sekunden: L.r.sek, umgesetzt: A.umgesetzt, zeilen: A.zeilen, fehlen: A.fehlen.map(x => x.text), fremd: fremd.map(e => e.said), mitschrift: L.r.gehoert.map(w => w.t).join(' '), woerter: L.r.gehoert.map(w => [w.t, w.s, w.e]), saetze: L.ref.saetze };
  const grenze = TAUB ? 0 : GEHOERT ? NACHSPIEL[key] : PROBE ? 10 : GRENZE[name];
  const O = GEHOERT ? 'O2' : PROBE ? 'O1' : name < 'c' ? 'O3' : 'O4';
  check(TAUB ? A.umgesetzt === 0 : A.umgesetzt >= grenze, `${O} Aufnahme ${N} (${art}): ${A.umgesetzt} von 10 Ansagen umgesetzt${TAUB ? ' (mit „Rede“ statt „Regie“ darf es keine sein)' : grenze ? ` (Grenze ${grenze})` : ' (Bericht, ohne Grenze)'}`, A.zeilen.filter(z => !z.ok).map(z => z.nr).join(', ') ? 'nicht umgesetzt: Nr. ' + A.zeilen.filter(z => !z.ok).map(z => z.nr).join(', ') : '');
  const schaden = A.fehlen.length + A.hoerbar.length + fremd.length;
  check(GEHOERT ? A.fehlen.length + fremd.length === 0 : PROBE && !TAUB ? schaden === 0 : true, `${O} Aufnahme ${N}, kein Schaden: ${A.bleiben - A.fehlen.length} von ${A.bleiben} Sätzen, die bleiben sollen, sind ganz im Video; ${A.hoerbar.length} Ansagen noch hörbar; ${fremd.length} Sätze fälschlich als Ansage`,
    [A.fehlen.length ? 'fehlt: ' + A.fehlen.map(x => '„' + x.text.slice(0, 30) + '…“').join(', ') : '', A.hoerbar.length ? 'hörbar: Nr. ' + A.hoerbar.map(z => z.nr).join(', ') : ''].filter(Boolean).join(' · '));
  check(L.r.lief && !L.errors.length, `Hörtest ${N}: die Automatik lief ohne Fehler`, [L.r.fehler, ...L.errors.slice(0, 2)].filter(Boolean).join(' | '));
  if (!PROBE) console.log(`  Mitschrift: ${L.r.gehoert.map(w => w.t).join(' ')}`);
}
fs.writeFileSync(path.join(OUT, GEHOERT ? 'hoertest-nachspiel.json' : PROBE ? 'hoertest-probe.json' : 'hoertest.json'), JSON.stringify(bericht, null, 1));
await browser.close(); server.close();
if (fails.length) { console.log(`\n${fails.length} Prüfungen nicht bestanden.`); process.exit(1); }
console.log(`\nHörtest${GEHOERT ? ' (Nachspiel)' : PROBE ? ' (Gegenprobe ohne Ohr)' : ''}: alle Prüfungen bestanden.`);
