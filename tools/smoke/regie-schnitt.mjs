// Misst die Ansagen fürs Schneiden und für weitere Videos am Text (docs/ABNAHME.md, V1 bis V4), ohne Browser.
//   V1   Schneiden nach der Uhr („die letzten 20 Sekunden raus“) und in Bereichen („ab hier raus“ … „ab hier wieder“)
//   V2  Sätze ohne „Regie“: eindeutige werden umgesetzt und geschnitten, unklare nur vorgeschlagen, normale Sätze bleiben
//   V3  Videos und Fotos: „einblenden“ (Stimme läuft weiter), „reinschneiden“ (eigener Ton), Nummer oder das nächste, Dauer, „zurück“
//   V4  Zahlen: Ziffern und Zahlwörter bis 599
// Aufruf: node tools/smoke/regie-schnitt.mjs
import { createRequire } from 'node:module';
import path from 'node:path';
const ROOT = path.resolve(import.meta.dirname, '..', '..');
const R = createRequire(import.meta.url)(path.join(ROOT, 'web/app/regie.js'));
const fails = [], check = (ok, name, info) => { console.log((ok ? 'OK   ' : 'FEHL ') + name + (info ? ': ' + info : '')); if (!ok) fails.push(name); };

// Text → Wörter wie SP.slipWords: „/“ ist eine Pause (0,8 s), „||“ beginnt die nächste Aufnahme, nach Satzzeichen 0,35 s, sonst 0,08 s
const woerter = text => {
  const out = []; let t = 0, gap = 9, n = 0, k = 1;
  for (const raw of text.split(/\s+/).filter(Boolean)) {
    if (raw === '/') { gap = 0.8; continue; }
    if (raw === '||') { k++; gap = 9; t += 5; continue; }
    const d = 0.08 + raw.length * 0.045, w = { raw, gap, k: 't' + k, asset: 'a' + k, s: t + gap, e: t + gap + d, w: { i: 'w' + n } };
    t = w.e; out.push(w); n++; gap = /[.!?…:]$/.test(raw) ? 0.35 : /,$/.test(raw) ? 0.2 : 0.08;
  }
  return out;
};
// Bild der Wirkung: je Wort „.“ (bleibt), „A“ (Ansage), „x“ (auf Ansage herausgeschnitten)
const bild = (W, F) => W.map((w, i) => (!F.tot[i] ? '.' : F.tot[i].kind === 'ansage' ? 'A' : 'x')).join('');
const soll = (text, muster, name, o) => { const W = woerter(text), F = R.finden(W, o || {}), ist = bild(W, F); check(ist === muster.replace(/\s+/g, ''), name, ist === muster.replace(/\s+/g, '') ? '' : `\n     ist  ${ist}\n     soll ${muster.replace(/\s+/g, '')}`); return { W, F }; };

