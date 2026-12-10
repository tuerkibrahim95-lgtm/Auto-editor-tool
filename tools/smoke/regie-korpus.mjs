// Misst „Regie per Ansage“ am Text (docs/ABNAHME.md, R1, R2, R7, R8), ohne Browser: web/app/regie.js in Node.
//   R1  Erkennung: jede Ansage aus tools/smoke/regie-korpus.json, reihum mit jedem Auslöser, erkannt und richtig verstanden
//   R2  Fehlalarm: kein Fallen-Satz wird geschnitten oder umgesetzt; „Vielleicht?“ (bleibt im Video, steht nur in der Liste)
//       höchstens 10 %. Die Fallen sind absichtlich gemein: jeder Satz enthält ein Auslöserwort
//   R7  ohne Internet: Anteil der Ansagen, die die App selbst versteht (ohne Claude)
//   R8  Tempo: Finden und Verstehen in einer Mitschrift von 10 Minuten (rund 1500 Wörter, 20 Ansagen)
//   dazu: was Claude antwortet, wird geprüft (nur Aktionen aus der festen Liste, Werte in Grenzen)
// Jede Ansage steht zwischen zwei normalen Sätzen, mit Pausen davor und danach wie beim Filmen.
// Aufruf: node tools/smoke/regie-korpus.mjs   (SP_ZEIGEN=1 listet alle Ergebnisse)
// Ergebnis: tools/smoke/out/regie-korpus.json
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const require = createRequire(import.meta.url);
const R = require(path.join(ROOT, 'web/app/regie.js'));
const K = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/smoke/regie-korpus.json'), 'utf8'));
const ZEIGEN = !!process.env.SP_ZEIGEN;

// Text → Wörter wie SP.slipWords: „/“ ist eine Pause (0,8 s), nach Satzzeichen 0,35 s, nach Komma 0,2 s, sonst 0,08 s
const woerter = (text, start = 0, n0 = 0) => {
  const out = []; let t = start, gap = 9, n = n0;
  for (const raw of text.split(/\s+/).filter(Boolean)) {
    if (raw === '/') { gap = 0.8; continue; }
    const d = 0.08 + raw.length * 0.045, w = { raw, gap: n === n0 && !start ? 9 : gap, k: 't1', asset: 'a1', s: t + gap, e: t + gap + d, w: { i: 'w' + n } };
    t = w.e; out.push(w); n++; gap = /[.!?…:]$/.test(raw) ? 0.35 : /,$/.test(raw) ? 0.2 : 0.08;
  }
  return out;
};
const VOR = 'Heute zeige ich dir, wie das geht. Das ist ganz einfach. /', NACH = '/ Und so geht es dann weiter mit dem Thema.';

// Teilvergleich: alle Felder aus soll stimmen
const passt = (soll, ist) => Object.entries(soll).every(([k, v]) => (v && typeof v === 'object' ? ist[k] && passt(v, ist[k]) : ist[k] === v));
const fehler = [], zeilen = [];

/* R1 und R7: Ansagen */
let gesamt = 0, richtig = 0, lokal = 0, lokalMoeglich = 0, i = 0;
for (const b of K.befehle) {
  const ausl = b.nurRegie ? ['Regie:', 'Regie.', 'Regie /'] : b.kamera ? [...K.ausloeser, ...K.kurz] : K.ausloeser;
  for (let r = 0; r < 2; r++) {                                 // jede Ansage mit zwei Auslösern, reihum
    const a = ausl[(i++) % ausl.length], text = `${VOR} ${a} ${b.sag} ${NACH}`;
    const W = woerter(text), F = R.finden(W), L = F.liste.filter(e => e.status !== 'vielleicht');
    const status = b.status || 'ok', e = L[0];
    let ok = L.length === 1 && e.status === status && e.aktionen.length === b.soll.length && b.soll.every((s, q) => passt(s, e.aktionen[q]));
    // Die Ansage ist ganz herausgeschnitten, und nur sie (bei „das eben raus“ auch der Satz davor)
    if (ok) {
      const ansage = W.map((w, q) => !!(F.tot[q] && F.tot[q].kind === 'ansage'));
      // genau Auslöser und Anweisung: alles zwischen dem Satz davor und dem Satz danach
      const erst = W.findIndex((w, q) => q > 0 && /einfach\.$/.test(W[q - 1].raw)), letzt = W.findIndex((w, q) => w.raw === 'Und' && W[q + 1] && W[q + 1].raw === 'so') - 1;
      if (ansage.some((x, q) => x !== (q >= erst && q <= letzt))) ok = false;
      const nachText = W.filter((w, q) => !F.tot[q]).map(w => w.raw).join(' ');
      if (!nachText.endsWith('Und so geht es dann weiter mit dem Thema.')) ok = false;
      if (!b.soll.some(s => s.typ === 'raus') && !nachText.startsWith('Heute zeige ich dir, wie das geht. Das ist ganz einfach.')) ok = false;
    }
    gesamt++; if (ok) richtig++;
    if (status === 'ok' || status === 'teil' || status === 'nochnicht') { lokalMoeglich++; if (ok) lokal++; }
    const z = { auslöser: a, sag: b.sag, ok, status: e ? e.status : '–', aktionen: e ? e.aktionen.map(R.beschreiben) : [], offen: e ? e.offen : [] };
    zeilen.push(z); if (!ok) fehler.push(z);
  }
}

