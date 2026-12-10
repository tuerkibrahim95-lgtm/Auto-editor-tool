// Misst „Regie per Ansage“ am Text (docs/ABNAHME.md, R1, R2, R7, R8), ohne Browser: web/app/regie.js in Node.
//   R1  Erkennung: jede Ansage aus tools/smoke/regie-korpus.json, reihum mit jedem Auslöser, erkannt und richtig verstanden
//   R2  Fehlalarm: kein Fallen-Satz wird geschnitten oder umgesetzt; „Vielleicht?“ (bleibt im Video, steht nur in der Liste)
//       höchstens 10 %. Die Fallen sind absichtlich gemein: jeder Satz enthält ein Auslöserwort
//   R7  ohne Internet: Anteil der Ansagen, die die App selbst versteht (ohne Claude)
//   R8  Tempo: Finden und Verstehen in einer Mitschrift von 10 Minuten (rund 1500 Wörter, 20 Ansagen)
//   dazu: was Claude antwortet, wird geprüft (nur Aktionen aus der festen Liste, Werte in Grenzen, Text nur wörtlich);
//         Richtung und Verneinung („zu warm“, „Kontrast raus“, „kein Schwarzweiß“); zwei Kontrollen mit anders gesagten Ansagen;
//         Review-Sätze (tools/smoke/regie-review.json): kein falscher Griff, nichts außerhalb der Ansage geschnitten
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

/* Zweite Kontrolle (tools/smoke/regie-kontrolle2.json): vor jeder weiteren Regeländerung geschrieben und einmal gemessen
   (docs/ABNAHME.md). Gleiche Wertung wie oben; nah, lauter, leiser und textHat sind Richtungen statt fester Werte */
const K2 = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/smoke/regie-kontrolle2.json'), 'utf8'));
const passt2 = (soll, ist) => Object.entries(soll).every(([k, v]) => k === 'nah' ? ist.z > 1 : k === 'lauter' ? ist.mal > 1 : k === 'leiser' ? ist.mal > 0 && ist.mal < 1
  : k === 'textHat' ? String(ist.text || '').toLowerCase().replace(/[.!?]+$/, '') === v.toLowerCase() : v && typeof v === 'object' ? ist[k] && passt2(v, ist[k]) : ist[k] === v);