/* V1: nach der Uhr */
{
  const text = 'Eins zwei drei vier fünf. Sechs sieben acht neun zehn. Elf zwölf dreizehn vierzehn fünfzehn. / Regie: die letzten drei Sekunden raus. / Und so geht es weiter.';
  const W = woerter(text), F = R.finden(W), a = W.findIndex(w => w.raw === 'Regie:'), ab = W[a].s - 3;
  const erwartet = W.map((w, i) => (i < a && (w.s + w.e) / 2 >= ab ? 'x' : i >= a && i < a + 6 ? 'A' : '.')).join(''), ist = bild(W, F), x = F.liste[0] && F.liste[0].aktionen[0];
  check(ist === erwartet && F.liste.length === 1 && x.typ === 'raus' && x.sek === 3 && x.sekIst > 2 && x.sekIst <= 3.6, 'V1 „die letzten drei Sekunden raus“: genau die Wörter dieser Zeit, die Ansage selbst, sonst nichts', `${ist} · gemessen ${x && x.sekIst} s`);
  // mehr Zeit, als die Aufnahme hat: bis zu ihrem Anfang, nicht in die Aufnahme davor
  soll('Aufnahme eins bleibt ganz. || Hier beginnt die zweite. Noch ein Satz. / Regie: die letzten fünf Minuten löschen. / Danach geht es weiter.',
    '.... xxxx xxx AAAAAA ....', 'V1 mehr Sekunden als die Aufnahme lang ist: bis zu ihrem Anfang, die Aufnahme davor bleibt');
  for (const [sag, sek] of [['die letzten 20 Sekunden rausschneiden', 20], ['bitte die letzten zwanzig Sekunden raus', 20], ['die letzte halbe Minute raus', 30], ['die letzte Minute löschen', 60], ['die letzten anderthalb Minuten kürzen', 90], ['fünfundvierzig Sekunden zurück raus', 45], ['kannst du die letzten zehn Sekunden wegschneiden', 10], ['die letzten 2 Minuten bitte komplett raus', 120]]) {
    const v = R.verstehen(sag.split(' ')).aktionen; check(v.length === 1 && v[0].typ === 'raus' && v[0].sek === sek, `V1 verstanden: „${sag}“`, v.length ? R.beschreiben(v[0]) : 'nicht verstanden');
  }
}
/* V1: Bereiche */
soll('Das bleibt drin. Das auch. / Regie: ab hier raus. / Das soll weg. Das auch weg. / Regie: ab hier wieder. / Das bleibt wieder. Schluss.',
  '... .. AAAA xxx xxx AAAA ... .', 'V1 „ab hier raus“ … „ab hier wieder“: genau das Stück dazwischen');
soll('Das bleibt drin. / Regie bitte ab hier kürzen. / Das soll weg. Das auch weg. || Die nächste Aufnahme bleibt ganz.',
  '... AAAAA xxx xxx .....', 'V1 „ab hier kürzen“ ohne „wieder“: bis zum Ende dieser Aufnahme, die nächste bleibt');
soll('Falscher Anfang hier. Noch ein Versuch. / Regie: alles bis hier raus. / Jetzt der richtige Anfang.',
  'xxx xxx AAAAA ....', 'V1 „alles bis hier raus“: vom Anfang der Aufnahme bis zur Ansage');
soll('Das bleibt. / Regie: ab hier raus. / Das soll weg. / Regie: bis hier raus. / Das bleibt wieder.',
  '.. AAAA xxx AAAA ...', 'V1 „bis hier raus“ schließt einen offenen Bereich');
{
  const { F } = soll('Das bleibt alles drin. / Regie: ab hier wieder. / Das bleibt auch.', '.... AAAA ...', 'V1 „ab hier wieder“ ohne offenen Bereich: nur die Ansage ist weg');
  check(F.liste.length === 1 && F.liste[0].aktionen[0].typ === 'rein' && !F.liste[0].aktionen[0].schliesst, 'V1 … und steht als Ansage ohne Wirkung in der Liste');
}
soll('Das bleibt. / Regie: ab hier raus. / Weg eins. / Regie: mehr Kontrast. / Weg zwei. / Regie: weiter. / Das bleibt.',
  '.. AAAA xx AAA xx AA ..', 'V1 eine andere Ansage mitten im Bereich bleibt Ansage, der Bereich läuft weiter');
for (const [sag, was] of [['ab hier raus', 'ab'], ['ab jetzt bitte alles rausschneiden', 'ab'], ['ab hier kürzen', 'ab'], ['von hier an weglassen', 'ab'], ['ab hier nicht mehr verwenden', 'ab'], ['alles bis hier raus', 'bis'], ['alles davor löschen', 'bis'], ['bis hierhin bitte rausschneiden', 'bis'], ['ab hier wieder', 'rein'], ['ab hier wieder rein', 'rein'], ['weiter', 'rein'], ['hier geht es weiter', 'rein'], ['ab jetzt wieder verwenden', 'rein']]) {
  const v = R.verstehen(sag.split(' ')).aktionen, x = v[0] || {}, ist = x.typ === 'rein' ? 'rein' : x.typ === 'raus' && x.ab ? 'ab' : x.typ === 'raus' && x.bis ? 'bis' : '?';
  check(v.length === 1 && ist === was, `V1 verstanden: „${sag}“`, ist);
}
// Altes bleibt: „das eben raus“ ist der Satz davor, „Musik ab hier raus“ kein Schnitt, „ab hier mehr Kontrast“ ein Look
for (const [sag, typ] of [['das eben raus', 'raus'], ['die letzten zwei Sätze raus', 'raus'], ['ab hier mehr Kontrast', 'look'], ['ab hier Schwarzweiß', 'look'], ['Musik ab hier raus', 'nochnicht'], ['knapper schneiden', 'menge'], ['im ganzen Video kräftigere Farben', 'look'], ['Kinolook für das ganze Video', 'look'], ['Text einblenden: Drei Tipps', 'text'], ['Untertitel einblenden', 'untertitel'], ['hier eine Blende', 'uebergang']]) {
  const v = R.verstehen(sag.split(' ')).aktionen, x = v[0] || {};
  check(v.length >= 1 && x.typ === typ && !x.sek && !x.ab && !x.bis, `V1 unverändert: „${sag}“ ist ${typ}`, x.typ || 'nicht verstanden');
}

