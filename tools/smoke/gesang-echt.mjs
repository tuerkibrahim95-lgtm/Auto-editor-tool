// Gesang stimmen an echten Stimmen (docs/ABNAHME.md, I30 bis I35).
//
//   node tools/smoke/gesang-echt.mjs        (vorher: python3 tools/prepare_assets.py --no-model)
//
// Anlass (23. Dezember 2026): Ibo: „Das geht noch besser.“ Der Messgesang (tools/smoke/gesang-synth.mjs) singt jeden Ton
// ruhig; echte Stimmen wackeln im Ton um einen halben Halbton und mehr, schleifen an und liegen oft zwischen zwei
// Halbtönen. Mit echten Aufnahmen zeigte sich: Die App hielt zwei von drei Sängern für Sprecher (dann stimmt sie nichts),
// und beim Stimmen setzte sie in jeden siebten Ton einen Schritt, den niemand gesungen hat (ein Ton zwischen zwei Halbtönen
// wurde zu zwei Tönen; ein langes Anschleifen schoss über das Ziel hinaus).
// Dieser Test rechnet wie tools/smoke/gesang.mjs mit dem Rechen-Arbeiter aus der gebauten Seite, ohne Browser, an
//   - drei Aufnahmen aus vocadito (tools/quality/referenz/gesang, CC BY 4.0, drei Stimmen, zu einer gibt es Noten von zwei Musikern)
//   - echter Sprache (tools/quality/referenz/sprache-echt, CC BY 4.0) und den vier Vergleichsaufnahmen mit künstlicher Stimme
//   I30  echter Gesang gilt als Gesang: ganz, in Ausschnitten von 8 s, mit Rauschen, Telefonklang, Hall, langsamer abgespielt
//   I31  Sprache bleibt Sprache: ganz, in Ausschnitten von 8 s, mit Hall und langsamer abgespielt
//   I32  Gegenprobe: Die Regel davor (derselbe Arbeiter aus web/schnittplatz.html) hält echte Sänger für Sprecher
//   I33  das Stimmen erfindet keine Tonschritte: Die Korrektur bewegt sich nirgends schneller als die Stimme; ein Ton, den zwei
//        Musiker als einen gehört haben, bekommt keinen Schritt; die Töne landen auf dem Ton, den die Musiker gehört haben
//   I34  Gegenprobe: Ohne die Regeln für echte Stimmen entstehen solche Schritte
//   I35  das Stimmen schadet echten Stimmen nicht: Der Tonhöhenwandler trifft, was er soll; keine Klicks, Pegel, Gleichmaß
//        der Perioden und Klangfarbe bleiben; die Abweichung vom Ton sinkt
// Ergebnis: tools/smoke/out/gesang-echt.json
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { SR, auf16k, biquad } from './gesang-synth.mjs';
import { tonhoehe, median, pctl, arbeiter } from './gesang-mass.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const OUT = path.join(ROOT, 'tools/smoke/out'), REF = path.join(ROOT, 'tools/quality/referenz');
fs.mkdirSync(OUT, { recursive: true });
const fails = [], rows = [], E = {};
const check = (ok, what, info = '') => { console.log(`${ok ? 'OK  ' : 'FEHL'} ${what}${info ? ': ' + info : ''}`); rows.push({ ok: !!ok, what, info }); if (!ok) fails.push(what); };
const z = (x, n = 2) => (x === null || x === undefined || !isFinite(x) ? '–' : x.toFixed(n).replace('.', ',').replace('-', '−'));
const t00 = Date.now();
const JETZT = arbeiter(path.join(ROOT, 'android/app/src/main/assets/www/index.html'));
const VORHER = arbeiter(path.join(ROOT, 'web/schnittplatz.html'));

/* ---------- Aufnahmen ---------- */
const lade = f => { const b = execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-vn', '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 }); return new Float32Array(b.buffer, b.byteOffset, b.length >> 2).slice(); };
const GESANG = Object.fromEntries(['vocadito_1', 'vocadito_10', 'vocadito_14'].map(n => [n, lade(path.join(REF, 'gesang', n + '.flac'))]));
const SPRACHE = { 'echt, Frau': lade(path.join(REF, 'sprache-echt/speech-female.flac')), 'echt, Mann': lade(path.join(REF, 'sprache-echt/speech-male.flac')), ...Object.fromEntries(['sprache', 'sprache-b', 'sprache-c', 'sprache-w'].map(n => ['künstlich ' + n, lade(path.join(REF, n + '.mp4'))])) };
const noten = a => fs.readFileSync(path.join(REF, 'gesang/vocadito_1_notes' + a + '.csv'), 'utf8').trim().split('\n').map(l => l.split(',').map(Number)).map(([t, hz, d]) => ({ t, d, c: 1200 * Math.log2(hz / 440) }));