/* R1 und R2 an der Kontrolle: andere Wörter, nur gemessen, nicht eingestellt. Verstanden = umgesetzt (ok oder teilweise)
   mit den richtigen Aktionen */
const KK = K.kontrolle; let kGesamt = 0, kRichtig = 0, kGeschnitten = 0, kVielleicht = 0, j = 0;
const kFehler = [];
for (const b of KK.befehle) {
  const ausl = b.kamera ? [...KK.ausloeser, ...K.kurz] : KK.ausloeser;
  for (let r = 0; r < 2; r++) {
    const a = ausl[(j++) % ausl.length], W = woerter(`${VOR} ${a} ${b.sag} ${NACH}`), F = R.finden(W), L = F.liste.filter(e => e.status !== 'vielleicht'), e = L[0];
    const want = b.status || 'umgesetzt', ok = L.length === 1 && (want === 'umgesetzt' ? ['ok', 'teil'].includes(e.status) : e.status === want)
      && b.soll.every(s => e.aktionen.some(x => passt(s, x))) && e.aktionen.filter(x => !b.soll.some(s => passt(s, x))).length === 0;
    kGesamt++; if (ok) kRichtig++; else kFehler.push({ auslöser: a, sag: b.sag, status: e ? e.status : '–', aktionen: e ? e.aktionen.map(R.beschreiben) : [], offen: e ? e.offen : [] });
  }
}
for (const f of KK.fallen) {
  const W = woerter(`${VOR} ${f} ${NACH}`), F = R.finden(W), cut = W.some((w, q) => F.tot[q]);
  if (cut) { kGeschnitten++; kFehler.push({ falle: f, liste: F.liste.map(e => e.status + ': ' + e.said) }); }
  if (F.liste.some(e => e.status === 'vielleicht')) kVielleicht++;
}

/* R2: Fallen */
let geschnitten = 0, vielleicht = 0;
const fallenAus = [];
for (const f of K.fallen) {
  const text = `${VOR} ${f} ${NACH}`, W = woerter(text), F = R.finden(W);
  const cut = W.some((w, q) => F.tot[q]), v = F.liste.filter(e => e.status === 'vielleicht').length;
  if (cut) geschnitten++; if (v) vielleicht++;
  const z = { falle: f, geschnitten: cut, vielleicht: v > 0, liste: F.liste.map(e => e.status + ': ' + e.said) };
  fallenAus.push(z); if (cut) fehler.push(z);
}

/* R8: Tempo an 10 Minuten Mitschrift */
const SATZ = ['Heute geht es um gutes Licht für deine Videos.', 'Ein Fenster reicht oft schon völlig aus.', 'Stell dich so, dass das Licht von der Seite kommt.', 'Dann bekommt dein Gesicht schöne Schatten und wirkt plastisch.', 'Achte auch auf den Ton, denn der ist fast wichtiger als das Bild.', 'Ein kleines Mikrofon an der Kleidung macht einen riesigen Unterschied.'];
const CMDS = ['Regie: ab hier etwas mehr Kontrast.', 'Jetzt für die Kamera: näher ran.', 'Regie: das eben raus.', 'Regie: Text: Drei Tipps.', 'Jetzt für den Schnitt: hier eine Blende.'];
let lang = '', woerterZahl = 0;
for (let q = 0; woerterZahl < 1500; q++) { const s = q % 9 === 4 ? '/ ' + CMDS[(q / 9 | 0) % CMDS.length] + ' /' : SATZ[q % SATZ.length]; lang += ' ' + s; woerterZahl += s.split(' ').length; }
const WL = woerter(lang);
let ms = Infinity;
for (let r = 0; r < 5; r++) { const t0 = process.hrtime.bigint(); R.finden(WL); ms = Math.min(ms, Number(process.hrtime.bigint() - t0) / 1e6); }
const FL = R.finden(WL);

/* Claude: was zurückkommt, wird geprüft. Erfundenes, Unbekanntes und Werte außerhalb der Liste fliegen raus */
const antwort = R.claudeAntwort({ ansagen: [
  { nr: 0, aktionen: [{ typ: 'look', d: { con: 1, temp: 7 } }, { typ: 'loeschen', alles: true }, { typ: 'zoom', z: 3 }] },
  { nr: 1, aktionen: [{ typ: 'text', text: '  Hallo Welt  ' }, { typ: 'uebergang', art: 'explosion' }, { typ: 'musik', mal: 0.55, umfang: 'alles' }] },
  { nr: 7, aktionen: [{ typ: 'look', look: 'kino' }] },
  { nr: 2, aktionen: 'alles' }
] }, [0, 1, 2]);
const claudeOk = JSON.stringify(antwort[0]) === JSON.stringify([{ typ: 'look', staerke: 2, umfang: null, d: { con: 1 } }])
  && antwort[1].length === 2 && antwort[1][0].text === 'Hallo Welt' && antwort[1][1].typ === 'musik' && !(7 in antwort) && !(2 in antwort)
  && /Antworte nur mit JSON/.test(R.claudeFrage([{ nr: 0, text: 'Regie: mach es wie im Traum' }]));

