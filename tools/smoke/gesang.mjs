// Gesang stimmen (docs/ABNAHME.md, I1 bis I18): die Tonhöhenkorrektur der App an künstlichem Gesang mit bekannter Wahrheit.
//
//   node tools/smoke/gesang.mjs        (vorher: python3 tools/prepare_assets.py --no-model)
//
// Anlass (18. Dezember 2026): Ibo: „Geh nochmal dem Gesangsautotune nach.“ Läuft ohne Browser: Der Rechen-Arbeiter für Stimme
// und Musik (in der Seite der App, als Web Worker) ist reines JavaScript; dieser Test lädt ihn aus der gebauten Seite und
// rechnet wie SP.prepareVoice: Tonhöhe, Beschreibung, Tonart und Stimmung, dann Ziel je 10 ms und Tonhöhenwandler (TD-PSOLA).
// Gegenprobe im selben Lauf: derselbe Arbeiter aus web/schnittplatz.html, also so, wie die App vorher rechnete.
//
// Messgesang: additive Synthese (Obertöne bis 8 kHz, Formanten je Vokal, Hauch, kleines Flattern), jede Note absichtlich
// verstimmt (bekannt), dazu Vibrato, Anschleifen von unten, Legato, Konsonanten und Atmer. Fünf Lieder: Pop (Frauenstimme),
// tief (Männerstimme, Moll), Töne außerhalb der Tonart, schnelle Läufe, Zimmer (Hall, Rauschen, mehr Flattern).
// Die Tonhöhe des Ergebnisses misst dieser Test selbst (Autokorrelation bei 48 kHz mit Parabel, rund 1 Cent genau).
import fs from 'node:fs';
import path from 'node:path';
import { SR, LIEDER, LANG, singe, auf16k, biquad } from './gesang-synth.mjs';
import { tonhoehe, median, pctl, messen } from './gesang-mass.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const OUT = path.join(ROOT, 'tools/smoke/out');
fs.mkdirSync(OUT, { recursive: true });
const fails = [];
const check = (ok, what, info = '') => { console.log(`${ok ? 'OK  ' : 'FEHL'} ${what}${info ? ': ' + info : ''}`); if (!ok) fails.push(what); };
const z = (x, n = 1) => (x === null || x === undefined || !isFinite(x) ? '–' : x.toFixed(n).replace('.', ',').replace('-', '−'));
const t00 = Date.now();

// Der Arbeiter aus einer Seite: von „function worker()“ bis „SP._voiceWorker = worker;“
const arbeiter = datei => {
  const s = fs.readFileSync(datei, 'utf8'), a = s.indexOf('  function worker() {\n    /* ---------- FFT'), b = s.indexOf('  SP._voiceWorker = worker;');
  if (a < 0 || b < a) { console.error(`Rechen-Arbeiter in ${datei} nicht gefunden.`); process.exit(1); }
  const post = [], lib = new Function('self', 'postMessage', s.slice(a, b) + '\nlet onmessage = null;\nworker();\nself.VOICE.ruf = m => onmessage({ data: m });\nreturn self.VOICE;')({}, m => post.push(m));
  // Eine Nachricht an den Arbeiter, wie die Seite sie schickt (SP.voiceCall); liefert, was er am Ende zurückgibt
  lib.frag = m => { post.length = 0; lib.ruf({ ...m, id: 1 }); const r = post.find(q => q.done || q.error); if (!r || r.error) throw new Error(r ? r.error : 'keine Antwort vom Arbeiter'); return r.r; };
  return lib;
};
const JETZT = arbeiter(path.join(ROOT, 'android/app/src/main/assets/www/index.html'));
const VORHER = arbeiter(path.join(ROOT, 'web/schnittplatz.html'));

/* ---------- Messgesang: tools/smoke/gesang-synth.mjs ---------- */
const sing = (lied, verschieben) => singe(lied, verschieben, JETZT.fft);

/* ---------- wie SP.prepareVoice: Stimme untersuchen, Tonart und Stimmung, Ziel je 10 ms, Tonhöhenwandler ---------- */
const STILE = { natur: [0.4, false], pop: [0.75, false], effekt: [1, true] };
function stimmen(V, x, x16, stil, o2 = {}) {
  const t0 = Date.now(), p = V.pitch(x16), b = V.bands(x16), d = V.describe(p, b), key = V.keyOf(Float64Array.from(d.hist));
  // SP.multiPlan für eine Stimme: Stimmung nur, wenn sie sicher ist
  // stil: ein Name aus STILE oder die Stärke als Zahl (0 bis 1, wie der Regler im einfachen Weg; 0 lässt alles, wie es ist)
  const tuning = d.tuneConf > 0.5 ? +d.tuning.toFixed(1) : 0, scale = o2.scale || key.scale, [amount, hard] = typeof stil === 'number' ? [stil, false] : STILE[stil];
  const sh = amount > 0 ? V.targets(p.f0, d.act, d.st, { amount, hard, speed: 0.055, scale, tuning, steps: 0, semi: 0, cents: 0 }) : null;
  const y = sh ? V.psola(x, SR, p.f0, sh) : x.slice();
  return { y, sh, ms: Date.now() - t0, key, tuning, scale, art: d.sing >= 0.42 && d.held >= 0.08 ? 'gesang' : 'sprache', sing: d.sing, held: d.held };
}

