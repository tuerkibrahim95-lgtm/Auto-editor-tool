// Messen am Messgesang (tools/smoke/gesang-synth.mjs): Tonhöhe je 10 ms nahe der bekannten Wahrheit, je Ton der Abstand zum
// Ziel vorher und nachher, Vibrato, Schleifer, Klicks, Pegel. Gemeinsam für tools/smoke/gesang.mjs (der Arbeiter allein, ohne
// Browser) und tools/smoke/gesang-hoeren.mjs (die App in Chrome: Vorschau und fertiges Video).
import fs from 'node:fs';
import { SR, biquad } from './gesang-synth.mjs';

// Der Rechen-Arbeiter für Stimme und Musik aus einer Seite: von „function worker()“ bis „SP._voiceWorker = worker;“
// ohne: für Gegenproben; bekommt den Text des Arbeiters und gibt ihn ohne eine Regel zurück (null: Regel nicht gefunden)
export const arbeiter = (datei, ohne = null) => {
  const s = fs.readFileSync(datei, 'utf8'), a = s.indexOf('  function worker() {\n    /* ---------- FFT'), b = s.indexOf('  SP._voiceWorker = worker;');
  if (a < 0 || b < a) { console.error(`Rechen-Arbeiter in ${datei} nicht gefunden.`); process.exit(1); }
  const text = ohne ? ohne(s.slice(a, b)) : s.slice(a, b);
  if (typeof text !== 'string') { console.error(`Gegenprobe: Die Regel, die fehlen soll, steht nicht mehr so in ${datei}.`); process.exit(1); }
  const post = [], lib = new Function('self', 'postMessage', text + '\nlet onmessage = null;\nworker();\nself.VOICE.ruf = m => onmessage({ data: m });\nreturn self.VOICE;')({}, m => post.push(m));
  // Eine Nachricht an den Arbeiter, wie die Seite sie schickt (SP.voiceCall); liefert, was er am Ende zurückgibt
  lib.frag = m => { post.length = 0; lib.ruf({ ...m, id: 1 }); const r = post.find(q => q.done || q.error); if (!r || r.error) throw new Error(r ? r.error : 'keine Antwort vom Arbeiter'); return r.r; };
  return lib;
};

// Tonhöhe je 10 ms nahe der Wahrheit (±450 Cent), Fenster 30 ms, normierte Autokorrelation mit Parabel
export function tonhoehe(y, wahr) {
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
export const median = a => { const s = Float64Array.from(a).sort(); return s.length ? s[s.length >> 1] : NaN; };
export const pctl = (a, p) => { const s = Float64Array.from(a).sort(); return s.length ? s[Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1))))] : NaN; };
export function messen(L, x, y) {
  const { wahr, ziel, noten } = L, n = wahr.length, a = tonhoehe(x, wahr), b = tonhoehe(y, wahr);
  const ce = v => (v > 0 ? 1200 * Math.log2(v / 440) : NaN), cin = Array.from(a.f, ce), cout = Array.from(b.f, ce);
  const res = { noten: [] }, gespr = new Uint8Array(n);
  for (const nt of noten) if (nt.sprechen) gespr.fill(1, Math.round(nt.t0 * 100), Math.min(n, Math.round(nt.t1 * 100)));      // Gesprochenes misst I13
  for (const nt of noten) {
    if (nt.sprechen) continue;
    const i0 = Math.round(nt.t0 * 100), i1 = Math.round(nt.t1 * 100); let s0 = i0 + (nt.schleif ? 15 : 10), s1 = i1 - (nt.rau ? 16 : 6);      // raues Ende misst I12 if (s1 - s0 < 4) { s0 = i0 + 3; s1 = i1 - 2; }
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
  // Pegel je 10 ms im Stimmhaften (Fenster 30 ms, damit auch eine tiefe Stimme mehrere Perioden darin hat); Gleichmaß der Perioden
  const pg = [], qa = [], qb = [];
  for (let i = 0; i < n; i++) { if (!(wahr[i] > 0) || gespr[i]) continue; let ex = 0, ey = 0; for (let j = Math.max(0, (i - 1) * 480); j < Math.min(x.length, (i + 2) * 480); j++) { ex += x[j] * x[j]; ey += y[j] * y[j]; } if (ex > 1e-9) pg.push(10 * Math.log10((ey + 1e-12) / ex)); if (a.q[i] > 0 && b.q[i] > 0) { qa.push(a.q[i]); qb.push(b.q[i]); } }
  res.klicks = klick; res.pegel = [median(pg), pctl(pg, 0.05), pctl(pg, 0.95)];
  res.perioden = qa.reduce((s, v) => s + v, 0) / qa.length - qb.reduce((s, v) => s + v, 0) / qb.length;
  return res;
}