/* ---------- Varianten, wie ein Handy sie liefert (alles fest, kein Zufall von außen) ---------- */
let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 - 0.5; };
// Lautheit der Stimme: die lautere Hälfte der 50-ms-Blöcke
const laut = x => { const B = 2400, e = []; for (let i = 0; i + B <= x.length; i += B) { let s = 0; for (let j = 0; j < B; j++) s += x[i + j] * x[i + j]; e.push(s / B); } e.sort((a, b) => a - b); const h = e.slice(e.length >> 1); return Math.sqrt(h.reduce((s, v) => s + v, 0) / h.length + 1e-20); };
const tempo = f => x => { const y = new Float32Array(Math.floor(x.length / f)); for (let i = 0; i < y.length; i++) { const p = i * f, k = Math.floor(p), t = p - k; y[i] = (x[k] || 0) * (1 - t) + (x[k + 1] || 0) * t; } return y; };
const VAR = {
  'Rauschen (15 dB unter der Stimme)': x => { seed = 7; const g = laut(x) * Math.pow(10, -15 / 20) * Math.sqrt(12), y = new Float32Array(x.length); for (let i = 0; i < x.length; i++) y[i] = x[i] + rnd() * g; return y; },
  'Telefonklang (250 bis 3800 Hz)': x => biquad(biquad(x, 'hoch', 250, 0.7), 'tief', 3800, 0.7),
  'Hall (Zimmer)': x => { seed = 11; const n = Math.round(0.45 * SR), y = Float32Array.from(x); for (let k = 240; k < n; k += 97) { const g = rnd() * Math.exp(-k / (0.09 * SR)) * 0.21; for (let i = k; i < x.length; i++) y[i] += x[i - k] * g; } return y; },
  'langsamer (0,84-fach, drei Halbtöne tiefer)': tempo(0.84)
};

/* ---------- wie die App: untersuchen, entscheiden ---------- */
const unt = (V, x) => { const x16 = auf16k(x), p = V.pitch(x16), b = V.bands(x16), d = V.describe(p, b); return { p, d }; };
// SP.voiceKind und die Wahl der Automatik (SP.guessMode), jetzt und davor
const artJetzt = d => (d.voicedRatio < 0.28 && d.onsetRate > 2.2 ? 'schlag' : d.active < 0.02 ? 'keine' : d.sing >= 0.5 ? 'gesang' : 'sprache'), singtJetzt = d => artJetzt(d) === 'gesang' && d.sing >= 0.55;
const artVorher = d => (d.voicedRatio < 0.28 && d.onsetRate > 2.2 ? 'schlag' : d.active < 0.02 ? 'keine' : d.sing >= 0.42 && d.held >= 0.08 ? 'gesang' : 'sprache'), singtVorher = d => artVorher(d) === 'gesang' && d.sing >= 0.5 && d.held >= 0.14;
const fenster = (x, sek = 8) => { const n = sek * SR, L = []; if (x.length < n * 1.25) return L; for (let a = 0; a + n <= x.length; a += n >> 1) L.push(x.subarray(a, a + n)); return L; };

/* I30: echter Gesang gilt als Gesang */
{
  const R = {}; let klein = 1, kleinF = 1, kleinV = 1, alle = true;
  for (const [n, x] of Object.entries(GESANG)) {
    const d = unt(JETZT, x).d, F = fenster(x).map(w => unt(JETZT, w).d.sing), Vr = Object.fromEntries(Object.entries(VAR).map(([v, f]) => [v, unt(JETZT, f(x)).d.sing]));
    R[n] = { sing: d.sing, lang: d.lang, ruhig: d.ruhig, stellen: d.stellen, fenster: F, varianten: Vr }; klein = Math.min(klein, d.sing); if (F.length) kleinF = Math.min(kleinF, ...F); kleinV = Math.min(kleinV, ...Object.values(Vr)); alle = alle && singtJetzt(d);
  }
  E.I30 = R;
  check(alle && klein >= 0.65 && kleinF >= 0.55 && kleinV >= 0.55,
    'I30 echter Gesang gilt als Gesang (die Automatik wählt Gesang ab 0,55): jede Aufnahme ganz mindestens 0,65, jeder Ausschnitt von 8 s und jede Variante (Rauschen, Telefonklang, Hall, langsamer) mindestens 0,55',
    Object.entries(R).map(([n, r]) => `${n} ${z(r.sing)} (lange Stücke ${z(r.lang)}, ruhig ${z(r.ruhig)}, ${r.stellen} Stellen${r.fenster.length ? ', Ausschnitte ab ' + z(Math.min(...r.fenster)) : ''}, Varianten ab ${z(Math.min(...Object.values(r.varianten)))})`).join(' · '));
}