/* V2: Sätze ohne „Regie“ */
const VOR = 'Heute zeige ich dir etwas. Das ist ganz einfach.', NACH = 'Und so geht es dann weiter.';
const satz = (s, o) => { const W = woerter(`${VOR} / ${s} / ${NACH}`), F = R.finden(W, o || {}); return { W, F, e: F.liste[0], ist: bild(W, F) }; };
const nV = VOR.split(' ').length, nN = NACH.split(' ').length;
for (const [s, typ, mehr] of [
  ['Jetzt wird mein Kater eingeblendet.', 'video', x => x.art === 'ein' && /Kater/.test(x.name)],
  ['So, jetzt wird hier gleich mein Kater eingeblendet.', 'video', x => x.art === 'ein' && /Kater/.test(x.name)],
  ['Hier blenden wir den Kater ein.', 'video', x => x.art === 'ein'],
  ['Hier bitte das zweite Video einblenden.', 'video', x => x.art === 'ein' && x.nr === 2],
  ['An dieser Stelle wird das Video vom Strand eingeblendet.', 'video', x => x.art === 'ein' && /Strand/.test(x.name)],
  ['Jetzt wird das Video vom Strand reingeschnitten.', 'video', x => x.art === 'rein'],
  ['Hier schneiden wir das nächste Video rein.', 'video', x => x.art === 'rein']]) {
  const r = satz(s), n = s.split(' ').length, x = r.e && r.e.aktionen[0];
  check(r.F.liste.length === 1 && r.e.status === 'ok' && r.e.art === 'frei' && x.typ === typ && mehr(x) && r.ist === '.'.repeat(nV) + 'A'.repeat(n) + '.'.repeat(nN), `V2 eindeutig, umgesetzt und herausgeschnitten: „${s}“`, x ? R.beschreiben(x) : r.ist);
}
for (const s of ['Das schneiden wir später raus.', 'Okay, das schneide ich nachher raus.', 'Das bitte rausschneiden.', 'Den Teil bitte später rausschneiden.', 'Das war nichts, nochmal.', 'Das kommt im Schnitt raus.']) {
  const r = satz(s), n = s.split(' ').length, x = r.e && r.e.aktionen[0], vor2 = 'Das ist ganz einfach.'.split(' ').length;
  // der Satz selbst ist Ansage, der Satz davor fliegt auf diese Ansage hin raus
  check(r.F.liste.length === 1 && r.e.status === 'ok' && x.typ === 'raus' && r.ist === '.'.repeat(nV - vor2) + 'x'.repeat(vor2) + 'A'.repeat(n) + '.'.repeat(nN), `V2 eindeutig: „${s}“ nimmt den Satz davor heraus`, r.ist);
}
{
  const r = satz('Die letzten zwei Sekunden bitte rausschneiden.'); const x = r.e && r.e.aktionen[0];
  check(r.F.liste.length === 1 && r.e.status === 'ok' && x.typ === 'raus' && x.sek === 2, 'V2 eindeutig: „Die letzten zwei Sekunden bitte rausschneiden.“', r.ist);
}
for (const s of ['Das schneiden wir raus.', 'Das kommt raus.', 'Das muss raus.', 'Das war nichts.']) {
  const r = satz(s), n = s.split(' ').length;
  check(r.F.liste.length === 1 && r.e.status === 'vielleicht' && r.ist === '.'.repeat(nV + n + nN), `V2 unklar, nur vorgeschlagen, nichts geschnitten: „${s}“`, r.ist);
  // ein Tipp auf „Ja“ setzt es um
  const j = satz(s, { ja: new Set([r.e.key]) });
  check(j.e.status === 'ok' && j.ist.includes('A'.repeat(n)) && j.ist.includes('x'), `V2 … nach „Ja“ umgesetzt: „${s}“`, j.ist);
  const k = satz(s, { keine: new Set([r.e.key]) });
  check(k.e.status === 'keine' && k.ist === '.'.repeat(nV + n + nN), `V2 … nach „Nein“ bleibt alles: „${s}“`);
}
const FALLEN = ['Jetzt wird es richtig spannend.', 'Jetzt wird der Teig eingerührt.', 'Jetzt wird die Zwiebel reingeschnitten.', 'Hier fügen wir das Mehl ein.', 'Dann schneiden wir die Paprika rein.', 'Hier kommt mein Kater ins Bild.',
  'Den Strunk schneiden wir raus.', 'Die Kerne kommen später raus.', 'Das war nichts für schwache Nerven.', 'Die letzten 20 Sekunden waren die besten.', 'Ab hier wird es schwierig.', 'Ab hier geht es steil bergab.',
  'Jetzt blenden wir mal aus, was andere denken.', 'Hier wird gerade ein Haus eingerüstet.', 'Weiter geht es mit dem zweiten Punkt.', 'Zurück zu meinem Thema.', 'Mein Kater wird morgen fünf.', 'Jetzt kommt das zweite Video dieser Reihe.',
  'Das Video habe ich gestern geschnitten.', 'Ich habe die letzten 20 Sekunden rausgeschnitten.', 'Wir schneiden das Fleisch in Streifen.', 'Das muss raus aus dem Ofen.', 'Bis hier war alles einfach.', 'Alles davor war nur Vorbereitung.',
  'Jetzt wird der Text eingeblendet, den ich meine.', 'Hier wird später Musik eingefügt.'];
{
  let geschnitten = 0, vielleicht = 0; const aus = [];
  for (const s of FALLEN) { const r = satz(s); if (r.ist.includes('A') || r.ist.includes('x')) { geschnitten++; aus.push(s + ' → ' + r.ist); } else if (r.F.liste.length) { vielleicht++; aus.push(s + ' → Vorschlag'); } }
  check(geschnitten === 0 && vielleicht <= 2, `V2 normale Sätze bleiben: ${FALLEN.length} Fallen, ${geschnitten} geschnitten, ${vielleicht} als Vorschlag (höchstens 2)`, aus.join(' | '));
}
// mitten im Reden (kein Satzende danach) ist es keine Ansage
{
  const W = woerter(`${VOR} Jetzt wird mein Kater eingeblendet und dann erzähle ich weiter von ihm. ${NACH}`), F = R.finden(W);
  check(!F.liste.length, 'V2 mitten im Satz weitergeredet: keine Ansage');
}