const r1 = richtig / gesamt, r2v = vielleicht / K.fallen.length, r7 = lokal / lokalMoeglich;
const ergebnis = {
  R1: { richtig, gesamt, anteil: +r1.toFixed(4), grenze: 0.95, ok: r1 >= 0.95 },
  R2: { fallen: K.fallen.length, geschnitten, vielleicht, anteilVielleicht: +r2v.toFixed(4), ok: geschnitten === 0 && r2v <= 0.1 },
  R7: { lokal, moeglich: lokalMoeglich, anteil: +r7.toFixed(4), grenze: 0.9, ok: r7 >= 0.9 },
  R8: { woerter: WL.length, ansagen: FL.liste.length, ms: +ms.toFixed(2), grenze: 200, ok: ms <= 200 },
  claude: { ok: claudeOk, antwort },
  kontrolle: { R1: { richtig: kRichtig, gesamt: kGesamt, anteil: +(kRichtig / kGesamt).toFixed(4), ok: kRichtig / kGesamt >= 0.95 }, R2: { fallen: KK.fallen.length, geschnitten: kGeschnitten, vielleicht: kVielleicht, ok: kGeschnitten === 0 && kVielleicht / KK.fallen.length <= 0.1 }, fehler: kFehler },
  fehler, fallen: fallenAus.filter(f => f.geschnitten || f.vielleicht)
};
if (ZEIGEN) { for (const z of zeilen) console.log(z.ok ? 'ok  ' : 'FEHL', z.auslöser.padEnd(28), z.sag.padEnd(48), z.status, z.aktionen.join('; '), z.offen.length ? '· offen: ' + z.offen.join(' | ') : ''); for (const f of fallenAus) console.log(f.geschnitten ? 'GESCHNITTEN' : f.vielleicht ? 'vielleicht ' : 'ok         ', f.falle, f.liste.join(' / ')); }
fs.mkdirSync(path.join(ROOT, 'tools/smoke/out'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'tools/smoke/out/regie-korpus.json'), JSON.stringify(ergebnis, null, 1));
console.log(`R1 Erkennung: ${richtig}/${gesamt} = ${(r1 * 100).toFixed(1)} % (Grenze 95 %) ${ergebnis.R1.ok ? 'OK' : 'NICHT BESTANDEN'}`);
console.log(`R2 Fehlalarm: ${geschnitten} von ${K.fallen.length} Fallen geschnitten, ${vielleicht} als „Vielleicht?“ (${(r2v * 100).toFixed(1)} %, Grenze 10 %) ${ergebnis.R2.ok ? 'OK' : 'NICHT BESTANDEN'}`);
console.log(`R7 ohne Internet: ${lokal}/${lokalMoeglich} = ${(r7 * 100).toFixed(1)} % (Grenze 90 %) ${ergebnis.R7.ok ? 'OK' : 'NICHT BESTANDEN'}`);
console.log(`R8 Tempo: ${WL.length} Wörter, ${FL.liste.length} Ansagen in ${ms.toFixed(1)} ms (Grenze 200 ms) ${ergebnis.R8.ok ? 'OK' : 'NICHT BESTANDEN'}`);
console.log(`Claude-Antwort geprüft (nur Aktionen aus der festen Liste, Werte in Grenzen): ${claudeOk ? 'OK' : 'NICHT BESTANDEN'}`);
console.log(`Kontrolle (nicht eingestellt): R1 ${kRichtig}/${kGesamt} = ${(kRichtig / kGesamt * 100).toFixed(1)} % ${ergebnis.kontrolle.R1.ok ? 'OK' : 'NICHT BESTANDEN'}, R2 ${kGeschnitten} von ${KK.fallen.length} Fallen geschnitten, ${kVielleicht} „Vielleicht?“ ${ergebnis.kontrolle.R2.ok ? 'OK' : 'NICHT BESTANDEN'}`);
for (const f of [...fehler, ...kFehler].slice(0, 60)) console.log('  ✗', JSON.stringify(f));
const alle = ergebnis.R1.ok && ergebnis.R2.ok && ergebnis.R7.ok && ergebnis.R8.ok && claudeOk && ergebnis.kontrolle.R1.ok && ergebnis.kontrolle.R2.ok;
console.log(alle ? 'Alle Prüfungen bestanden.' : 'Nicht alle Prüfungen bestanden.');
process.exit(alle ? 0 : 1);
