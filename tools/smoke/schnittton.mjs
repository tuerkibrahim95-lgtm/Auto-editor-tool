// Misst die Töne am Schnitt selbst (docs/ABNAHME.md, Q1): node tools/smoke/schnittton.mjs
// Ohne Browser: web/app/schnittton.js rechnet jeden neuen Ton als Zahlenreihe. Geprüft wird, was man sonst erst hört:
// kein Knacken am Anfang oder Ende, keine Übersteuerung, die lauteste Stelle sitzt am Schnitt, kein Ton ist viel lauter
// als der bisherige Wisch, in der Vorschau (44,1 kHz) klingt er wie im fertigen Video (48 kHz).
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const T = require('../../web/app/schnittton.js');

const fails = [];
const check = (ok, name, detail = '') => { console.log(`${ok ? 'OK  ' : 'FEHL'} ${name}${detail ? ': ' + detail : ''}`); if (!ok) fails.push(name); };
const mess = (x, sr) => {
  let pk = 0, pi = 0, schlecht = 0; for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (!Number.isFinite(x[i])) schlecht++; if (a > pk) { pk = a; pi = i; } }
  const w = Math.floor(0.05 * sr); let best = 0, s = 0; for (let i = 0; i < x.length; i++) { s += x[i] * x[i]; if (i >= w) s -= x[i - w] * x[i - w]; if (s > best) best = s; }
  return { pk, bei: pi / sr, laut: 20 * Math.log10(Math.sqrt(best / Math.min(w, x.length)) || 1e-9), schlecht, anfang: Math.abs(x[0]), ende: Math.abs(x[x.length - 1]) };
};

check(T.LISTE.length === 7 && T.LISTE[0] === 'wisch' && T.LISTE[T.LISTE.length - 1] === 'aus' && T.LISTE.every(k => T.ARTEN[k].name && T.ARTEN[k].text), 'Q1 sieben Möglichkeiten, jede mit Name und einem Satz dazu', T.LISTE.map(k => T.ARTEN[k].name).join(', '));
check(T.gueltig('kamera') === 'kamera' && T.gueltig('quatsch') === 'wisch' && T.gueltig(undefined) === 'wisch' && T.gueltig('constructor') === 'wisch' && T.gueltig(7) === 'wisch', 'Q1 unbekannte Werte werden zum Wisch (auch Namen wie „constructor“)');
check(T.amSchnitt('aus') === null && T.amSchnitt('wisch').kind === 'wisch' && T.amSchnitt('wisch').vor === 0.16 && T.amSchnitt('wisch').vol === 0.5 && T.amSchnitt(undefined).kind === 'wisch', 'Q1 „Kein Ton“ gibt nichts; der Wisch ist genau der bisherige (0,16 s vor dem Schnitt, Lautstärke 0,5)');

for (const k of T.LISTE) {
  const A = T.ARTEN[k]; if (!A.eigen) { check(T.fuellen(k, 48000) === null, `Q1 ${A.name}: rechnet die Seite wie bisher oder ist still`); continue; }
  const a = T.fuellen(k, 48000), b = T.fuellen(k, 48000), c = T.fuellen(k, 44100), m = mess(a, 48000), m2 = mess(c, 44100);
  let gleich = a.length === b.length; for (let i = 0; gleich && i < a.length; i++) if (a[i] !== b[i]) gleich = false;
  check(m.schlecht === 0 && Math.abs(a.length / 48000 - A.len) < 0.001 && gleich, `Q1 ${A.name}: ${A.len} s lang, jedes Mal dieselbe Zahlenreihe`);
  check(m.anfang < 0.005 && m.ende < 0.005 && m.pk <= 0.98 && m.pk * A.vol <= 0.6, `Q1 ${A.name}: beginnt und endet bei null (kein Knacken), übersteuert nicht`, `Spitze ${(m.pk * A.vol).toFixed(2)} von 1`);
  // Die lauteste Stelle sitzt am Schnitt: bei Schlägen sofort, beim Wisch kurz dahinter
  const amSchnitt = m.bei - A.vor;
  check(amSchnitt > -0.005 && amSchnitt < 0.09, `Q1 ${A.name}: die lauteste Stelle liegt am Schnitt`, `${Math.round(amSchnitt * 1000)} ms dahinter`);
  // Lautstärke: nahe am bisherigen Wisch (lauteste 50 ms bei −20,9 dB), höchstens so laut wie der Schlag unter dem Titel (−12,5 dB)
  const laut = m.laut + 20 * Math.log10(A.vol);
  check(laut > -25 && laut < -15, `Q1 ${A.name}: so laut wie die anderen (lauteste 50 ms zwischen −25 und −15 dB)`, `${laut.toFixed(1)} dB`);
  check(Math.abs(c.length / 44100 - A.len) < 0.001 && Math.abs(m.laut - m2.laut) < 1.5 && Math.abs(m.bei - m2.bei) < 0.06, `Q1 ${A.name}: in der Vorschau (44,1 kHz) wie im fertigen Video (48 kHz)`, `${(m2.laut - m.laut).toFixed(1)} dB Unterschied`);
}
// Wumms: Ein Handy-Lautsprecher zeigt unter 150 Hz kaum etwas. Ein Teil des Tons muss darüber liegen.
{ const x = T.fuellen('wumms', 48000), c = 2 * Math.PI * 150 / 48000; let lo = 0, oben = 0, alle = 0; for (let i = 0; i < x.length; i++) { lo += c * (x[i] - lo); const hi = x[i] - lo; oben += hi * hi; alle += x[i] * x[i]; }
  check(oben / alle > 0.2, 'Q1 Wumms: auch am Handy zu hören (mindestens ein Fünftel der Energie über 150 Hz)', `${Math.round(100 * oben / alle)} %`); }

console.log(fails.length ? `\n${fails.length} Prüfung(en) nicht bestanden.` : '\nAlle Prüfungen bestanden.');
process.exit(fails.length ? 1 : 0);