/* V3: Videos */
for (const [sag, art, nr, sek, name] of [
  ['nächstes Video einblenden', 'ein', null, null, ''], ['das nächste Video bitte einblenden', 'ein', null, null, ''], ['Video zwei einblenden', 'ein', 2, null, ''], ['Video Nummer drei einblenden', 'ein', 3, null, ''],
  ['das zweite Video einblenden', 'ein', 2, null, ''], ['Video zwei zehn Sekunden einblenden', 'ein', 2, 10, ''], ['nächstes Video für acht Sekunden einblenden', 'ein', null, 8, ''], ['Clip 2 einblenden', 'ein', 2, null, ''],
  ['Video zwei', 'ein', 2, null, ''], ['nächstes Video', 'ein', null, null, ''], ['den Kater einblenden', 'ein', null, null, 'Kater'], ['das Video vom Kater einblenden', 'ein', null, null, 'Kater'],
  ['jetzt das Video mit dem Hund einblenden', 'ein', null, null, 'Hund'], ['Video zwei reinschneiden', 'rein', 2, null, ''], ['das nächste Video hier einfügen', 'rein', null, null, ''], ['Video drei abspielen', 'rein', 3, null, ''],
  ['den Clip vom Strand reinschneiden', 'rein', null, null, 'Strand'], ['nächstes Video fünf Sekunden reinschneiden', 'rein', null, 5, '']]) {
  const v = R.verstehen(sag.split(' ')).aktionen, x = v[0] || {};
  check(v.length === 1 && x.typ === 'video' && x.art === art && x.nr === nr && x.sek === sek && (x.name || '') === name, `V3 verstanden: „${sag}“`, x.typ ? `${x.art}, Nummer ${x.nr}, ${x.sek} s, „${x.name}“` : 'nicht verstanden');
}
// Video, Foto oder was als Nächstes dran ist: Das Wort entscheidet („Video“, „Clip“ · „Foto“, „Bild“ · keins von beiden)
for (const [sag, was, nr, sek] of [['nächstes Video einblenden', 'video', null, null], ['das Foto einblenden', 'foto', null, null], ['Bild zwei einblenden', 'foto', 2, null], ['das zweite Foto fünf Sekunden einblenden', 'foto', 2, 5],
  ['nächstes Bild', 'foto', null, null], ['Foto vom Kater einblenden', 'foto', null, null], ['den Kater einblenden', null, null, null]]) {
  const v = R.verstehen(sag.split(' ')).aktionen, x = v[0] || {};
  check(v.length === 1 && x.typ === 'video' && x.was === was && x.nr === nr && x.sek === sek, `V3 verstanden: „${sag}“ meint ${was === 'video' ? 'ein Video' : was === 'foto' ? 'ein Foto' : 'das Nächste, Video oder Foto'}`, x.typ ? `${x.was}, Nummer ${x.nr}, ${x.sek} s` : 'nicht verstanden');
}
// „Bild“ in einer Ansage über die Farbe bleibt eine Ansage über die Farbe
for (const sag of ['Bild heller', 'im ganzen Bild mehr Kontrast', 'das Bild etwas wärmer']) { const v = R.verstehen(sag.split(' ')).aktionen; check(v.length === 1 && v[0].typ === 'look', `V3 keine Einblendung: „${sag}“`, v.map(x => x.typ).join(', ')); }
for (const sag of ['zurück', 'wieder zurück', 'zurück zu mir', 'und zurück zur Kamera', 'Video wieder weg', 'wieder ich']) {
  const v = R.verstehen(sag.split(' ')).aktionen; check(v.length === 1 && v[0].typ === 'zurueck', `V3 verstanden: „${sag}“ beendet die Einblendung`);
}
{
  const { F } = soll('Das ist mein Kater. / Regie: nächstes Video einblenden. / Er schläft den ganzen Tag. / Regie: zurück. / Und weiter im Text.', '.... AAAA ..... AA ....', 'V3 Einblenden und „zurück“: nur die Ansagen sind weg, was du dazwischen sagst, bleibt');
  check(F.liste.length === 2 && F.liste[0].aktionen[0].typ === 'video' && F.liste[1].aktionen[0].typ === 'zurueck', 'V3 … beide stehen als Ansagen in der Liste');
}

/* V4: Zahlen */
{
  const Z = { '7': 7, '20': 20, zwanzig: 20, einundzwanzig: 21, fünfundvierzig: 45, dreissig: 30, neunzig: 90, hundert: 100, hundertzwanzig: 120, zweihundert: 200, zweihundertfünfzig: 250, zwölf: 12, siebzehn: 17, kater: null, undzwanzig: null, hunderttausend: null };
  const falsch = Object.entries(Z).filter(([w, n]) => R.zahlVon(w) !== n).map(([w, n]) => `${w} → ${R.zahlVon(w)} (soll ${n})`);
  check(!falsch.length, 'V4 Zahlen: Ziffern und Zahlwörter', falsch.join(', '));
}
console.log(fails.length ? `${fails.length} Prüfungen nicht bestanden.` : 'Alle Prüfungen bestanden.');
process.exit(fails.length ? 1 : 0);
