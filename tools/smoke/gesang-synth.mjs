// Messgesang für tools/smoke/gesang.mjs und tools/smoke/eingaben.mjs: künstlicher Gesang mit bekannter Wahrheit.
// Additive Synthese (Obertöne bis 8 kHz, Formanten je Vokal, Hauch, kleines Flattern), jede Note absichtlich verstimmt
// (bekannt), dazu Vibrato, Anschleifen von unten, Legato, Konsonanten und Atmer. Für das Lied „zimmer“ (Hall) braucht singe()
// eine FFT (die des Rechen-Arbeiters der App): fft(re, im, rueckwaerts).
export const SR = 48000;

/* ---------- Messgesang ---------- */
export const VOKALE = {
  a: [[730, 1090, 2440, 3400, 4500], [80, 90, 120, 150, 200]], e: [[530, 1840, 2480, 3400, 4500], [70, 90, 120, 150, 200]],
  i: [[300, 2300, 3000, 3600, 4500], [60, 100, 140, 160, 200]], o: [[570, 840, 2410, 3400, 4500], [70, 80, 120, 150, 200]],
  u: [[350, 870, 2240, 3400, 4500], [60, 80, 120, 150, 200]]
};
const huelle = (f, v) => { const [F, B] = VOKALE[v]; let h = 0; for (let i = 0; i < 5; i++) h += -10 * Math.log10(((F[i] ** 2 - f * f) ** 2 + (B[i] * f) ** 2) / F[i] ** 4 + 1e-12); return h - 12 * Math.log2(1 + f / 250); };
const zufall = seed => { let s = seed >>> 0; const u = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; return { u, n: () => Math.sqrt(-2 * Math.log(u() + 1e-12)) * Math.cos(2 * Math.PI * u()) }; };
// Biquad (RBJ): Hoch- und Tiefpass
export const biquad = (x, typ, fc, q = Math.SQRT1_2) => {
  const w = 2 * Math.PI * fc / SR, al = Math.sin(w) / (2 * q), cw = Math.cos(w), a0 = 1 + al;
  const b = typ === 'tief' ? [(1 - cw) / 2, 1 - cw, (1 - cw) / 2] : [(1 + cw) / 2, -(1 + cw), (1 + cw) / 2], a = [-2 * cw, 1 - al];
  const y = new Float64Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const v = (b[0] * x[i] + b[1] * x1 + b[2] * x2 - a[0] * y1 - a[1] * y2) / a0; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; }
  return y;
};
// Lied: Phrasen aus Noten [midi, dauer, vokal, verstimmung in Cent, merkmale]; merkmale: v Vibrato, V weites Vibrato (±48 bis 55 Cent),
// s Anschleifen, c gewollt außerhalb der Tonart, k Konsonant vorn (50 ms ohne Stimme, ein Zischen), h hauchiger Einsatz (100 ms),
// r raues Ende (die letzten 150 ms fallen ab und knarren), p gesprochen statt gesungen (Silben mit fallender Satzmelodie).
// Für das ganze Lied: musik (Musik im Mikrofon, so viele dB unter der Stimme), mal (die Phrasen so oft hintereinander)
export const LIEDER = {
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
  // Text: Silben mit Konsonanten vorn, hauchige Einsätze, raue Enden (wie gesungene Wörter)
  text: { seed: 23, phrasen: [
    [[64, 0.45, 'a', 28, 'h'], [67, 0.4, 'e', -32, 'k'], [69, 0.8, 'o', 22, 'kv'], [67, 0.6, 'a', -24, 'kr']],
    [[72, 0.5, 'a', -30, 'hs'], [71, 0.35, 'i', -20, 'k'], [69, 0.4, 'e', 26, 'k'], [67, 1.0, 'o', 18, 'kvr']],
    [[65, 0.4, 'e', 30, 'k'], [64, 0.35, 'a', -28, 'k'], [62, 0.45, 'u', 24, 'k'], [60, 1.1, 'a', -20, 'kvr']]] },
  // Gesprochen im Lied: ein Satz vorweg und einer zwischen zwei gesungenen Zeilen
  sprechen: { seed: 29, phrasen: [
    [[52, 2.4, 'a', 0, 'p']],
    [[64, 0.45, 'a', 26, ''], [67, 0.4, 'e', -30, ''], [69, 0.9, 'o', 22, 'v'], [67, 0.4, 'a', -20, '']],
    [[50, 2.0, 'e', 0, 'p']],
    [[65, 0.4, 'e', 28, ''], [64, 0.35, 'a', -26, ''], [62, 0.4, 'u', 24, ''], [60, 1.1, 'a', -22, 'v']]] },
  // Musik im Mikrofon: das Pop-Lied, darunter ein gehaltener Klang 15 dB leiser
  mikro: { seed: 7, musik: 15, phrasen: [
    [[64, 0.45, 'a', 32, ''], [67, 0.4, 'a', -38, ''], [69, 0.9, 'o', 25, 'v'], [67, 0.35, 'e', -20, '']],
    [[72, 0.5, 'a', -42, 's'], [71, 0.4, 'i', -25, ''], [69, 0.45, 'a', -30, ''], [67, 1.1, 'o', 18, 'v']],
    [[65, 0.35, 'e', 40, ''], [64, 0.35, 'a', -35, ''], [62, 0.4, 'u', 28, ''], [60, 1.2, 'a', -25, 'v']]] },
  // hoch (Sopran, E5 bis C6): kurze Perioden, dort war die Tonhöhe der App bis 3 Cent zu hoch
  hoch: { seed: 41, phrasen: [
    [[76, 0.5, 'a', 30, ''], [79, 0.45, 'e', -35, ''], [81, 0.9, 'o', 25, 'v'], [79, 0.4, 'a', -22, '']],
    [[84, 0.6, 'a', -30, 's'], [83, 0.4, 'o', -25, ''], [81, 0.45, 'a', 28, ''], [79, 1.1, 'o', 20, 'v']]] },
  // Bass (Männerstimme, G2 bis D3): tiefe Töne, deren gerade Obertöne stark sind; die App darf sie nicht eine Oktave höher hören
  bass: { seed: 31, phrasen: [
    [[45, 0.6, 'a', 25, ''], [48, 0.5, 'o', -30, ''], [50, 0.9, 'u', 20, 'v'], [48, 0.5, 'e', -25, '']],
    [[43, 0.7, 'o', -28, 's'], [45, 0.5, 'a', 22, ''], [47, 0.5, 'i', -20, ''], [45, 1.1, 'u', 24, 'v']]] },
  zimmer: { seed: 19, raum: true, phrasen: [
    [[64, 0.45, 'a', 24, ''], [67, 0.4, 'a', -28, ''], [69, 0.9, 'o', 20, 'v'], [67, 0.35, 'e', -18, '']],
    [[72, 0.5, 'a', -30, 's'], [71, 0.4, 'i', -15, ''], [69, 0.45, 'a', -22, ''], [67, 1.1, 'o', 15, 'v']],
    [[57, 0.5, 'a', -25, ''], [60, 0.45, 'o', 28, ''], [62, 0.9, 'a', -20, 'v'], [60, 0.4, 'e', 26, '']]], laute: [[1.2, 's'], [3.35, 'atem']] }
};
// Halbtonschritte sind nie gegeneinander verstimmt: C 42 Cent zu tief und danach H 35 Cent zu hoch wären fast derselbe Ton,
// das kann keine Korrektur auflösen.
// verschieben: Cent je 10 ms (für das Ideal: dieselbe Stimme, wie gesungen mit dieser Verschiebung)
export function singe(lied, verschieben, fft) {
  const R = zufall(lied.seed), cent = [], amp = [], vok = [], noten = [], hauchMehr = [], knarr = []; let pos = Math.round(0.25 * SR);
  for (let i = 0; i < pos; i++) { cent.push(NaN); amp.push(0); vok.push('a'); hauchMehr.push(0); knarr.push(0); }
  const phrasen = Array.from({ length: lied.mal || 1 }, () => lied.phrasen).flat();
  for (const ph of phrasen) {
    const a0 = pos; let vorher = null;
    ph.forEach(([midi, dauer, v, ver, mm], ni) => {
      const n = Math.round(dauer * SR), basis = (midi - 69) * 100 + ver, df = 0.7 + R.u() * 0.6, dp = R.u() * 6.28, tief = mm.includes('V') ? 48 + R.u() * 7 : 28 + R.u() * 14, rate = 5.2 + R.u() * 0.8, c = new Float64Array(n);
      for (let k = 0; k < n; k++) { const t = k / SR; c[k] = basis + 8 * Math.sin(2 * Math.PI * df * t + dp) + (mm.toLowerCase().includes('v') ? tief * Math.sin(2 * Math.PI * rate * t) * Math.min(1, Math.max(0, (t - 0.25) / 0.3)) : 0); }
      if (vorher !== null && ni > 0) { const g = Math.min(Math.round(0.085 * SR), Math.floor(n / 3)); for (let k = 0; k < g; k++) { const w = 0.5 - 0.5 * Math.cos(Math.PI * k / (g - 1)); c[k] = vorher * (1 - w) + c[k] * w; } }
      if (mm.includes('s')) { const g = Math.round(0.11 * SR); for (let k = 0; k < g; k++) { const w = 0.5 - 0.5 * Math.cos(Math.PI * k / (g - 1)); c[k] -= 120 * (1 - w); } }
      const a = new Float64Array(n).fill(1), hh = new Float64Array(n);
      if (mm.includes('p')) {      // gesprochen: Silben von 180 bis 260 ms, dazwischen 50 bis 80 ms ohne Stimme, jede fällt von oben nach unten
        for (let k = 0; k < n; ) { const sl = Math.round((0.18 + R.u() * 0.08) * SR), gp = Math.round((0.05 + R.u() * 0.03) * SR), hoch = 60 + R.u() * 80, tief = 60 + R.u() * 60;
          for (let q = 0; q < sl && k + q < n; q++) { const w = q / sl; c[k + q] = basis + hoch * (1 - w) - tief * w + 6 * Math.sin(2 * Math.PI * 3 * q / SR); }
          for (let q = sl; q < sl + gp && k + q < n; q++) { c[k + q] = NaN; hh[k + q] = 0.5; }
          k += sl + gp; }
      }
      if (mm.includes('k')) { const g = Math.round(0.05 * SR); for (let k = 0; k < g && k < n; k++) { c[k] = NaN; hh[k] = 1.5 * Math.sin(Math.PI * k / g); } }
      if (mm.includes('h')) { const g = Math.round(0.1 * SR); for (let k = 0; k < g && k < n; k++) { const w = k / g; a[k] = 0.2 + 0.8 * w; hh[k] = Math.max(hh[k], 4 * (1 - w)); } }
      if (mm.includes('r')) { const g = Math.round(0.15 * SR); for (let k = 0; k < g && k < n; k++) { const w = k / g, i = n - g + k; c[i] -= 300 * w * w; a[i] = 1 - 0.7 * w; } }
      vorher = c[n - 1];
      for (let k = 0; k < n; k++) { cent.push(c[k]); amp.push(a[k]); vok.push(v); hauchMehr.push(hh[k]); knarr.push(mm.includes('r') ? Math.max(0, (k - n + Math.round(0.15 * SR)) / Math.round(0.15 * SR)) : 0); }
      noten.push({ t0: pos / SR, t1: (pos + n) / SR, midi, ver, vib: mm.toLowerCase().includes('v'), schleif: mm.includes('s'), aussen: mm.includes('c'), sprechen: mm.includes('p'), rau: mm.includes('r'), konsonant: mm.includes('k'), hauch: mm.includes('h') });
      pos += n;
    });
    { const R12 = Math.round(0.012 * SR), weich = k => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, k / R12));      // Stimme setzt in einer Phrase weich ab und ein (12 ms)
      for (let q = a0; q < pos; ) { if (!isNaN(cent[q])) { q++; continue; } let e = q; while (e < pos && isNaN(cent[e])) e++;
        if (q > a0) for (let k = 0; k < R12 && q - 1 - k >= a0; k++) amp[q - 1 - k] *= weich(k);
        if (e < pos) for (let k = 0; k < R12 && e + k < pos; k++) amp[e + k] *= weich(k);
        q = e; } }
    const na = pos - a0, att = Math.round(0.035 * SR), rel = Math.round(0.06 * SR);
    for (let k = 0; k < na; k++) amp[a0 + k] *= Math.min(1, Math.pow(k / att, 1.5), Math.pow((na - 1 - k) / rel, 1.2)) * (1 + 0.06 * Math.sin(2 * Math.PI * 0.9 * k / SR));
    const gap = Math.round(0.28 * SR); for (let k = 0; k < gap; k++) { cent.push(NaN); amp.push(0); vok.push('a'); hauchMehr.push(0); knarr.push(0); } pos += gap;
  }
  const N = cent.length, f0 = new Float64Array(N);
  for (let i = 0; i < N; i++) f0[i] = isNaN(cent[i]) ? 0 : 440 * Math.pow(2, (cent[i] + (verschieben ? verschieben[Math.max(0, Math.min(verschieben.length - 1, Math.round(i / 480 - 0.5)))] : 0)) / 1200);
  // raues Ende: Schimmern des Betrags (bis 120 Hz, ±30 %) und Flattern der Tonhöhe (bis 60 Hz, ±3 %), eigener Zufall, wächst mit dem Abfall
  let kAM = null; if (knarr.some(v => v > 0)) { const Z = zufall(lied.seed + 1000), eins = a => { let s = 0; for (const v of a) s += v * v; s = Math.sqrt(s / a.length) || 1; return a.map(v => v / s); };
    kAM = eins(biquad(Float64Array.from({ length: N }, () => Z.n()), 'tief', 120)); const kFM = eins(biquad(Float64Array.from({ length: N }, () => Z.n()), 'tief', 60));
    for (let i = 0; i < N; i++) if (knarr[i] && f0[i]) f0[i] *= 1 + 0.03 * knarr[i] * kFM[i]; }
  // Obertöne: Hülle je 1 ms, Phase durchlaufend, kleines Flattern
  const jit = new Float64Array(N); { let s = 0; const r = lied.raum ? 0.02 : 0.004, q = []; for (let i = 0; i < N; i++) { const v = R.n(); q.push(v); s += v; if (q.length > 240) s -= q.shift(); jit[i] = 1 + r * s / 240 + (kAM ? 0.3 * knarr[i] * kAM[i] : 0); } }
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
  for (let i = 0; i < N; i++) y[i] = (y[i] + hauch[i] * (f0[i] > 0 ? 0.03 : 0) * (1 + hauchMehr[i])) * amp[i] + hauch[i] * (f0[i] > 0 ? 0 : 0.06 * hauchMehr[i]);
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
    if (!fft) throw new Error('singe: Für den Hall fehlt die FFT.');
    re.set(y); fft(re, im, false); fft(hr, hi, false);
    for (let k = 0; k < L; k++) { const a = re[k] * hr[k] - im[k] * hi[k], b = re[k] * hi[k] + im[k] * hr[k]; re[k] = a; im[k] = b; }
    fft(re, im, true); let p = 0; for (let i = 0; i < N; i++) { y[i] = re[i]; p += y[i] * y[i]; } const nz = Math.sqrt(p / N) * Math.pow(10, -38 / 20);
    for (let i = 0; i < N; i++) y[i] += R.n() * nz;
  }
  let stimmeAllein = null;
  if (lied.musik) {      // Musik im Mikrofon: ein gehaltener Klang in C-Dur (C3, E3, G3, C4) über das ganze Lied, so viele dB unter der Stimme
    let ps = 0, n = 0; for (let i = 0; i < N; i++) if (f0[i] > 0) { ps += y[i] * y[i]; n++; } const ziel = Math.sqrt(ps / Math.max(1, n)) * Math.pow(10, -lied.musik / 20);
    const tone = [48, 52, 55, 60].map(m => 440 * Math.pow(2, (m - 69) / 12)), m = new Float64Array(N); let pm = 0;
    for (let i = 0; i < N; i++) { let s = 0; for (const f of tone) for (let k = 1; k <= 6; k++) s += Math.sin(2 * Math.PI * f * k * i / SR + k) / (k * k); m[i] = s * (1 + 0.15 * Math.sin(2 * Math.PI * 0.5 * i / SR)); pm += m[i] * m[i]; }
    const g = ziel / Math.sqrt(pm / N); stimmeAllein = Float64Array.from(y); for (let i = 0; i < N; i++) y[i] += m[i] * g;
  }
  let top = 0; for (let i = 0; i < N; i++) { y[i] += R.n() * 8e-4; top = Math.max(top, Math.abs(y[i])); }      // Grundrauschen (−62 dB)
  const x = new Float32Array(N); for (let i = 0; i < N; i++) x[i] = y[i] / top * 0.708;
  // bei Musik im Mikrofon: die Stimme allein, gleich laut wie im Gemisch (zum Messen, was aus der Stimme wird)
  const stimme = stimmeAllein ? Float32Array.from(stimmeAllein, v => v / top * 0.708) : null;
  const nf = Math.floor(N / 480), wahr = new Float64Array(nf), ziel = new Float64Array(nf);
  for (let i = 0; i < nf; i++) wahr[i] = f0[Math.round((i + 0.5) * 480)] || 0;
  for (const nt of noten) if (!nt.sprechen) for (let i = Math.round(nt.t0 * 100); i < Math.round(nt.t1 * 100) && i < nf; i++) ziel[i] = nt.midi;
  return { x, wahr, ziel, noten, stimme };
}
// 48 kHz → 16 kHz für die Tonhöhe (wie SP.resample): Tiefpass 7,2 kHz (gefenstertes Sinc), jeder dritte Wert
export function auf16k(x) {
  const T = 97, h = new Float64Array(T), fc = 7200 / SR; let s = 0;
  for (let k = 0; k < T; k++) { const m = k - (T - 1) / 2, w = 0.42 - 0.5 * Math.cos(2 * Math.PI * k / (T - 1)) + 0.08 * Math.cos(4 * Math.PI * k / (T - 1)); h[k] = (m === 0 ? 2 * fc : Math.sin(2 * Math.PI * fc * m) / (Math.PI * m)) * w; s += h[k]; }
  const n = Math.floor(x.length / 3), y = new Float32Array(n);
  for (let i = 0; i < n; i++) { let v = 0; const c = i * 3; for (let k = 0; k < T; k++) { const j = c + k - (T - 1) / 2; if (j >= 0 && j < x.length) v += x[j] * h[k]; } y[i] = v / s; }
  return y;
}
// lange Aufnahme: das Pop-Lied 17-mal hintereinander (gut 3 Minuten), nur für Zeit und Vollständigkeit
export const LANG = { ...LIEDER.pop, mal: 17 };