/* I31: Sprache bleibt Sprache */
{
  const R = {}; let gross = 0, grossF = 0, grossV = 0, keine = true;
  for (const [n, x] of Object.entries(SPRACHE)) {
    const d = unt(JETZT, x).d, F = fenster(x).map(w => unt(JETZT, w).d.sing), Vr = Object.fromEntries(['Hall (Zimmer)', 'langsamer (0,84-fach, drei Halbtöne tiefer)'].map(v => [v, unt(JETZT, VAR[v](x)).d.sing]));
    R[n] = { sing: d.sing, art: artJetzt(d), lang: d.lang, ruhig: d.ruhig, stellen: d.stellen, fenster: F, varianten: Vr }; gross = Math.max(gross, d.sing); if (F.length) grossF = Math.max(grossF, ...F); grossV = Math.max(grossV, ...Object.values(Vr)); keine = keine && artJetzt(d) !== 'gesang';
  }
  E.I31 = R;
  check(keine && gross <= 0.2 && grossF <= 0.3 && grossV <= 0.4,
    'I31 Sprache bleibt Sprache (echte Stimmen und künstliche): jede Aufnahme ganz höchstens 0,2, jeder Ausschnitt von 8 s höchstens 0,3, mit Hall und langsamer abgespielt höchstens 0,4',
    Object.entries(R).map(([n, r]) => `${n} ${z(r.sing)} (lange Stücke ${z(r.lang)}, ruhig ${z(r.ruhig)}; Varianten bis ${z(Math.max(...Object.values(r.varianten)))})`).join(' · '));
}

/* I32: Gegenprobe mit der Regel davor */
{
  const R = {}; let erkannt = 0, sprache = 0;
  for (const [n, x] of Object.entries(GESANG)) { const d = unt(VORHER, x).d; R[n] = { sing: d.sing, held: d.held, art: artVorher(d), automatik: singtVorher(d) }; if (singtVorher(d)) erkannt++; }
  for (const [n, x] of Object.entries(SPRACHE)) { const d = unt(VORHER, x).d; if (artVorher(d) !== 'gesang') sprache++; }
  E.I32 = { gesang: R, spracheBleibt: sprache };
  check(erkannt <= 1 && sprache === Object.keys(SPRACHE).length,
    'I32 Gegenprobe: Die Regel davor (gehaltene Töne ohne Wackeln) hält mindestens zwei der drei echten Sänger für Sprecher; dieser Test hätte das gezeigt',
    Object.entries(R).map(([n, r]) => `${n}: ${r.automatik ? 'Gesang' : 'Sprache'} (${z(r.sing)}, gehalten ${z(r.held)})`).join(' · '));
}

/* ---------- Stimmen wie SP.prepareVoice ---------- */
const cent = f => (f > 0 ? 1200 * Math.log2(f / 440) : NaN), med = a => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[s.length >> 1] : NaN; };
const AN = {}; for (const [n, x] of Object.entries(GESANG)) { const { p, d } = unt(JETZT, x), key = JETZT.keyOf(Float64Array.from(d.hist)); AN[n] = { x, p, d, key, tuning: d.tuneConf > 0.5 ? +d.tuning.toFixed(1) : 0, c: Array.from(p.f0, cent) }; }
const zielMit = (V, n, amount) => { const a = AN[n]; return V.targets(a.p.f0, a.d.act, a.d.st, { amount, hard: amount >= 1, speed: 0.055, scale: a.key.scale, tuning: a.tuning, steps: 0, semi: 0, cents: 0 }); };
const ziel = (n, amount) => zielMit(JETZT, n, amount);