/* ---------- messen: tools/smoke/gesang-mass.mjs ---------- */
// Abstand der Spektren zum Ideal in dB (2048er-Fenster, 0 bis 8 kHz, nur was höchstens 50 dB unter der Spitze liegt; Pegel je Bild abgezogen)
function klangAbstand(y, ideal, wahr) {
  const N = 2048, kmax = Math.floor(8000 / SR * N), w = new Float64Array(N); for (let i = 0; i < N; i++) w[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);
  const sp = (s, i) => { const c = Math.round((i + 0.5) * 480), a = c - N / 2; if (a < 0 || a + N > s.length) return null; const re = new Float64Array(N), im = new Float64Array(N); for (let j = 0; j < N; j++) re[j] = s[a + j] * w[j]; JETZT.fft(re, im, false); const o = new Float64Array(kmax - 2); for (let k = 2; k < kmax; k++) o[k - 2] = 20 * Math.log10(Math.hypot(re[k], im[k]) + 1e-9); return o; };
  const d = [];
  for (let i = 0; i < wahr.length; i += 2) {
    if (!(wahr[i] > 0)) continue; const A = sp(y, i), Z = sp(ideal, i); if (!A || !Z) continue; let top = -1e9; for (const v of Z) top = Math.max(top, v);
    const e = []; for (let k = 0; k < Z.length; k++) if (Z[k] > top - 50) e.push(A[k] - Z[k]); const mu = e.reduce((s, v) => s + v, 0) / e.length; d.push(Math.sqrt(e.reduce((s, v) => s + (v - mu) ** 2, 0) / e.length));
  }
  return median(d);
}