const kontrolleMessen = (Q, name) => {
  let gesamt = 0, richtig = 0, geschnitten = 0, vielleicht = 0, j = 0; const fehler = [];
  for (const b of Q.befehle) {
    for (let r = 0; r < 2; r++) {
      const a = Q.ausloeser[(j++) % Q.ausloeser.length], W = woerter(`${VOR} ${a} ${b.sag} ${NACH}`), F = R.finden(W), L = F.liste.filter(e => e.status !== 'vielleicht'), e = L[0];
      const want = b.status || 'umgesetzt';
      let ok = L.length === 1 && (want === 'umgesetzt' ? ['ok', 'teil'].includes(e.status) : e.status === want)
        && b.soll.every(s => e.aktionen.some(x => passt2(s, x))) && e.aktionen.filter(x => !b.soll.some(s => passt2(s, x))).length === 0;
      // Nichts außer der Ansage geschnitten (bei „raus“ auch der Satz davor): der Satz danach bleibt ganz, der davor auch
      if (ok) {
        const rest = W.filter((w, q) => !F.tot[q]).map(w => w.raw).join(' ');
        if (!rest.endsWith('Und so geht es dann weiter mit dem Thema.')) ok = false;
        if (!b.soll.some(s => s.typ === 'raus') && rest !== 'Heute zeige ich dir, wie das geht. Das ist ganz einfach. Und so geht es dann weiter mit dem Thema.') ok = false;
      }
      gesamt++; if (ok) richtig++; else fehler.push({ auslöser: a, sag: b.sag, status: e ? e.status : F.liste.length ? 'vielleicht' : '–', aktionen: e ? e.aktionen.map(R.beschreiben) : [], offen: e ? e.offen : [] });
    }
  }
  for (const f of Q.fallen) {
    const W = woerter(`${VOR} ${f} ${NACH}`), F = R.finden(W), cut = W.some((w, q) => F.tot[q]);
    if (cut) { geschnitten++; fehler.push({ falle: f, liste: F.liste.map(e => e.status + ': ' + e.said) }); }
    else if (F.liste.some(e => e.status === 'vielleicht')) { vielleicht++; if (ZEIGEN) console.log(`vielleicht (${name})`, f); }
  }
  return { R1: { richtig, gesamt, anteil: +(richtig / gesamt).toFixed(4), ok: richtig / gesamt >= 0.95 }, R2: { fallen: Q.fallen.length, geschnitten, vielleicht, ok: geschnitten === 0 && vielleicht / Q.fallen.length <= 0.1 }, fehler };
};
const M2 = kontrolleMessen(K2, 'Kontrolle 2');
// Stichprobe (tools/smoke/regie-stichprobe.json): nach dem Verbessern geschrieben, einmal gemessen, nie eingestellt. Nur Angabe
const MS = kontrolleMessen(JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/smoke/regie-stichprobe.json'), 'utf8')), 'Stichprobe');

/* Review-Runde vor dem Zusammenführen (tools/smoke/regie-review.json): Sätze, bei denen ein falscher Griff schadet.
   Erlaubt sind genau die Aktionen aus „soll“ (leer: keine), und außerhalb der Ansage wird nichts geschnitten (außer bei raus) */
const KR = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/smoke/regie-review.json'), 'utf8'));
const MR = (() => {
  let gesamt = 0, richtig = 0, geschnitten = 0, vielleicht = 0; const fehler = [];
  for (const b of KR.befehle) for (const a of KR.ausloeser) {
    const W = woerter(`${VOR} ${a} ${b.sag} ${NACH}`), F = R.finden(W), e = F.liste[0];
    const ist = F.liste.flatMap(x => (['ok', 'teil'].includes(x.status) ? x.aktionen : []));
    let ok = F.liste.length <= 1 && ist.length === b.soll.length && b.soll.every(s => ist.some(x => passt2(s, x)));
    const rest = W.filter((w, q) => !F.tot[q]).map(w => w.raw).join(' '), raus = b.soll.some(s => s.typ === 'raus');
    if (!rest.endsWith('Und so geht es dann weiter mit dem Thema.') || (!raus && !rest.startsWith('Heute zeige ich dir, wie das geht. Das ist ganz einfach.'))) ok = false;
    gesamt++; if (ok) richtig++; else fehler.push({ auslöser: a, sag: b.sag, status: e ? e.status : '–', aktionen: ist.map(R.beschreiben), soll: b.soll.map(R.beschreiben) });
  }
  for (const f of KR.fallen) {
    const W = woerter(`${VOR} ${f} ${NACH}`), F = R.finden(W), cut = W.some((w, q) => F.tot[q]);
    if (cut) { geschnitten++; fehler.push({ falle: f, liste: F.liste.map(e => e.status + ': ' + e.said + ' → ' + e.aktionen.map(R.beschreiben).join('; ')) }); }
    else if (F.liste.some(e => e.status === 'vielleicht')) vielleicht++;
  }
  // Ohne Pause weitergeredet: die Ansage endet nach dem letzten verstandenen Teil, der Rest des Satzes bleibt im Video
  let pGesamt = 0, pRichtig = 0;
  for (const b of KR.ohnePause.saetze) {
    const W = woerter(`${VOR} ${b.text} ${NACH}`), F = R.finden(W), ist = F.liste.flatMap(x => (['ok', 'teil'].includes(x.status) ? x.aktionen : []));
    const raus = b.soll.some(s => s.typ === 'raus'), rest = W.filter((w, q) => !F.tot[q]).map(w => w.raw).join(' ');
    const soll = [raus ? 'Heute zeige ich dir, wie das geht.' : 'Heute zeige ich dir, wie das geht. Das ist ganz einfach.', b.bleibt, 'Und so geht es dann weiter mit dem Thema.'].filter(Boolean).join(' ');
    const ok = rest === soll && ist.length === b.soll.length && b.soll.every(s => ist.some(x => passt2(s, x)));
    pGesamt++; if (ok) pRichtig++; else fehler.push({ ohnePause: b.text, bleibt: rest.replace('Heute zeige ich dir, wie das geht. ', '').replace(' Und so geht es dann weiter mit dem Thema.', ''), aktionen: ist.map(R.beschreiben) });
  }
  return { richtig, gesamt, anteil: +(richtig / gesamt).toFixed(4), fallen: KR.fallen.length, geschnitten, vielleicht, ohnePause: { richtig: pRichtig, gesamt: pGesamt }, ok: richtig === gesamt && geschnitten === 0 && pRichtig === pGesamt, fehler };
})();

/* Richtung und Verneinung (Revisionsrunde vom 10. Dezember 2026): Das hat die App vorher falsch herum oder als Schnitt
   verstanden. Fest geprüft, weil ein falscher Griff hier mehr schadet als ein nicht verstandener Satz */
const RICHTUNG = [
  ['das ist zu warm.', 'ok', 'Kälter'], ['das Bild ist zu hell.', 'ok', 'Dunkler'], ['Kontrast bitte runter.', 'ok', 'Weniger Kontrast'], ['Kontrast raus.', 'ok', 'Weniger Kontrast'],
  ['den Kontrast ein wenig rausnehmen.', 'ok', 'Etwas weniger Kontrast'], ['zu wenig Kontrast.', 'ok', 'Mehr Kontrast'], ['die Farben nicht so kräftig.', 'ok', 'Blassere Farben'],
  ['kein Schwarzweiß.', 'ok', 'Wieder in Farbe'], ['hier keine Blende.', 'ok', 'Harter Schnitt an diesem Schnitt'], ['Zoom wieder raus.', 'ok', 'Wieder weiter weg'], ['Zoom aus.', 'ok', 'Wieder weiter weg'],
  ['nicht mehr so nah.', 'ok', 'Wieder weiter weg'], ['Kinolook raus.', 'ok', 'Farbe wieder normal'], ['Musik nicht so laut.', 'ok', 'Musik leiser'], ['Musik ist zu leise.', 'ok', 'Musik lauter'],
  ['freundlicher und heller.', 'ok', 'Heller'], ['schreib hier hin: Das ist wichtig.', 'ok', 'Text „Das ist wichtig.“'], ['Text: Raus aus der Komfortzone.', 'ok', 'Text „Raus aus der Komfortzone.“'],
  ['Titel raus.', 'unklar', ''], ['Text weg.', 'unklar', ''], ['nicht näher ran.', 'vielleicht', ''], ['kein TikTok-Stil.', 'vielleicht', ''], ['nicht als Einstieg.', 'vielleicht', '']
];
const richtungFehler = [];
for (const [sag, status, was] of RICHTUNG) {
  const W = woerter(`${VOR} Regie: ${sag} ${NACH}`), F = R.finden(W), e = F.liste[0], ist = e ? e.aktionen.map(R.beschreiben).join('; ') : '';
  // Der Satz davor bleibt immer stehen: keine dieser Ansagen ist ein Schnitt
  const davor = W.filter((w, q) => !F.tot[q]).map(w => w.raw).join(' ').startsWith('Heute zeige ich dir, wie das geht. Das ist ganz einfach.');
  if (!e || F.liste.length !== 1 || e.status !== status || ist !== was || !davor) richtungFehler.push({ sag, soll: status + ': ' + was, ist: (e ? e.status : '–') + ': ' + ist, satzDavorBleibt: davor });
}
/* Claude darf nur Text einblenden, der wörtlich gesagt wurde; alles andere aus seiner Antwort bleibt weg */
const WC = woerter(`${VOR} Regie: mach daraus was mit Sternen und schreib Hallo Welt dazu. ${NACH}`), keyC = 'a1|' + WC.find(w => /^Regie/.test(w.raw)).w.i;
const mitClaude = aktionen => R.finden(WC, { claude: { [keyC]: { aktionen } } }).liste[0];
const cFremd = mitClaude([{ typ: 'text', text: 'Jetzt kaufen', umfang: null, staerke: 2 }]), cWort = mitClaude([{ typ: 'text', text: 'Hallo Welt', umfang: null, staerke: 2 }]);
const claudeWoertlich = cFremd && !cFremd.aktionen.some(x => x.text === 'Jetzt kaufen') && cWort && cWort.aktionen.some(x => x.text === 'Hallo Welt') && cWort.claude === true;

/* Schalter am Text (R6): „Ist eine Ansage“, „War keine Ansage“ und „Ausschalten“ ändern genau diese eine Ansage */
const WS = woerter(`${VOR} Regie: Christopher Nolan. / Das war ein Scherz. / Regie: ab hier mehr Kontrast. / Weiter im Text. / Regie: das eben raus. ${NACH}`);
const S0 = R.finden(WS), [sv, sk, sr] = S0.liste, totBild = F => WS.map((w, q) => (F.tot[q] ? 1 : 0)).join('');
const nur = (F, e) => { const a = totBild(S0), b = totBild(F); return [...a].every((c, q) => c === b[q] || (q >= e.a && q <= e.b)); };
const Sja = R.finden(WS, { ja: new Set([sv.key]) }), Skeine = R.finden(WS, { keine: new Set([sk.key]) }), Saus = R.finden(WS, { aus: new Set([sk.key]) }), SrAus = R.finden(WS, { aus: new Set([sr.key]) });
const schalterOk = S0.liste.length === 3 && sv.status === 'vielleicht' && sk.status === 'ok' && sr.status === 'ok'
  && Sja.liste[0].status === 'unklar' && WS.slice(sv.a, sv.b + 1).every((w, q) => Sja.tot[sv.a + q]) && nur(Sja, sv) && Sja.liste[1].status === 'ok'
  && Skeine.liste[1].status === 'keine' && WS.slice(sk.a, sk.b + 1).every((w, q) => !Skeine.tot[sk.a + q]) && nur(Skeine, sk)
  && Saus.liste[1].status === 'aus' && totBild(Saus) === totBild(S0)
  // „das eben raus“ ausgeschaltet: die Ansage bleibt totBild, der Satz davor kommt zurück, sonst nichts
  && SrAus.liste[2].status === 'aus' && WS.slice(sr.a, sr.b + 1).every((w, q) => SrAus.tot[sr.a + q]) && [...totBild(S0)].every((c, q) => c === totBild(SrAus)[q] || (S0.tot[q] && S0.tot[q].kind === 'auftrag' && S0.tot[q].key === sr.key));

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
  claude: { ok: claudeOk, woertlich: claudeWoertlich, antwort },
  schalter: { ok: schalterOk },
  richtung: { geprueft: RICHTUNG.length, ok: !richtungFehler.length, fehler: richtungFehler },
  kontrolle: { R1: { richtig: kRichtig, gesamt: kGesamt, anteil: +(kRichtig / kGesamt).toFixed(4), ok: kRichtig / kGesamt >= 0.95 }, R2: { fallen: KK.fallen.length, geschnitten: kGeschnitten, vielleicht: kVielleicht, ok: kGeschnitten === 0 && kVielleicht / KK.fallen.length <= 0.1 }, fehler: kFehler },
  kontrolle2: M2,
  stichprobe: MS,
  review: MR,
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
console.log(`Text von Claude nur wörtlich aus der Ansage: ${claudeWoertlich ? 'OK' : 'NICHT BESTANDEN'}`);
console.log(`Richtung und Verneinung: ${RICHTUNG.length - richtungFehler.length}/${RICHTUNG.length} ${richtungFehler.length ? 'NICHT BESTANDEN' : 'OK'}`);
console.log(`Schalter am Text (nur diese Ansage ändert sich): ${schalterOk ? 'OK' : 'NICHT BESTANDEN'}`);
console.log(`Erste Kontrolle: R1 ${kRichtig}/${kGesamt} = ${(kRichtig / kGesamt * 100).toFixed(1)} % ${ergebnis.kontrolle.R1.ok ? 'OK' : 'NICHT BESTANDEN'}, R2 ${kGeschnitten} von ${KK.fallen.length} Fallen geschnitten, ${kVielleicht} „Vielleicht?“ ${ergebnis.kontrolle.R2.ok ? 'OK' : 'NICHT BESTANDEN'}`);
console.log(`Zweite Kontrolle: R1 ${M2.R1.richtig}/${M2.R1.gesamt} = ${(M2.R1.anteil * 100).toFixed(1)} % ${M2.R1.ok ? 'OK' : 'NICHT BESTANDEN'}, R2 ${M2.R2.geschnitten} von ${M2.R2.fallen} Fallen geschnitten, ${M2.R2.vielleicht} „Vielleicht?“ ${M2.R2.ok ? 'OK' : 'NICHT BESTANDEN'}`);
console.log(`Stichprobe (nur Angabe, nie eingestellt): ${MS.R1.richtig}/${MS.R1.gesamt} = ${(MS.R1.anteil * 100).toFixed(1)} % verstanden, ${MS.R2.geschnitten} von ${MS.R2.fallen} Fallen geschnitten, ${MS.R2.vielleicht} „Vielleicht?“`);
for (const f of MS.fehler) console.log('  · Stichprobe', JSON.stringify(f));
console.log(`Review (kein falscher Griff): ${MR.richtig}/${MR.gesamt} = ${(MR.anteil * 100).toFixed(1)} %, ${MR.geschnitten} von ${MR.fallen} Fallen geschnitten, ${MR.vielleicht} „Vielleicht?“, ohne Pause weitergeredet ${MR.ohnePause.richtig}/${MR.ohnePause.gesamt} ${MR.ok ? 'OK' : 'NICHT BESTANDEN'}`);
for (const f of MR.fehler) console.log('  ✗ Review', JSON.stringify(f));
for (const f of [...fehler, ...kFehler, ...M2.fehler, ...richtungFehler].slice(0, 120)) console.log('  ✗', JSON.stringify(f));
const alle = ergebnis.R1.ok && ergebnis.R2.ok && ergebnis.R7.ok && ergebnis.R8.ok && claudeOk && claudeWoertlich && !richtungFehler.length && schalterOk && ergebnis.kontrolle.R1.ok && ergebnis.kontrolle.R2.ok && ergebnis.kontrolle2.R1.ok && ergebnis.kontrolle2.R2.ok && MR.ok;
console.log(alle ? 'Alle Prüfungen bestanden.' : 'Nicht alle Prüfungen bestanden.');
process.exit(alle ? 0 : 1);