/* I33, I34: Das Stimmen erfindet keine Tonschritte */
// Drei Maße, je Stärke (Natürlich 40 %, Pop 75 %; darüber kommt der Effekt dazu, der Schritte machen soll):
//   schneller: Stellen, an denen sich die Korrektur in 80 ms um mindestens 50 Cent ändert, die Stimme (Median über 50 ms) aber
//              um höchstens 30. Dort macht die Korrektur eine Bewegung, die niemand gesungen hat.
//   schritt:   Töne, die ein Musiker als einen Ton gehört hat und in denen sich die Korrektur in 100 ms um mindestens 40 Cent ändert
//   aufDemTon: Töne, deren Mitte höchstens 25 Cent neben dem Ton liegt, den der Musiker gehört hat (vorher und nachher);
//   weiter:    Töne, die nach dem Stimmen mehr als 10 Cent weiter weg liegen als gesungen (und mehr als 25 daneben)
const schritte = (V, amount) => {
  const R = { schneller: 0, orte: [], noten: {} };
  for (const n of Object.keys(GESANG)) {
    const a = AN[n], f = a.p.f0, c = a.c, N = c.length, sh = zielMit(V, n, amount); let last = -99;
    const m5 = i => { const w = []; for (let u = -2; u <= 2; u++) if (f[i + u] > 0) w.push(c[i + u]); w.sort((x, y) => x - y); return w[w.length >> 1]; };
    const stimmhaft = (i, r) => { for (let u = -r; u <= r; u++) if (!(f[i + u] > 0)) return false; return true; };
    for (let i = 4; i + 4 < N; i++) { if (!stimmhaft(i, 4)) continue; const ds = sh[i + 4] - sh[i - 4], dc = m5(i + 4) - m5(i - 4); if (Math.abs(ds) >= 50 && Math.abs(dc) <= 30 && i - last > 20) { last = i; R.schneller++; R.orte.push(`${n} ${z(i / 100)} s (Korrektur ${z(ds, 0)} Cent, Stimme ${z(dc, 0)})`); } }
    if (n !== 'vocadito_1') continue;
    for (const an of ['A1', 'A2']) {
      const r = { noten: 0, vorher: 0, nachher: 0, weiter: 0, schritt: 0 };
      for (const nt of noten(an)) { const i0 = Math.round(nt.t * 100), i1 = Math.round((nt.t + nt.d) * 100), ein = [], aus = []; let st = 0;
        for (let i = i0 + 2; i < i1 - 2; i++) if (f[i] > 0) { ein.push(c[i]); aus.push(c[i] + sh[i]); }
        for (let i = i0 + 5; i < i1 - 5; i++) if (stimmhaft(i, 5)) st = Math.max(st, Math.abs(sh[i + 5] - sh[i - 5]));
        if (ein.length < 4) continue; r.noten++; const soll = Math.round((nt.c - a.tuning) / 100) * 100 + a.tuning, ev = Math.abs(med(ein) - soll), en = Math.abs(med(aus) - soll);
        if (ev <= 25) r.vorher++; if (en <= 25) r.nachher++; if (en > ev + 10 && en > 25) r.weiter++; if (st >= 40) r.schritt++; }
      R.noten[an] = r;
    }
  }
  return R;
};
{
  const S = { '40 %': schritte(JETZT, 0.4), '75 %': schritte(JETZT, 0.75) }, W = Object.values(S), Nn = W.flatMap(r => Object.values(r.noten));
  E.I33 = S;
  check(W.every(r => r.schneller === 0) && Nn.every(r => r.schritt === 0 && r.nachher >= 0.8 * r.noten && r.vorher <= 0.55 * r.noten && r.weiter <= 6),
    'I33 das Stimmen erfindet keine Tonschritte (Natürlich 40 % und Pop 75 %, drei echte Stimmen): Nirgends ändert sich die Korrektur schneller als die Stimme (50 Cent in 80 ms, wo die Stimme sich höchstens 30 bewegt); in keinem Ton, den ein Musiker als einen gehört hat, ändert sie sich um 40 Cent in 100 ms; danach liegen mindestens 80 % der Töne höchstens 25 Cent neben dem gehörten Ton (gesungen: höchstens 55 %), höchstens 6 weiter weg als gesungen',
    Object.entries(S).map(([s, r]) => `${s}: schneller als die Stimme ${r.schneller}${r.orte.length ? ' (' + r.orte.slice(0, 3).join('; ') + ')' : ''}; ${Object.entries(r.noten).map(([an, q]) => `${an}: Schritt im Ton ${q.schritt}, auf dem Ton ${q.vorher} → ${q.nachher} von ${q.noten}, weiter weg ${q.weiter}`).join(' · ')}`).join(' | '));
  // Gegenprobe: derselbe Arbeiter ohne die drei Regeln für echte Stimmen (ein gesungener Ton, ein Ziel; im Zweifel bleibt der
  // Abstand, wie gesungen; Wandern nur, wo die Stimme den Ton hält). So stimmte die App bis zum 23. Dezember 2026.
  const OHNE = arbeiter(path.join(ROOT, 'android/app/src/main/assets/www/index.html'), s => { for (const [a, b] of [['Math.abs(mb - ma) <= 55', 'Math.abs(mb - ma) <= -1'], ['Math.abs(M[g + 1] - M[g]) >= 75', 'true'], ['const halt = harm ? 1 : ', 'const halt = true ? 1 : ']]) { if (!s.includes(a)) return null; s = s.replace(a, b); } return s; });
  const G = schritte(OHNE, 0.75), gn = Object.values(G.noten);
  E.I34 = G;
  check(G.schneller >= 4 && gn.every(r => r.schritt >= 5),
    'I34 Gegenprobe: Ohne die drei Regeln für echte Stimmen (ein gesungener Ton, ein Ziel; im Zweifel bleibt der Abstand; Wandern nur, wo die Stimme hält) macht die Korrektur bei 75 % mindestens 4 Bewegungen, die niemand gesungen hat, und setzt in mindestens 5 Tönen einen Schritt; dieser Test hätte das gezeigt',
    `schneller als die Stimme ${G.schneller}; ${Object.entries(G.noten).map(([an, q]) => `${an}: Schritt im Ton ${q.schritt} von ${q.noten}`).join(' · ')}`);
}

