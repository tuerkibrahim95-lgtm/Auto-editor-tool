// Gesang stimmen (docs/ABNAHME.md, I1 bis I10): die Tonhöhenkorrektur der App an künstlichem Gesang mit bekannter Wahrheit.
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
  return new Function('self', 'postMessage', s.slice(a, b) + '\nlet onmessage = null;\nworker();\nreturn self.VOICE;')({}, () => {});
};
const JETZT = arbeiter(path.join(ROOT, 'android/app/src/main/assets/www/index.html'));
const VORHER = arbeiter(path.join(ROOT, 'web/schnittplatz.html'));
const SR = 48000;

/* ---------- Messgesang ---------- */
const VOKALE = {
  a: [[730, 1090, 2440, 3400, 4500], [80, 90, 120, 150, 200]], e: [[530, 1840, 2480, 3400, 4500], [70, 90, 120, 150, 200]],
  i: [[300, 2300, 3000, 3600, 4500], [60, 100, 140, 160, 200]], o: [[570, 840, 2410, 3400, 4500], [70, 80, 120, 150, 200]],
  u: [[350, 870, 2240, 3400, 4500], [60, 80, 120, 150, 200]]
};
const huelle = (f, v) => { const [F, B] = VOKALE[v]; let h = 0; for (let i = 0; i < 5; i++) h += -10 * Math.log10(((F[i] ** 2 - f * f) ** 2 + (B[i] * f) ** 2) / F[i] ** 4 + 1e-12); return h - 12 * Math.log2(1 + f / 250); };
const zufall = seed => { let s = seed >>> 0; const u = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; return { u, n: () => Math.sqrt(-2 * Math.log(u() + 1e-12)) * Math.cos(2 * Math.PI * u()) }; };
// Biquad (RBJ): Hoch- und Tiefpass
const biquad = (x, typ, fc, q = Math.SQRT1_2) => {
  const w = 2 * Math.PI * fc / SR, al = Math.sin(w) / (2 * q), cw = Math.cos(w), a0 = 1 + al;
  const b = typ === 'tief' ? [(1 - cw) / 2, 1 - cw, (1 - cw) / 2] : [(1 + cw) / 2, -(1 + cw), (1 + cw) / 2], a = [-2 * cw, 1 - al];
  const y = new Float64Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const v = (b[0] * x[i] + b[1] * x1 + b[2] * x2 - a[0] * y1 - a[1] * y2) / a0; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; }
  return y;
};
// Lied: Phrasen aus Noten [midi, dauer, vokal, verstimmung in Cent, merkmale]; merkmale: v Vibrato, V weites Vibrato (±48 bis 55 Cent),
// s Anschleifen, c gewollt außerhalb der Tonart
const LIEDER = {
  pop: { seed: 7, phrasen: [
    [[64, 0.45, 'a', 32, ''], [67, 0.4, 'a', -38, ''], [69, 0.9, 'o', 25, 'v'], [67, 0.35, 'e', -20, '']],
    [[72, 0.5, 'a', -42, 's'], [71, 0.4, 'i', -25, ''], [69, 0.45, 'a', -30, ''], [67, 1.1, 'o', 18, 'v']],
    [[65, 0.35, 'e', 40, ''], [64, 0.35, 'a', -35, ''], [62, 0.4, 'u', 28, ''], [60, 1.2, 'a', -25, 'v']],
    [[67, 0.6, 'a', 44, 's'], [69, 0.3, 'e', -40, ''], [71, 0.3, 'i', -20, ''], [72, 1.3, 'a', -15, 'v']]], laute: [[1.2, 's'], [3.35, 'atem'], [5.4, 's']] },
  tief: { seed: 11, phrasen: [
    [[57, 0.5, 'a', -30, ''], [60, 0.45, 'o', 35, ''], [62, 0.9, 'a', -32, 'V'], [60, 0.4, 'e', 40, '']],
    [[64, 0.6, 'a', 30, 's'], [62, 0.4, 'o', -38, ''], [60, 0.5, 'a', 26, ''], [57, 1.3, 'o', -18, 'v']],
    [[55, 0.4, 'e', 42, ''], [57, 0.4, 'a', -36, ''], [59, 0.5, 'i', -18, ''], [60, 1.2, 'a', -28, 'v']]], laute: [[1.0, 's'], [3.1, 'atem']] },
  tonart: { seed: 13, phrasen: [
    [[60, 0.45, 'a', 20, ''], [62, 0.4, 'e', -25, ''], [64, 0.45, 'a', 15, ''], [66, 0.7, 'o', 8, 'c'], [67, 0.9, 'a', -20, 'v']],
    [[69, 0.45, 'a', 25, ''], [70, 0.6, 'e', -6, 'c'], [69, 0.4, 'a', -18, ''], [67, 0.45, 'o', 22, ''], [65, 0.45, 'e', -15, ''], [64, 1.0, 'a', 12, 'v']],
    [[62, 0.4, 'a', -20, ''], [64, 0.4, 'o', 18, ''], [65, 0.4, 'a', -22, ''], [67, 0.4, 'e', 20, ''], [69, 0.5, 'a', -10, ''], [67, 0.4, 'o', 15, ''], [64, 0.45, 'a', -12, ''], [62, 0.45, 'e', 10, ''], [60, 1.2, 'a', 8, 'v']]] },
  schnell: { seed: 17, phrasen: [
    [[67, 0.16, 'a', 22, ''], [69, 0.16, 'a', -25, ''], [71, 0.16, 'a', -18, ''], [72, 0.16, 'a', 15, ''], [71, 0.16, 'a', -20, ''], [69, 0.16, 'a', 24, ''], [67, 0.7, 'a', -22, 'v']],
    [[64, 0.2, 'e', -24, ''], [65, 0.2, 'e', 18, ''], [67, 0.2, 'e', -25, ''], [69, 0.2, 'e', 25, ''], [67, 0.9, 'o', -20, 'v']],
    [[72, 0.13, 'i', 20, ''], [71, 0.13, 'i', -15, ''], [69, 0.13, 'i', 22, ''], [67, 0.13, 'i', -24, ''], [65, 0.13, 'i', 16, ''], [64, 0.13, 'i', -20, ''], [62, 0.13, 'i', 25, ''], [60, 0.9, 'a', -18, 'v']]] },
  zimmer: { seed: 19, raum: true, phrasen: [
    [[64, 0.45, 'a', 24, ''], [67, 0.4, 'a', -28, ''], [69, 0.9, 'o', 20, 'v'], [67, 0.35, 'e', -18, '']],
    [[72, 0.5, 'a', -30, 's'], [71, 0.4, 'i', -15, ''], [69, 0.45, 'a', -22, ''], [67, 1.1, 'o', 15, 'v']],
    [[57, 0.5, 'a', -25, ''], [60, 0.45, 'o', 28, ''], [62, 0.9, 'a', -20, 'v'], [60, 0.4, 'e', 26, '']]], laute: [[1.2, 's'], [3.35, 'atem']] }
};
// Halbtonschritte sind nie gegeneinander verstimmt: C 42 Cent zu tief und danach H 35 Cent zu hoch wären fast derselbe Ton,
// das kann keine Korrektur auflösen.
// verschieben: Cent je 10 ms (für das Ideal: dieselbe Stimme, wie gesungen mit dieser Verschiebung)
function singe(lied, verschieben) {
  const R = zufall(lied.seed), cent = [], amp = [], vok = [], noten = []; let pos = Math.round(0.25 * SR);
  for (let i = 0; i < pos; i++) { cent.push(NaN); amp.push(0); vok.push('a'); }
  for (const ph of lied.phrasen) {
    const a0 = pos; let vorher = null;
    ph.forEach(([midi, dauer, v, ver, mm], ni) => {
      const n = Math.round(dauer * SR), basis = (midi - 69) * 100 + ver, df = 0.7 + R.u() * 0.6, dp = R.u() * 6.28, tief = mm.includes('V') ? 48 + R.u() * 7 : 28 + R.u() * 14, rate = 5.2 + R.u() * 0.8, c = new Float64Array(n);
      for (let k = 0; k < n; k++) { const t = k / SR; c[k] = basis + 8 * Math.sin(2 * Math.PI * df * t + dp) + (mm.toLowerCase().includes('v') ? tief * Math.sin(2 * Math.PI * rate * t) * Math.min(1, Math.max(0, (t - 0.25) / 0.3)) : 0); }
      if (vorher !== null && ni > 0) { const g = Math.min(Math.round(0.085 * SR), Math.floor(n / 3)); for (let k = 0; k < g; k++) { const w = 0.5 - 0.5 * Math.cos(Math.PI * k / (g - 1)); c[k] = vorher * (1 - w) + c[k] * w; } }
      if (mm.includes('s')) { const g = Math.round(0.11 * SR); for (let k = 0; k < g; k++) { const w = 0.5 - 0.5 * Math.cos(Math.PI * k / (g - 1)); c[k] -= 120 * (1 - w); } }
      vorher = c[n - 1];
      for (let k = 0; k < n; k++) { cent.push(c[k]); amp.push(1); vok.push(v); }
      noten.push({ t0: pos / SR, t1: (pos + n) / SR, midi, ver, vib: mm.toLowerCase().includes('v'), schleif: mm.includes('s'), aussen: mm.includes('c') });
      pos += n;
    });
    const na = pos - a0, att = Math.round(0.035 * SR), rel = Math.round(0.06 * SR);
    for (let k = 0; k < na; k++) amp[a0 + k] *= Math.min(1, Math.pow(k / att, 1.5), Math.pow((na - 1 - k) / rel, 1.2)) * (1 + 0.06 * Math.sin(2 * Math.PI * 0.9 * k / SR));
    const gap = Math.round(0.28 * SR); for (let k = 0; k < gap; k++) { cent.push(NaN); amp.push(0); vok.push('a'); } pos += gap;
  }
  const N = cent.length, f0 = new Float64Array(N);
  for (let i = 0; i < N; i++) f0[i] = isNaN(cent[i]) ? 0 : 440 * Math.pow(2, (cent[i] + (verschieben ? verschieben[Math.max(0, Math.min(verschieben.length - 1, Math.round(i / 480 - 0.5)))] : 0)) / 1200);
  // Obertöne: Hülle je 1 ms, Phase durchlaufend, kleines Flattern
  const jit = new Float64Array(N); { let s = 0; const r = lied.raum ? 0.02 : 0.004, q = []; for (let i = 0; i < N; i++) { const v = R.n(); q.push(v); s += v; if (q.length > 240) s -= q.shift(); jit[i] = 1 + r * s / 240; } }
  const y = new Float64Array(N); let ph = 0, vJetzt = vok[0], vAlt = vok[0], vAb = -SR; const kmax = 140;
  for (let b0 = 0; b0 < N; b0 += 48) {
    const b1 = Math.min(N, b0 + 48), fm = f0[b0] || 200, K = Math.min(kmax, Math.floor(8000 / fm)), A = new Float64Array(K + 1);
    if (vok[b0] !== vJetzt) { vAlt = vJetzt; vJetzt = vok[b0]; vAb = b0; } const wv = Math.min(1, (b0 - vAb) / (0.03 * SR));      // Vokale gleiten in 30 ms
    for (let k = 1; k <= K; k++) A[k] = wv * Math.pow(10, huelle(k * fm, vJetzt) / 20) + (1 - wv) * Math.pow(10, huelle(k * fm, vAlt) / 20);
    for (let i = b0; i < b1; i++) { if (f0[i] > 0) { let s = 0; for (let k = 1; k <= K; k++) s += A[k] * Math.sin(k * ph); y[i] = s * jit[i]; } ph += 2 * Math.PI * (f0[i] || 0) / SR; if (ph > 2 * Math.PI * 1e4) ph -= 2 * Math.PI * 1e4; }
  }
  // Hauch (Bandpass 500 bis 5000 Hz), 30 dB unter der Stimme; Konsonanten
  const rausch = new Float64Array(N); for (let i = 0; i < N; i++) rausch[i] = R.n();
  const hauch = biquad(biquad(rausch, 'hoch', 500), 'tief', 5000);
  for (let i = 0; i < N; i++) y[i] = (y[i] + (f0[i] > 0 ? hauch[i] * 0.03 : 0)) * amp[i];
  for (const [t0, art] of lied.laute || []) {
    const i0 = Math.round(t0 * SR), n = Math.round((art === 's' ? 0.09 : 0.22) * SR); if (i0 + n > N) continue;
    let r = new Float64Array(n); for (let k = 0; k < n; k++) r[k] = R.n();
    r = art === 's' ? biquad(biquad(r, 'hoch', 4500), 'hoch', 4500) : biquad(biquad(r, 'hoch', 500), 'tief', 5000);
    for (let k = 0; k < n; k++) y[i0 + k] += r[k] * (art === 's' ? 0.25 : 0.05) * (0.5 - 0.5 * Math.cos(2 * Math.PI * k / (n - 1)));
  }
  if (lied.raum) {      // Zimmer: Nachhall (0,45 s), dazu Rauschen 38 dB unter der Stimme
    const L = 1 << Math.ceil(Math.log2(N + SR / 2)), re = new Float64Array(L), im = new Float64Array(L), hr = new Float64Array(L), hi = new Float64Array(L);
    let e = 0; for (let k = Math.round(0.004 * SR); k < SR / 2; k++) { hr[k] = R.n() * Math.exp(-6.9 * k / SR / 0.45); e += hr[k] * hr[k]; }
    const g = Math.pow(10, -9 / 20) / Math.sqrt(e); for (let k = 1; k < SR / 2; k++) hr[k] *= g; hr[0] = 1;
    re.set(y); JETZT.fft(re, im, false); JETZT.fft(hr, hi, false);
    for (let k = 0; k < L; k++) { const a = re[k] * hr[k] - im[k] * hi[k], b = re[k] * hi[k] + im[k] * hr[k]; re[k] = a; im[k] = b; }
    JETZT.fft(re, im, true); let p = 0; for (let i = 0; i < N; i++) { y[i] = re[i]; p += y[i] * y[i]; } const nz = Math.sqrt(p / N) * Math.pow(10, -38 / 20);
    for (let i = 0; i < N; i++) y[i] += R.n() * nz;
  }
  let top = 0; for (let i = 0; i < N; i++) { y[i] += R.n() * 8e-4; top = Math.max(top, Math.abs(y[i])); }      // Grundrauschen (−62 dB)
  const x = new Float32Array(N); for (let i = 0; i < N; i++) x[i] = y[i] / top * 0.708;
  const nf = Math.floor(N / 480), wahr = new Float64Array(nf), ziel = new Float64Array(nf);
  for (let i = 0; i < nf; i++) wahr[i] = f0[Math.round((i + 0.5) * 480)] || 0;
  for (const nt of noten) for (let i = Math.round(nt.t0 * 100); i < Math.round(nt.t1 * 100) && i < nf; i++) ziel[i] = nt.midi;
  return { x, wahr, ziel, noten };
}
// 48 kHz → 16 kHz für die Tonhöhe (wie SP.resample): Tiefpass 7,2 kHz (gefenstertes Sinc), jeder dritte Wert
function auf16k(x) {
  const T = 97, h = new Float64Array(T), fc = 7200 / SR; let s = 0;
  for (let k = 0; k < T; k++) { const m = k - (T - 1) / 2, w = 0.42 - 0.5 * Math.cos(2 * Math.PI * k / (T - 1)) + 0.08 * Math.cos(4 * Math.PI * k / (T - 1)); h[k] = (m === 0 ? 2 * fc : Math.sin(2 * Math.PI * fc * m) / (Math.PI * m)) * w; s += h[k]; }
  const n = Math.floor(x.length / 3), y = new Float32Array(n);
  for (let i = 0; i < n; i++) { let v = 0; const c = i * 3; for (let k = 0; k < T; k++) { const j = c + k - (T - 1) / 2; if (j >= 0 && j < x.length) v += x[j] * h[k]; } y[i] = v / s; }
  return y;
}