/* ---------- Liedtext, Gesprochenes, Musik im Mikrofon ---------- */
const cent = v => (v > 0 ? 1200 * Math.log2(v / 440) : NaN);
// Ausklang: Wie weit zieht das Stimmen ein Abfallen am Ende (raues Ende, die letzten 150 ms) zurück zum Ton? Verschiebung im
// Ausklang (130 bis 20 ms vor dem Ende) gegen die im gehaltenen Teil, je Ton mit rauem Ende, in Cent (positiv: zurück zum Ton)
function ausklang(L, x, y) {
  const a = tonhoehe(x, L.wahr), b = tonhoehe(y, L.wahr), d = i => cent(b.f[i]) - cent(a.f[i]);
  return L.noten.filter(nt => nt.rau).map(nt => {
    const i0 = Math.round(nt.t0 * 100), i1 = Math.round(nt.t1 * 100), body = [], tail = [];
    for (let i = i0 + 12; i < i1 - 16; i++) if (isFinite(d(i))) body.push(d(i));
    for (let i = i1 - 13; i < i1 - 2; i++) if (isFinite(d(i))) tail.push(d(i));
    return median(tail) - median(body);
  });
}
// Gesprochenes: wie weit das Stimmen die Tonhöhe gesprochener Silben verändert (Cent je 10 ms: Mittel und 95 %)
function gesprochen(L, x, y) {
  const a = tonhoehe(x, L.wahr), b = tonhoehe(y, L.wahr), e = [];
  for (const nt of L.noten.filter(n => n.sprechen)) for (let i = Math.round(nt.t0 * 100) + 2; i < Math.round(nt.t1 * 100) - 2; i++) if (a.f[i] > 0 && b.f[i] > 0) e.push(Math.abs(cent(b.f[i]) - cent(a.f[i])));
  return [e.reduce((s, v) => s + v, 0) / e.length, pctl(e, 0.95)];
}
// Musik im Mikrofon: Der Tonhöhenwandler aus der Seite sucht seine Marken im Gemisch, verschiebt hier aber nur die Stimme (er ist
// linear in dem, was er verschiebt). So misst der Test, was aus der Stimme wird, ohne dass die Musik die Messung stört.
const nurStimme = datei => {
  const s = fs.readFileSync(datei, 'utf8'), a = s.indexOf('    function psola(x, sr, f0, shift, onP) {'), b = s.indexOf('    const lib = {', a);
  let ps = a < 0 || b < a ? '' : s.slice(a, b); const cut = ps.indexOf('        if (M.length < 4) continue;');
  if (cut < 0 || !ps.includes('y = x.slice()')) { console.error(`Tonhöhenwandler in ${datei} nicht gefunden.`); process.exit(1); }
  ps = ps.slice(0, cut).replace('function psola(x, sr, f0, shift, onP) {', 'function psola(x, sr, f0, shift, onP, xs) {').replace('y = x.slice()', 'y = xs.slice()') + ps.slice(cut).replace(/\bx\[/g, 'xs[');
  return new Function(ps + '\nreturn psola;')();
};
const ALLEIN = { jetzt: nurStimme(path.join(ROOT, 'android/app/src/main/assets/www/index.html')), vorher: nurStimme(path.join(ROOT, 'web/schnittplatz.html')) };
// Untertöne: Bilder, in denen die Tonhöhe der App mehr als 250 Cent neben der gesungenen liegt (Oktave, Quinte darunter)
const fehlTon = (V, L, x16) => { const p = V.pitch(x16); let f = 0; for (let i = 0; i < L.wahr.length && i < p.f0.length; i++) if (L.wahr[i] > 0 && p.f0[i] > 0 && Math.abs(cent(p.f0[i]) - cent(L.wahr[i])) > 250) f++; return f; };

/* ---------- Läufe ---------- */
const E = {}, lieder = {};
for (const [name, L] of Object.entries(LIEDER)) {
  const S = sing(L), x16 = auf16k(S.x); lieder[name] = { ...S, x16 };
  E[name] = {};
  for (const stil of Object.keys(STILE)) {
    const j = stimmen(JETZT, S.x, x16, stil), v = stimmen(VORHER, S.x, x16, stil);
    E[name][stil] = { jetzt: { ...messen(S, S.x, j.y), ms: j.ms, key: j.key.root + (j.key.minor ? 'm' : ''), scale: j.scale, tuning: j.tuning, art: j.art }, vorher: { ...messen(S, S.x, v.y), scale: v.scale, tuning: v.tuning } };
  }
}
const ohneAussen = r => r.noten.filter(t => !t.aussen), mittel = (r, f = t => Math.abs(t.nachher)) => { const a = ohneAussen(r).map(f); return a.reduce((s, v) => s + v, 0) / a.length; }, maxi = r => Math.max(...ohneAussen(r).map(t => Math.abs(t.nachher)));
const roh = r => mittel(r, t => Math.abs(t.vorher));
const zeile = (n, s) => `${n} ${z(roh(E[n][s].jetzt))} → vorher ${z(mittel(E[n][s].vorher))}, jetzt ${z(mittel(E[n][s].jetzt))} (höchstens ${z(maxi(E[n][s].jetzt))})`;

// I1 gehaltene Töne
const GEH = ['pop', 'tief', 'tonart', 'zimmer', 'hoch', 'bass'], GR = { natur: [9, 14], pop: [2.5, 6], effekt: [2, 5] };
for (const s of Object.keys(STILE)) check(GEH.every(n => mittel(E[n][s].jetzt) <= GR[s][0] && maxi(E[n][s].jetzt) <= GR[s][1]),
  `I1 ${s === 'natur' ? 'Natürlich' : s === 'pop' ? 'Pop' : 'Effekt'}: gehaltene Töne im Mittel höchstens ${String(GR[s][0]).replace('.', ',')} Cent neben dem Ziel, keiner mehr als ${GR[s][1]}`, GEH.map(n => zeile(n, s)).join(' · '));
// I2 schnelle Läufe
check(Object.keys(STILE).every(s => mittel(E.schnell[s].jetzt) <= 9 && maxi(E.schnell[s].jetzt) <= 15 && mittel(E.schnell[s].jetzt) < mittel(E.schnell[s].vorher)),
  'I2 schnelle Läufe (Töne von 130 bis 200 ms): im Mittel höchstens 9 Cent daneben, keiner mehr als 15, besser als vorher', Object.keys(STILE).map(s => `${s}: ${zeile('schnell', s)}`).join(' · '));
// I3 Vibrato bleibt (Natürlich, Pop)
const vib = (s, w = 'jetzt') => Object.keys(LIEDER).filter(n => !LIEDER[n].musik).flatMap(n => E[n][s][w].noten.filter(t => t.vib && isFinite(t.wi)).map(t => t.wo / t.wi));
const v3 = [...vib('natur'), ...vib('pop')];
check(v3.length >= 12 && v3.every(r => r >= 0.9 && r <= 1.15), 'I3 Vibrato bleibt bei Natürlich und Pop (Tiefe nachher 0,9- bis 1,15-mal so groß)', `${v3.length} Töne, ${z(Math.min(...v3), 2)} bis ${z(Math.max(...v3), 2)}`);
// I4 Effekt: Vibrato glatt, ohne Flattern zwischen zwei Tönen
const v4 = Object.keys(LIEDER).flatMap(n => E[n].effekt.jetzt.noten.filter(t => t.vib && isFinite(t.wi))), v4v = Object.keys(LIEDER).flatMap(n => E[n].effekt.vorher.noten.filter(t => t.vib && isFinite(t.wi)));
check(v4.every(t => t.wo <= 6 && t.wo <= 0.4 * t.wi), 'I4 Effekt: Vibrato wird glatt (höchstens 6 Cent Wackeln, höchstens 40 % des gesungenen), kein Flattern zwischen zwei Tönen',
  `jetzt höchstens ${z(Math.max(...v4.map(t => t.wo)))} Cent; vorher höchstens ${z(Math.max(...v4v.map(t => t.wo)))} Cent`);
// I5 Anschleifen bleibt (Natürlich, Pop)
const sch = (s, w = 'jetzt') => ['pop', 'tief', 'zimmer'].flatMap(n => E[n][s][w].noten.filter(t => t.schleif).map(t => t.schleif[1] / t.schleif[0]));
const s5 = [...sch('natur'), ...sch('pop')];
check(s5.length >= 6 && s5.every(r => r >= 0.75 && r <= 1.25), 'I5 Anschleifen von unten bleibt bei Natürlich und Pop (75 bis 125 % der Tiefe)', `${s5.map(r => z(r * 100, 0) + ' %').join(', ')}`);
// I6 gewollte Töne außerhalb der Tonart: mit C-Dur als Tonart (als wäre sie erkannt), Pop
const L6 = lieder.tonart, g6 = { jetzt: messen(L6, L6.x, stimmen(JETZT, L6.x, L6.x16, 'pop', { scale: 2741 }).y), vorher: messen(L6, L6.x, stimmen(VORHER, L6.x, L6.x16, 'pop', { scale: 2741 }).y) };
const au = r => r.noten.filter(t => t.aussen);
check(au(g6.jetzt).length === 2 && au(g6.jetzt).every(t => Math.abs(t.nachher) <= 8), 'I6 sauber gesungene Töne außerhalb der Tonart (Fis und B in C-Dur) bleiben (höchstens 8 Cent daneben)',
  `jetzt ${au(g6.jetzt).map(t => z(t.nachher)).join(' und ')} Cent; vorher zum Nachbarton gezogen: ${au(g6.vorher).map(t => z(t.nachher)).join(' und ')} Cent`);
// I7 Tonart und Stimmung erst bei genug gehaltenen Tönen
const g7 = E.schnell.pop;
check(g7.jetzt.scale === 4095 && g7.jetzt.tuning === 0 && E.pop.pop.jetzt.scale === 2741, 'I7 Tonart und Stimmung erst ab 4 s gehaltener Töne: im kurzen Lauf alle Halbtöne und A = 440 Hz; im Pop-Lied C-Dur',
  `kurzer Lauf jetzt Maske ${g7.jetzt.scale}, Stimmung ${z(g7.jetzt.tuning)}; vorher Maske ${g7.vorher.scale}, Stimmung ${z(g7.vorher.tuning)}`);
// I8 Klang: keine Klicks, Pegel bleibt, Perioden gleichmäßig; der Tonhöhenwandler verändert den Klang weniger als vorher
const alle = Object.keys(LIEDER).flatMap(n => Object.keys(STILE).map(s => [n, s, E[n][s].jetzt]));
check(alle.every(([, , r]) => r.klicks === 0 && r.pegel[1] >= -1.5 && r.pegel[2] <= 1.5 && r.perioden <= 0.01), 'I8 keine Klicks, Pegel im Stimmhaften ±1,5 dB (5 bis 95 %), Perioden so gleichmäßig wie vorher',
  `Klicks ${alle.reduce((s, [, , r]) => s + r.klicks, 0)}, Pegel ${z(Math.min(...alle.map(([, , r]) => r.pegel[1])))} bis ${z(Math.max(...alle.map(([, , r]) => r.pegel[2])))} dB, Perioden höchstens ${z(Math.max(...alle.map(([, , r]) => r.perioden)), 4)} schlechter`);
const L8 = lieder.pop, fest = V => { const p = V.pitch(L8.x16), sh = new Float32Array(p.f0.length); for (let i = 0; i < sh.length; i++) if (p.f0[i]) sh[i] = 5; return { y: V.psola(L8.x, SR, p.f0, sh), sh }; };
const k8j = fest(JETZT), k8v = fest(VORHER), ideal = sing(LIEDER.pop, Array.from(k8j.sh)).x;
const g8 = { jetzt: klangAbstand(k8j.y, ideal, L8.wahr), vorher: klangAbstand(k8v.y, ideal, L8.wahr), roh: klangAbstand(L8.x, ideal, L8.wahr) };
check(g8.jetzt <= g8.vorher - 0.2, 'I8 Tonhöhenwandler: um 5 Cent verschoben näher am Ideal (dieselbe Stimme, so gesungen) als vorher',
  `Abstand der Spektren ${z(g8.jetzt, 2)} dB, vorher ${z(g8.vorher, 2)} dB (unbearbeitet ${z(g8.roh, 2)} dB)`);
// I9 als Gesang erkannt (sonst stimmt die App nicht), schnell genug
const art = Object.keys(LIEDER).map(n => [n, E[n].pop.jetzt.art]), ms = Math.max(...Object.keys(LIEDER).flatMap(n => Object.keys(STILE).map(s => E[n][s].jetzt.ms / (lieder[n].x.length / SR) * 10)));
check(art.every(([, a]) => a === 'gesang') && ms <= 1500, 'I9 alle Lieder als Gesang erkannt; Untersuchen und Stimmen höchstens 1,5 s je 10 s Gesang', `${art.map(([n, a]) => n + ' ' + a).join(', ')}; höchstens ${z(ms, 0)} ms je 10 s`);

// I10 Zweitstimme: aus der Stimme erzeugt, eine Terz darüber in C-Dur (wie im Bereich Stimmen); jede Note liegt auf ihrem Ton
const zweit = V => {
  const L = lieder.pop, p = V.pitch(L.x16), d = V.describe(p, V.bands(L.x16)), sh = V.targets(p.f0, d.act, d.st, { amount: 0, hard: false, speed: 0.055, scale: 2741, tuning: 0, steps: 2, semi: 0, cents: 0 });
  const y = V.psola(L.x, SR, p.f0, sh), hin = Float64Array.from(L.wahr, (f, i) => (f > 0 ? f * Math.pow(2, (sh[i] || 0) / 1200) : 0)), tr = tonhoehe(y, hin);
  const terz = k => { let c = 2; while (c > 0) { k++; if ((2741 >> (((k % 12) + 12) % 12)) & 1) c--; } return k; };
  return L.noten.map(nt => { const e = []; for (let i = Math.round(nt.t0 * 100) + 10; i < Math.round(nt.t1 * 100) - 6; i++) if (tr.f[i] > 0) e.push(1200 * Math.log2(tr.f[i] / 440) - (terz(nt.midi) - 69) * 100); return median(e); });
};
const g10 = { jetzt: zweit(JETZT), vorher: zweit(VORHER) }, gm = a => Math.max(...a.map(Math.abs));
check(g10.jetzt.every(e => Math.abs(e) <= 6), 'I10 Zweitstimme (Terz darüber in C-Dur): jede Note auf ihrem Ton (höchstens 6 Cent daneben)', `jetzt höchstens ${z(gm(g10.jetzt))} Cent, vorher höchstens ${z(gm(g10.vorher))} Cent`);

// I11 Liedtext: Konsonanten vor den Tönen, hauchige Einsätze, raue Enden
const T11 = Object.keys(STILE).map(s => [s, E.text[s].jetzt]);
check(T11.every(([s, r]) => mittel(r) <= GR[s][0] && maxi(r) <= GR[s][1] && r.klicks === 0 && r.noten.every(t => t.spr === 0)),
  'I11 Liedtext (Konsonanten vor den Tönen, hauchige Einsätze, raue Enden): Töne so genau wie in I1, keine Klicks, keine Sprünge',
  T11.map(([s, r]) => `${s}: ${zeile('text', s)}, Klicks ${r.klicks}, Sprünge ${r.noten.reduce((q, t) => q + t.spr, 0)}`).join(' · '));
// I12 Ausklang: Abfallen und raues Ende bleiben bei Natürlich und Pop
const g12 = {}; for (const s of ['natur', 'pop']) for (const [w, V] of [['jetzt', JETZT], ['vorher', VORHER]]) { const L = lieder.text; g12[s + ' ' + w] = ausklang(L, L.x, stimmen(V, L.x, L.x16, s).y); }
check(['natur', 'pop'].every(s => g12[s + ' jetzt'].every(v => Math.abs(v) <= 15)), 'I12 Abfallen am Ende (raues Ende, 300 Cent in 150 ms) bleibt bei Natürlich und Pop: höchstens 15 Cent zurück zum Ton gezogen',
  Object.entries(g12).map(([k, a]) => `${k} ${a.map(v => z(v)).join(', ')}`).join(' · '));
// I13 Gesprochenes im Lied bleibt bei Natürlich und Pop; die gesungenen Zeilen werden gestimmt
const g13 = {}; for (const s of Object.keys(STILE)) for (const [w, V] of [['jetzt', JETZT], ['vorher', VORHER]]) { const L = lieder.sprechen; g13[s + ' ' + w] = gesprochen(L, L.x, stimmen(V, L.x, L.x16, s).y); }
check(['natur', 'pop'].every(s => g13[s + ' jetzt'][0] <= 2 && g13[s + ' jetzt'][1] <= 5) && mittel(E.sprechen.pop.jetzt) <= GR.pop[0] && maxi(E.sprechen.pop.jetzt) <= GR.pop[1],
  'I13 gesprochene Sätze im Lied bleiben bei Natürlich und Pop (im Mittel höchstens 2 Cent, 95 % höchstens 5 Cent verändert); die gesungenen Zeilen dazwischen wie in I1 (Pop)',
  `${Object.entries(g13).map(([k, [m, q]]) => `${k} ${z(m)}/${z(q)}`).join(' · ')}; gesungen: ${zeile('sprechen', 'pop')}`);
// I14 Musik im Mikrofon (ein Klang in C-Dur, 15 und 10 dB unter der Stimme): keine Untertöne; die Stimme wird gestimmt, kein Ton
// schlechter als gesungen; wo nur Musik klingt, bleibt alles, wie es war
const L14 = { 'mikro': lieder.mikro }; for (const [k, l] of [['mikro 10 dB', { ...LIEDER.mikro, musik: 10 }], ['tief mit Musik', { ...LIEDER.tief, musik: 15 }]]) { const S = sing(l); L14[k] = { ...S, x16: auf16k(S.x) }; }
const g14 = { fehl: {}, stimme: {}, luecken: 0 };
for (const [n, L] of [...Object.keys(LIEDER).filter(k => k !== 'mikro').map(k => [k, lieder[k]]), ...Object.entries(L14)]) g14.fehl[n] = { jetzt: fehlTon(JETZT, L, L.x16), vorher: fehlTon(VORHER, L, L.x16) };
for (const n of ['mikro', 'mikro 10 dB']) for (const s of Object.keys(STILE)) for (const [w, V] of [['jetzt', JETZT], ['vorher', VORHER]]) {
  const L = L14[n], j = stimmen(V, L.x, L.x16, s), p = V.pitch(L.x16), yv = ALLEIN[w](L.x, SR, p.f0, j.sh, null, L.stimme), r = messen(L, L.stimme, yv);
  g14.stimme[`${n} ${s} ${w}`] = { mittel: mittel(r), maxi: maxi(r), schlechter: Math.max(...r.noten.map(t => Math.abs(t.nachher) - Math.abs(t.vorher))) };
  if (w === 'jetzt') for (let i = 30; i < L.wahr.length; i++) if (!L.wahr.slice(Math.max(0, i - 3), i + 4).some(v => v > 0)) for (let q = i * 480; q < (i + 1) * 480; q++) g14.luecken = Math.max(g14.luecken, Math.abs(j.y[q] - L.x[q]));
}
const s14 = k => g14.stimme[k];
check(Object.values(g14.fehl).every(f => f.jetzt === 0) && s14('mikro pop jetzt').mittel <= 4 && s14('mikro 10 dB pop jetzt').mittel <= 6 && Object.entries(g14.stimme).filter(([k]) => k.endsWith('jetzt')).every(([, v]) => v.schlechter <= 3) && g14.luecken <= 1e-6,
  'I14 Musik im Mikrofon (Klang in C-Dur, 15 und 10 dB unter der Stimme): die Tonhöhe der App liegt nie eine Oktave oder Quinte daneben (in keinem Lied); die Stimme nach dem Stimmen (Pop) im Mittel höchstens 4 bzw. 6 Cent daneben, kein Ton mehr als 3 Cent schlechter als gesungen; wo nur Musik klingt, bleibt sie unverändert',
  `daneben (Bilder) jetzt ${Object.entries(g14.fehl).map(([k, f]) => k + ' ' + f.jetzt).join(', ')}; vorher mit Musik ${['mikro', 'mikro 10 dB', 'tief mit Musik'].map(k => k + ' ' + g14.fehl[k].vorher).join(', ')} · Stimme ${Object.entries(g14.stimme).filter(([k]) => / pop /.test(k)).map(([k, v]) => `${k.replace(' pop', '')} ${z(v.mittel)} (höchstens ${z(v.maxi)})`).join(', ')} · schlechter als gesungen höchstens ${z(Math.max(...Object.entries(g14.stimme).filter(([k]) => k.endsWith('jetzt')).map(([, v]) => v.schlechter)))} Cent · Lücken ${g14.luecken.toExponential(1)}`);
// I15 lange Aufnahme (gut 3 Minuten): schnell genug, vollständig, Pegel bleibt
const S15 = sing(LANG), x15 = auf16k(S15.x), j15 = stimmen(JETZT, S15.x, x15, 'pop'), sek = S15.x.length / SR, pg15 = [];
for (let i = 0; i < S15.wahr.length; i++) { if (!(S15.wahr[i] > 0)) continue; let ex = 0, ey = 0; for (let q = i * 480; q < (i + 1) * 480; q++) { ex += S15.x[q] ** 2; ey += j15.y[q] ** 2; } if (ex > 1e-9) pg15.push(10 * Math.log10((ey + 1e-12) / ex)); }
const g15 = { sek, ms10: j15.ms / sek * 10, ganz: j15.y.length === S15.x.length && j15.y.every(v => isFinite(v)), pegel: [pctl(pg15, 0.05), pctl(pg15, 0.95)] };
check(g15.ms10 <= 1500 && g15.ganz && g15.pegel[0] >= -1.5 && g15.pegel[1] <= 1.5, 'I15 lange Aufnahme (gut 3 Minuten): Untersuchen und Stimmen höchstens 1,5 s je 10 s, Ergebnis vollständig, Pegel im Stimmhaften ±1,5 dB',
  `${z(sek, 0)} s in ${z(j15.ms / 1000, 1)} s (${z(g15.ms10, 0)} ms je 10 s), ${g15.ganz ? 'vollständig' : 'UNVOLLSTÄNDIG'}, Pegel ${z(g15.pegel[0])} bis ${z(g15.pegel[1])} dB`);

// I16 Die Stärke ist stufenlos (der Regler im einfachen Weg, docs/ABNAHME.md): von 0 bis 75 % rückt die Mitte der Töne immer
// genauer aufs Ziel, Vibrato bleibt; von 75 bis 100 % wird das Vibrato gleichmäßig ruhiger, bis zum Effekt. Auf jeder Stufe
// ohne Klicks, Pegel wie gesungen. Die Zahl für die Anzeige („gestimmt … Cent“) fällt mit.
const STUFEN = [0, 0.2, 0.4, 0.6, 0.75, 0.8, 0.85, 0.9, 0.95, 1], g16 = {};
for (const n of ['pop', 'tief', 'text', 'zimmer']) g16[n] = STUFEN.map(am => {
  const L = lieder[n], j = stimmen(JETZT, L.x, L.x16, am), r = messen(L, L.x, j.y), T = r.noten.filter(t => !t.aussen && isFinite(t.nachher)), vb = r.noten.filter(t => t.vib && isFinite(t.wi) && t.wi > 0).map(t => t.wo / t.wi);
  return { am, mittel: T.reduce((s, t) => s + Math.abs(t.nachher), 0) / T.length, vib: vb.reduce((s, v) => s + v, 0) / vb.length, vmin: Math.min(...vb), vmax: Math.max(...vb), klicks: r.klicks, pegel: [r.pegel[1], r.pegel[2]], dev: j.sh && j.sh.dev ? j.sh.dev[1] : null };
});
const ok16 = Object.values(g16).every(R => {
  const bis = R.filter(q => q.am <= 0.75), ab = R.filter(q => q.am >= 0.75);
  return bis.every((q, i) => !i || q.mittel <= bis[i - 1].mittel + 0.3) && bis[bis.length - 1].mittel <= GR.pop[0] && bis.every(q => q.vmin >= 0.9 && q.vmax <= 1.15)
    && ab.every((q, i) => !i || (q.vib <= ab[i - 1].vib - 0.08 && q.mittel <= GR.pop[0])) && R.find(q => q.am === 0.9).vib >= 0.4 && R.find(q => q.am === 0.9).vib <= 0.7 && R[R.length - 1].vmax <= 0.4
    && R.every(q => q.klicks === 0 && q.pegel[0] >= -1.5 && q.pegel[1] <= 1.5) && R.filter(q => q.dev !== null).every((q, i, a) => !i || q.dev <= a[i - 1].dev + 0.3);
});
check(ok16, 'I16 die Stärke ist stufenlos: bis 75 % rücken die Töne immer genauer aufs Ziel und das Vibrato bleibt (0,9- bis 1,15-mal); von 75 bis 100 % wird es je 5 % um mindestens 0,08 ruhiger (bei 90 % 0,4- bis 0,7-mal, bei 100 % höchstens 0,4-mal); nirgends Klicks, Pegel ±1,5 dB; die angezeigte Abweichung fällt mit',
  Object.entries(g16).map(([n, R]) => `${n}: Töne ${R.map(q => z(q.mittel)).join(' ')} Cent · Vibrato ${R.map(q => z(q.vib, 2)).join(' ')} · Anzeige ${R.filter(q => q.dev !== null).map(q => z(q.dev)).join(' ')}`).join(' | '));
// I17 Die Enden des Reglers: 0 % lässt jeden Abtastwert, wie er ist; 100 % ist genau der Stil Effekt
const g17 = {}; { const L = lieder.pop, null0 = stimmen(JETZT, L.x, L.x16, 0).y, voll = stimmen(JETZT, L.x, L.x16, 1).y, eff = stimmen(JETZT, L.x, L.x16, 'effekt').y; let d0 = 0, d1 = 0; for (let i = 0; i < L.x.length; i++) { d0 = Math.max(d0, Math.abs(null0[i] - L.x[i])); d1 = Math.max(d1, Math.abs(voll[i] - eff[i])); } g17.null = d0; g17.voll = d1; }
check(g17.null === 0 && g17.voll === 0, 'I17 die Enden des Reglers: bei 0 % bleibt jeder Abtastwert, wie er ist; 100 % ist genau der Stil Effekt', `größter Unterschied ${g17.null} und ${g17.voll}`);
// I18 Sofort hören: Der Arbeiter stimmt einen Ausschnitt (op „tune“ mit „ab“, so ruft ihn die Vorschau) genau so wie dieselbe
// Stelle im ganzen Lied. Der Ausschnitt reicht bis zur nächsten Pause; das Ziel kommt immer aus der ganzen Spur.
const g18 = {};
for (const n of ['pop', 'tief', 'text', 'zimmer']) {
  const L = lieder[n], p = JETZT.pitch(L.x16), d = JETZT.describe(p, JETZT.bands(L.x16)), key = JETZT.keyOf(Float64Array.from(d.hist)), o = { amount: 0.85, hard: false, speed: 0.055, scale: key.scale, tuning: 0, steps: 0, semi: 0, cents: 0 };
  const gain = Float32Array.from({ length: p.f0.length }, (_, i) => 0.7 + 0.3 * Math.sin(i / 37)), auf = { sr: SR, f0: p.f0, act: d.act, st: d.st, gain, o };      // eine Pegelkurve je 10 ms, wie die App sie mitgibt
  const ganz = JETZT.frag({ op: 'tune', x: L.x.slice(), ...auf }); let schlecht = -Infinity, zahl = 0, lang = 0;
  for (const [a, b] of [[250, 520], [480, 830], [90, 300]]) {
    let i0 = Math.min(a, p.f0.length - 2), i1 = Math.min(b, p.f0.length); while (i0 > 0 && p.f0[i0] > 0) i0--; while (i1 < p.f0.length && p.f0[i1 - 1] > 0) i1++;
    const s0 = i0 * 480, s1 = Math.min(L.x.length, i1 * 480), teil = JETZT.frag({ op: 'tune', x: L.x.slice(s0, s1), ab: i0, ...auf }); lang += teil.y.length;
    let e = 0, q = 0; for (let i = 0; i < teil.y.length; i++) { const dd = teil.y[i] - ganz.y[s0 + i]; e += dd * dd; q += ganz.y[s0 + i] ** 2; if (Math.abs(dd) > 1e-4) zahl++; } schlecht = Math.max(schlecht, 10 * Math.log10((e + 1e-20) / (q + 1e-20)));
  }
  // „ziel“ (für das Bild der Tonhöhe) liefert dieselbe Korrektur wie „tune“
  const zl = JETZT.frag({ op: 'ziel', f0: p.f0, act: d.act, st: d.st, o }); let dz = 0; for (let i = 0; i < zl.shift.length; i++) dz = Math.max(dz, Math.abs(zl.shift[i] - ganz.shift[i]));
  g18[n] = { db: schlecht, anders: zahl / lang, ziel: dz, dev: zl.dev };
}
check(Object.values(g18).every(r => r.db <= -60 && r.anders <= 0.001 && r.ziel === 0 && r.dev), 'I18 sofort hören: Ein Ausschnitt, den der Arbeiter für die Vorschau stimmt, gleicht derselben Stelle im ganzen Lied (Unterschied höchstens −60 dB, höchstens 1 von 1000 Abtastwerten anders); das Ziel für das Bild ist dasselbe',
  Object.entries(g18).map(([n, r]) => `${n} ${z(r.db, 0)} dB, ${z(r.anders * 1000, 2)} von 1000, Ziel ${r.ziel === 0 ? 'gleich' : 'ANDERS'}`).join(' · '));

fs.writeFileSync(path.join(OUT, 'gesang.json'), JSON.stringify({ E, g6, g8, g10, g12, g13, g14, g15, g16, g17, g18 }, null, 1));
console.log(`  (${((Date.now() - t00) / 1000).toFixed(0)} s; Werte in tools/smoke/out/gesang.json)`);
console.log(fails.length ? `\nGesang: ${fails.length} Prüfung(en) nicht bestanden.` : '\nGesang: alle Prüfungen bestanden.');
process.exit(fails.length ? 1 : 0);