/* I35: das Stimmen schadet echten Stimmen nicht */
{
  const hp = s => biquad(biquad(s, 'hoch', 9000, 0.541), 'hoch', 9000, 1.307), Nf = 2048, w = new Float64Array(Nf); for (let i = 0; i < Nf; i++) w[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / Nf);
  // Hüllkurve des Spektrums in 16 Bändern ab 150 Hz
  const baender = (s, i) => { const c0 = Math.round((i + 0.5) * 480), a0 = c0 - Nf / 2; if (a0 < 0 || a0 + Nf > s.length) return null; const re = new Float64Array(Nf), im = new Float64Array(Nf); for (let j = 0; j < Nf; j++) re[j] = s[a0 + j] * w[j]; JETZT.fft(re, im, false); const o = []; for (let k = 0; k < 16; k++) { const k0 = Math.round(150 * Math.pow(2, k / 2.6) / SR * Nf), k1 = Math.max(k0 + 1, Math.round(150 * Math.pow(2, (k + 1) / 2.6) / SR * Nf)); let e = 1e-12; for (let q = k0; q < k1; q++) e += re[q] * re[q] + im[q] * im[q]; o.push(10 * Math.log10(e / (k1 - k0))); } return o; };
  const R = {}; let ok = true;
  for (const n of Object.keys(GESANG)) for (const am of [0.75, 0.9, 1]) {
    const a = AN[n], x = a.x, sh = ziel(n, am), y = JETZT.psola(x, SR, a.p.f0, sh), N = a.p.f0.length, soll = new Float64Array(N); for (let i = 0; i < N; i++) soll[i] = a.p.f0[i] > 0 ? a.p.f0[i] * Math.pow(2, sh[i] / 1200) : 0;
    const A = tonhoehe(x, a.p.f0), B = tonhoehe(y, soll), ab = [], qa = [], qb = [];
    for (let i = 0; i < N; i++) if (soll[i] > 0 && B.f[i] > 0 && A.f[i] > 0 && A.q[i] > 0.6) { ab.push(Math.abs(cent(B.f[i]) - cent(A.f[i]) - sh[i])); qa.push(A.q[i]); qb.push(B.q[i]); }
    // Klicks: Energie über 9 kHz in 2,5-ms-Blöcken, Ausgang mindestens 12 dB über jedem Block des Eingangs im Umkreis von 7,5 ms
    // (eine tiefe Stimme hat je Periode einen Stoß in den Höhen; der Wandler rückt die Perioden, nicht jede Verschiebung ist ein Klick)
    const hx = hp(x), hy = hp(y), Bk = 120, nb = Math.floor(x.length / Bk), ex = new Float64Array(nb), ey = new Float64Array(nb); let ges = 0; for (let i = 0; i < x.length; i++) ges += x[i] * x[i]; const boden = 10 * Math.log10(ges / x.length + 1e-14);
    for (let k = 0; k < nb; k++) { let u = 1e-14, v = 1e-14; for (let i = k * Bk; i < (k + 1) * Bk; i++) { u += hx[i] * hx[i]; v += hy[i] * hy[i]; } ex[k] = u; ey[k] = v; }
    let klicks = 0; for (let k = 0; k < nb; k++) { let mx = 0; for (let q = Math.max(0, k - 3); q <= Math.min(nb - 1, k + 3); q++) mx = Math.max(mx, ex[q]); if (10 * Math.log10(ey[k] / mx) > 12 && 10 * Math.log10(ey[k] / Bk) > boden - 55) klicks++; }
    const pg = []; for (let i = 0; i < N; i++) { if (!(a.p.f0[i] > 0)) continue; let u = 0, v = 0; for (let j = Math.max(0, (i - 1) * 480); j < Math.min(x.length, (i + 2) * 480); j++) { u += x[j] * x[j]; v += y[j] * y[j]; } if (u > 1e-9) pg.push(10 * Math.log10((v + 1e-12) / u)); }
    const fd = []; for (let i = 0; i < N; i += 3) { if (!(a.p.f0[i] > 0)) continue; const P = baender(x, i), Q = baender(y, i); if (!P || !Q) continue; const e = P.map((v, k) => Q[k] - v), mu = e.reduce((s, v) => s + v, 0) / e.length; fd.push(Math.sqrt(e.reduce((s, v) => s + (v - mu) ** 2, 0) / e.length)); }
    const mit = L => L.reduce((s, v) => s + v, 0) / Math.max(1, L.length);
    const r = { treffer: median(ab), klicks, pegel: [median(pg), pctl(pg, 0.05), pctl(pg, 0.95)], perioden: mit(qb) - mit(qa), farbe: median(fd), dev: sh.dev };
    R[`${n} ${Math.round(am * 100)} %`] = r;
    ok = ok && r.treffer <= 5 && r.klicks === 0 && Math.abs(r.pegel[0]) <= 0.3 && r.pegel[1] >= -2.5 && r.pegel[2] <= 1.5 && r.perioden >= -0.01 && r.farbe <= 3 && r.dev && r.dev[1] <= (am >= 1 ? 0.1 : am >= 0.9 ? 0.2 : 0.35) * r.dev[0];
  }
  E.I35 = R; const W = Object.values(R);
  check(ok,
    'I35 das Stimmen schadet echten Stimmen nicht (75, 90 und 100 %): Der Tonhöhenwandler trifft im Mittel auf 5 Cent, was er soll; keine Klicks; Pegel im Mittel ±0,3 dB (5 % bis 95 %: −2,5 bis +1,5 dB); die Perioden bleiben gleichmäßig (höchstens 0,01 schlechter); Klangfarbe im Mittel höchstens 3 dB anders; die Abweichung vom Ton sinkt auf höchstens 35 % (75 %), 20 % (90 %), 10 % (100 %)',
    `Wandler ${z(Math.min(...W.map(r => r.treffer)), 1)} bis ${z(Math.max(...W.map(r => r.treffer)), 1)} Cent, Klicks ${Math.max(...W.map(r => r.klicks))}, Pegel im Mittel ${z(Math.min(...W.map(r => r.pegel[0])), 1)} bis ${z(Math.max(...W.map(r => r.pegel[0])), 1)} dB (äußerste ${z(Math.min(...W.map(r => r.pegel[1])), 1)} und ${z(Math.max(...W.map(r => r.pegel[2])), 1)}), Perioden ${z(Math.min(...W.map(r => r.perioden)), 3)}, Klangfarbe bis ${z(Math.max(...W.map(r => r.farbe)), 1)} dB; Abweichung bei 75 %: ${Object.keys(GESANG).map(n => { const r = R[n + ' 75 %']; return `${n} ${z(r.dev[0], 0)} → ${z(r.dev[1], 0)} Cent`; }).join(', ')}`);
}

E.sek = (Date.now() - t00) / 1000;
fs.writeFileSync(path.join(OUT, 'gesang-echt.json'), JSON.stringify({ rows, E }, null, 1));
console.log(`  (${Math.round(E.sek)} s; Werte in tools/smoke/out/gesang-echt.json)`);
if (fails.length) { console.error(`\nGesang, echte Stimmen: ${fails.length} Prüfung(en) nicht bestanden.`); process.exit(1); }
console.log('\nGesang, echte Stimmen: alle Prüfungen bestanden.');