/* ---------- wie SP.prepareVoice: Stimme untersuchen, Tonart und Stimmung, Ziel je 10 ms, Tonhöhenwandler ---------- */
const STILE = { natur: [0.4, false], pop: [0.75, false], effekt: [1, true] };
function stimmen(V, x, x16, stil, o2 = {}) {
  const t0 = Date.now(), p = V.pitch(x16), b = V.bands(x16), d = V.describe(p, b), key = V.keyOf(Float64Array.from(d.hist));
  // SP.multiPlan für eine Stimme: Stimmung nur, wenn sie sicher ist
  const tuning = d.tuneConf > 0.5 ? +d.tuning.toFixed(1) : 0, scale = o2.scale || key.scale, [amount, hard] = STILE[stil];
  const sh = V.targets(p.f0, d.act, d.st, { amount, hard, speed: 0.055, scale, tuning, steps: 0, semi: 0, cents: 0 });
  const y = V.psola(x, SR, p.f0, sh);
  return { y, sh, ms: Date.now() - t0, key, tuning, scale, art: d.sing >= 0.42 && d.held >= 0.08 ? 'gesang' : 'sprache', sing: d.sing, held: d.held };
}

/* ---------- messen ---------- */
// Tonhöhe je 10 ms nahe der Wahrheit (±450 Cent), Fenster 30 ms, normierte Autokorrelation mit Parabel
function tonhoehe(y, wahr) {
  const n = wahr.length, f = new Float64Array(n), q = new Float64Array(n), W = 1440;
  for (let i = 0; i < n; i++) {
    const h = wahr[i]; if (!(h > 0)) continue; const c = Math.round((i + 0.5) * 480), a = c - W / 2;
    const L0 = Math.floor(SR / (h * Math.pow(2, 450 / 1200))) - 1, L1 = Math.ceil(SR / (h * Math.pow(2, -450 / 1200))) + 1; if (a < 0 || a + W + L1 + 1 >= y.length) continue;
    let e0 = 0; for (let j = 0; j < W; j++) e0 += y[a + j] * y[a + j];
    const r = new Float64Array(L1 - L0 + 1); let best = 1;
    for (let L = L0; L <= L1; L++) { let s = 0, e1 = 0; for (let j = 0; j < W; j++) { const v = y[a + j + L]; s += y[a + j] * v; e1 += v * v; } r[L - L0] = s / Math.sqrt(e0 * e1 + 1e-20); }
    for (let k = 2; k < r.length - 1; k++) if (r[k] > r[best]) best = k; if (best >= r.length - 1) best = r.length - 2;
    const A = r[best - 1], B = r[best], C = r[best + 1], den = A - 2 * B + C, p = Math.abs(den) > 1e-12 ? 0.5 * (A - C) / den : 0;
    f[i] = SR / (L0 + best + p); q[i] = B;
  }
  return { f, q };
}
const median = a => { const s = Float64Array.from(a).sort(); return s.length ? s[s.length >> 1] : NaN; };
const pctl = (a, p) => { const s = Float64Array.from(a).sort(); return s.length ? s[Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1))))] : NaN; };
function messen(L, x, y) {
  const { wahr, ziel, noten } = L, n = wahr.length, a = tonhoehe(x, wahr), b = tonhoehe(y, wahr);
  const ce = v => (v > 0 ? 1200 * Math.log2(v / 440) : NaN), cin = Array.from(a.f, ce), cout = Array.from(b.f, ce);
  const res = { noten: [] };
  for (const nt of noten) {
    const i0 = Math.round(nt.t0 * 100), i1 = Math.round(nt.t1 * 100); let s0 = i0 + (nt.schleif ? 15 : 10), s1 = i1 - 6; if (s1 - s0 < 4) { s0 = i0 + 3; s1 = i1 - 2; }
    const ei = [], eo = [], di = [], dout = []; let spr = 0;
    for (let i = s0; i < s1; i++) { const t = (ziel[i] - 69) * 100; if (isNaN(cin[i]) || isNaN(cout[i])) continue; ei.push(cin[i] - t); eo.push(cout[i] - t); if (i > s0 && !isNaN(cout[i - 1]) && Math.abs(cout[i] - cout[i - 1]) > 35) spr++; }
    const wackel = e => { if (e.length < 20) return NaN; const m = e.map((_, k) => { let s = 0, c = 0; for (let t = -7; t <= 7; t++) if (e[k + t] !== undefined) { s += e[k + t]; c++; } return s / c; }), d = e.map((v, k) => v - m[k]).slice(7, -7), mu = d.reduce((s, v) => s + v, 0) / d.length; return Math.sqrt(d.reduce((s, v) => s + (v - mu) ** 2, 0) / d.length); };
    let schleif = null; if (nt.schleif) { const mi = (c, u, v) => { let s = 0, k = 0; for (let i = u; i < v; i++) if (!isNaN(c[i])) { s += c[i]; k++; } return s / k; }; schleif = [mi(cin, i0 + 1, i0 + 6) - mi(cin, i0 + 14, i0 + 20), mi(cout, i0 + 1, i0 + 6) - mi(cout, i0 + 14, i0 + 20)]; }
    if (ei.length >= 3) res.noten.push({ midi: nt.midi, aussen: nt.aussen, vib: nt.vib, vorher: median(ei), nachher: median(eo), wi: wackel(ei), wo: wackel(eo), spr, schleif, dauer: nt.t1 - nt.t0 });
  }
  // Klicks: Energie über 9 kHz (Hochpass 4. Ordnung; dort hat der Gesang keine Obertöne) in 2,5-ms-Blöcken, Ausgang gegen Eingang
  const hx = biquad(biquad(x, 'hoch', 9000, 0.541), 'hoch', 9000, 1.307), hy = biquad(biquad(y, 'hoch', 9000, 0.541), 'hoch', 9000, 1.307);
  const B = 120, nb = Math.floor(x.length / B); let klick = 0, ges = 0; for (let i = 0; i < x.length; i++) ges += x[i] * x[i]; const boden = 10 * Math.log10(ges / x.length + 1e-14);
  for (let k = 0; k < nb; k++) { let ex = 1e-14, ey = 1e-14; for (let i = k * B; i < (k + 1) * B; i++) { ex += hx[i] * hx[i]; ey += hy[i] * hy[i]; } if (10 * Math.log10(ey / ex) > 12 && 10 * Math.log10(ey / B) > boden - 55) klick++; }
  // Pegel je 10 ms im Stimmhaften; Gleichmaß der Perioden (Korrelation bei der Periode)
  const pg = [], qa = [], qb = [];
  for (let i = 0; i < n; i++) { if (!(wahr[i] > 0)) continue; let ex = 0, ey = 0; for (let j = i * 480; j < (i + 1) * 480; j++) { ex += x[j] * x[j]; ey += y[j] * y[j]; } if (ex > 1e-9) pg.push(10 * Math.log10((ey + 1e-12) / ex)); if (a.q[i] > 0 && b.q[i] > 0) { qa.push(a.q[i]); qb.push(b.q[i]); } }
  res.klicks = klick; res.pegel = [median(pg), pctl(pg, 0.05), pctl(pg, 0.95)];
  res.perioden = qa.reduce((s, v) => s + v, 0) / qa.length - qb.reduce((s, v) => s + v, 0) / qb.length;
  return res;
}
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

/* ---------- Läufe ---------- */
const E = {}, lieder = {};
for (const [name, L] of Object.entries(LIEDER)) {
  const S = singe(L), x16 = auf16k(S.x); lieder[name] = { ...S, x16 };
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
const GEH = ['pop', 'tief', 'tonart', 'zimmer'], GR = { natur: [9, 14], pop: [2.5, 6], effekt: [2, 5] };
for (const s of Object.keys(STILE)) check(GEH.every(n => mittel(E[n][s].jetzt) <= GR[s][0] && maxi(E[n][s].jetzt) <= GR[s][1]),
  `I1 ${s === 'natur' ? 'Natürlich' : s === 'pop' ? 'Pop' : 'Effekt'}: gehaltene Töne im Mittel höchstens ${String(GR[s][0]).replace('.', ',')} Cent neben dem Ziel, keiner mehr als ${GR[s][1]}`, GEH.map(n => zeile(n, s)).join(' · '));
// I2 schnelle Läufe
check(Object.keys(STILE).every(s => mittel(E.schnell[s].jetzt) <= 9 && maxi(E.schnell[s].jetzt) <= 15 && mittel(E.schnell[s].jetzt) < mittel(E.schnell[s].vorher)),
  'I2 schnelle Läufe (Töne von 130 bis 200 ms): im Mittel höchstens 9 Cent daneben, keiner mehr als 15, besser als vorher', Object.keys(STILE).map(s => `${s}: ${zeile('schnell', s)}`).join(' · '));
// I3 Vibrato bleibt (Natürlich, Pop)
const vib = (s, w = 'jetzt') => Object.keys(LIEDER).flatMap(n => E[n][s][w].noten.filter(t => t.vib && isFinite(t.wi)).map(t => t.wo / t.wi));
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
const k8j = fest(JETZT), k8v = fest(VORHER), ideal = singe(LIEDER.pop, Array.from(k8j.sh)).x;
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

fs.writeFileSync(path.join(OUT, 'gesang.json'), JSON.stringify({ E, g6, g8, g10 }, null, 1));
console.log(`  (${((Date.now() - t00) / 1000).toFixed(0)} s; Werte in tools/smoke/out/gesang.json)`);
console.log(fails.length ? `\nGesang: ${fails.length} Prüfung(en) nicht bestanden.` : '\nGesang: alle Prüfungen bestanden.');
process.exit(fails.length ? 1 : 0);
