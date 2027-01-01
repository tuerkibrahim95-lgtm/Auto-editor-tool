// Misst die Ansagen fürs Schneiden und für weitere Videos am Text (docs/ABNAHME.md, V1 bis V4), ohne Browser.
//   V1   Schneiden nach der Uhr („die letzten 20 Sekunden raus“) und in Bereichen („ab hier raus“ … „ab hier wieder“)
//   V2  Sätze ohne „Regie“: eindeutige werden umgesetzt und geschnitten, unklare nur vorgeschlagen, normale Sätze bleiben
//   V3  Videos und Fotos: „einblenden“ (Stimme läuft weiter), „reinschneiden“ (eigener Ton), Nummer oder das nächste, Dauer, „zurück“
//   V4  Zahlen: Ziffern und Zahlwörter bis 599
//   V12 Der Kern in den Schreibweisen einer Spracherkennung (ohne Doppelpunkt, klein, verhört, getrennt, ohne Pause, Punkt mittendrin)
//   V13 Sätze ohne „Regie“ gelten nur in einem Video, in dem auch eine Ansage mit „Regie“ vorkommt
//   V14 Bilder per Ansage: einblenden, einschneiden, groß, Dauer
//   V16 Was die Spracherkennung wirklich schreibt (Hörtest, Messlauf 64): ein Wort, das nur wie „Regie“ klingt, und „aus“ statt „raus“
//   V17 … mit natürlicher Stimme (Messlauf 68): „Regdie“, „Regis“, „Predi“; Komma statt Punkt; schließen, was offen ist
//   V18 Der Auslöser nach der Stelle statt nach der Schreibweise (Messlauf 69: „Red“, „Redie“, „Preghi“)
//   V19 Das Ende einer Ansage ohne „Danke“ und ohne lange Pause; „Regie“ auch mitten im Satz (nur mit einer ganzen Ansage aus dem Kern)
//   V20 Natürliche Formen aus dem Kern ohne „Danke“: „Bild zwei rein“, „zeig Bild zwei“, „blende Bild zwei ein“, „… ganz groß“, „… klein“,
//       „… mit Ton“, „äh“, „Bild Nr. 2“, „Regie, Bild, 2“, „das muss raus“, „Bild weg“, „weiter“ bei offenem „ab hier raus“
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
// Sätze ohne „Regie“ gelten nur in einem Video, in dem auch Regie geführt wird (V13): Eine zweite Aufnahme bringt die echte Ansage mit.
// Geprüft wird die erste Aufnahme.
const ECHT = '|| Noch eine Aufnahme hier. / Regie: mehr Kontrast. / Und Schluss.';
const satz = (s, o) => { const W = woerter(`${VOR} / ${s} / ${NACH} ${ECHT}`), F0 = R.finden(W, o || {}), n1 = W.filter(w => w.k === 't1').length, F = { ...F0, liste: F0.liste.filter(e => e.k === 't1') }; return { W, F, e: F.liste[0], ist: bild(W, F0).slice(0, n1) }; };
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
  const W = woerter(`${VOR} Jetzt wird mein Kater eingeblendet und dann erzähle ich weiter von ihm. ${NACH} ${ECHT}`), F = R.finden(W);
  check(F.liste.length === 1 && F.liste[0].art !== 'frei', 'V2 mitten im Satz weitergeredet: keine Ansage');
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

/* V12: der Kern, so wie eine Spracherkennung ihn schreibt */
{
  const KERN = [
    ['das eben raus', x => x.typ === 'raus' && x.n === 1], ['den letzten Satz raus', x => x.typ === 'raus' && x.n === 1], ['dass eben raus', x => x.typ === 'raus' && x.n === 1], ['das eben heraus', x => x.typ === 'raus' && x.n === 1],
    ['das eben rausnehmen', x => x.typ === 'raus' && x.n === 1], ['das eben raus nehmen', x => x.typ === 'raus' && x.n === 1],
    ['die letzten zehn Sekunden raus', x => x.typ === 'raus' && x.sek === 10], ['die letzten 10 Sekunden raus', x => x.typ === 'raus' && x.sek === 10], ['bitte die letzten fünf Sekunden rausschneiden', x => x.typ === 'raus' && x.sek === 5],
    ['bitte die letzten 5 Sekunden raus schneiden', x => x.typ === 'raus' && x.sek === 5], ['bitte die letzten fünf Sekunden herausschneiden', x => x.typ === 'raus' && x.sek === 5], ['die letzten zehn Sekunden. Raus', x => x.typ === 'raus' && x.sek === 10],
    ['ab hier wieder', x => x.typ === 'rein'], ['ab hier wieder rein', x => x.typ === 'rein'],
    ['nächstes Video einblenden', x => x.typ === 'video' && x.art === 'ein' && x.was === 'video'], ['das nächste Video einblenden', x => x.typ === 'video' && x.art === 'ein'], ['nächstes Video ein blenden', x => x.typ === 'video' && x.art === 'ein'],
    ['nächstes Video. Einblenden', x => x.typ === 'video' && x.art === 'ein'], ['zurück', x => x.typ === 'zurueck'],
    ['Video zwei reinschneiden', x => x.typ === 'video' && x.art === 'rein' && x.nr === 2], ['Video 2 reinschneiden', x => x.typ === 'video' && x.art === 'rein' && x.nr === 2], ['Video zwei rein schneiden', x => x.typ === 'video' && x.art === 'rein' && x.nr === 2],
    ['Bild einblenden', x => x.typ === 'video' && x.was === 'foto' && x.art === 'ein'], ['das Bild ein blenden', x => x.typ === 'video' && x.was === 'foto' && x.art === 'ein'], ['Foto zwei einblenden', x => x.typ === 'video' && x.was === 'foto' && x.nr === 2],
    ['Bild 2 zehn Sekunden einblenden', x => x.typ === 'video' && x.was === 'foto' && x.nr === 2 && x.sek === 10], ['nächstes Bild einschneiden', x => x.typ === 'video' && x.was === 'foto' && x.art === 'rein'],
    ['das Bild ein schneiden', x => x.typ === 'video' && x.was === 'foto' && x.art === 'rein'],
    ['Bild zwei', x => x.typ === 'video' && x.was === 'foto' && x.nr === 2 && !x.sek], ['Bild 2', x => x.typ === 'video' && x.was === 'foto' && x.nr === 2], ['jetzt Bild zwei', x => x.typ === 'video' && x.was === 'foto' && x.nr === 2],
    ['nächstes Bild', x => x.typ === 'video' && x.was === 'foto' && x.nr === null], ['Bild zwei zehn Sekunden', x => x.typ === 'video' && x.was === 'foto' && x.nr === 2 && x.sek === 10], ['Bild Nummer drei', x => x.typ === 'video' && x.was === 'foto' && x.nr === 3]];
  const gross = s => s[0].toUpperCase() + s.slice(1), DAVOR = 'Das war der Satz davor.', DANACH = 'Und so geht es weiter.';
  const FORMEN = [
    ['„Regie:“ mit Pausen', s => `${DAVOR} / Regie: ${s}. / ${DANACH}`], ['„Regie,“ mit Pausen', s => `${DAVOR} / Regie, ${s}. / ${DANACH}`], ['„Regie.“ als eigener Satz', s => `${DAVOR} / Regie. ${gross(s)}. / ${DANACH}`],
    ['„Regie“ ohne Zeichen', s => `${DAVOR} / Regie ${s}. / ${DANACH}`], ['ohne Pause davor', s => `${DAVOR} Regie, ${s}. / ${DANACH}`], ['ohne Pause danach', s => `${DAVOR} / Regie, ${s}. ${DANACH}`], ['ohne jede Pause', s => `${DAVOR} Regie, ${s}. ${DANACH}`],
    ['klein und ohne Punkte', s => `Das war der Satz davor / regie ${s.toLowerCase().replace('. ', ' ')} / und so geht es weiter`], ['„Regi“ (verhört)', s => `${DAVOR} / Regi, ${s}. / ${DANACH}`],
    ['„Regie!“ als Ausruf', s => `${DAVOR} / Regie! ${gross(s)}! / ${DANACH}`], ['„Okay, Regie, …“', s => `${DAVOR} / Okay, Regie, ${s}. / ${DANACH}`], ['„Regie bitte …“', s => `${DAVOR} / Regie bitte ${s.replace(/^bitte /, '')}. / ${DANACH}`]];
  let gut = 0, alle = 0; const fehl = [];
  for (const [name, form] of FORMEN) for (const [sag, pruef] of KERN) {
    const W = woerter(form(sag)), F = R.finden(W), e = F.liste[0], x = e && e.aktionen[0], rest = W.map((w, i) => (F.tot[i] ? null : w.raw)).filter(Boolean).join(' ');
    // verstanden, die Ansage ist ganz heraus (kein „Regie“, kein Rest der Ansage bleibt stehen), der Satz danach ist ganz da
    const ok = F.liste.length === 1 && e.status === 'ok' && x && pruef(x) && /so geht es weiter\.?$/i.test(rest) && !/regi|raus|blenden|schneiden|sekunden|zurück|wieder|bild|video/i.test(rest);
    alle++; if (ok) gut++; else fehl.push(`${name}: „${sag}“ → ${e ? e.status + ' ' + (e.aktionen || []).map(a => a.typ).join('+') : 'nicht gefunden'} · bleibt: ${rest}`);
  }
  check(gut === alle, `V12 der Kern in ${FORMEN.length} Schreibweisen: ${gut} von ${alle} verstanden und sauber herausgeschnitten`, fehl.slice(0, 6).join(' | '));
  // „ab hier raus“ nimmt alles danach mit: eigene Prüfung
  let ab = 0; for (const [, form] of FORMEN) { const W = woerter(form('ab hier raus')), F = R.finden(W), x = F.liste[0] && F.liste[0].aktionen[0], rest = W.map((w, i) => (F.tot[i] ? null : w.raw)).filter(Boolean).join(' '); if (F.liste.length === 1 && x && x.typ === 'raus' && x.ab && /^Das war der Satz davor\.?$/.test(rest)) ab++; }
  check(ab === FORMEN.length, `V12 „ab hier raus“ in ${FORMEN.length} Schreibweisen: alles danach ist weg, der Satz davor bleibt`, `${ab} von ${FORMEN.length}`);
  // ohne Pause weitergeredet: Die Ansage endet an ihrem Tätigkeitswort, der Satz danach bleibt ganz
  for (const [text, typ, bleibt] of [
    ['Das war der Satz davor. Dann kam der verpatzte Satz hier. regie das eben raus und so geht es weiter mit dem nächsten Gedanken.', 'raus', 'Das war der Satz davor. und so geht es weiter mit dem nächsten Gedanken.'],
    ['Das war der Satz davor. / Regie, nächstes Video einblenden und so geht es weiter mit dem nächsten Gedanken hier.', 'video', 'Das war der Satz davor. und so geht es weiter mit dem nächsten Gedanken hier.'],
    ['Das war der Satz davor. / Regie, Bild zwei einblenden hier seht ihr meinen Kater auf dem Sofa.', 'video', 'Das war der Satz davor. hier seht ihr meinen Kater auf dem Sofa.'],
    ['Das war der Satz davor. / Regie, Bild zwei und hier seht ihr meinen Kater auf dem Sofa.', 'video', 'Das war der Satz davor. und hier seht ihr meinen Kater auf dem Sofa.'],
    ['Das war der Satz davor. / Regie, nächstes Bild das ist mein Kater auf dem Sofa.', 'video', 'Das war der Satz davor. das ist mein Kater auf dem Sofa.'],
    ['Das war der Satz davor / regie nächstes video ein blenden und so geht es weiter mit dem text', 'video', 'Das war der Satz davor und so geht es weiter mit dem text'],
    ['Das war der Satz davor / regie video zwei rein schneiden und so geht es weiter mit dem text', 'video', 'Das war der Satz davor und so geht es weiter mit dem text'],
    ['Das war der Satz davor. / Regie, nächstes Bild von meinem süßen Kater einblenden. / Und weiter.', 'video', 'Das war der Satz davor. Und weiter.'],
    ['Das ist mein Kater. / Regie: nächstes Video einblenden. / Er schläft viel. / Regie: zurück und jetzt erzähle ich von etwas ganz anderem.', 'video', 'Das ist mein Kater. Er schläft viel. und jetzt erzähle ich von etwas ganz anderem.']]) {
    const W = woerter(text), F = R.finden(W), e = F.liste[0], rest = W.map((w, i) => (F.tot[i] ? null : w.raw)).filter(Boolean).join(' ');
    check(e && e.status === 'ok' && e.aktionen.length === 1 && e.aktionen[0].typ === typ && rest === bleibt, `V12 ohne Pause weitergeredet: „${text.slice(text.search(/regie/i), text.search(/regie/i) + 44)}…“ endet am Tätigkeitswort`, `${e ? e.status + ' ' + e.aktionen.map(a => a.typ).join('+') : 'nicht gefunden'} · bleibt: ${rest}`);
  }
  {
    const W = woerter('Das war der Satz davor. / Regie: ab hier raus. / Quatsch eins. Quatsch zwei. / Regie: ab hier wieder und jetzt erzähle ich weiter von meinem Kater.'), F = R.finden(W), rest = W.map((w, i) => (F.tot[i] ? null : w.raw)).filter(Boolean).join(' ');
    check(F.liste.length === 2 && F.liste[1].aktionen[0].typ === 'rein' && rest === 'Das war der Satz davor. und jetzt erzähle ich weiter von meinem Kater.', 'V12 ohne Pause weitergeredet: „Regie: ab hier wieder und jetzt …“ endet nach „wieder“', rest);
    // „weiter geht es mit …“ wird nicht mitten im Satz abgeschnitten (ganz oder gar nicht)
    const W2 = woerter('Das war der Satz davor. / Regie: weiter geht es mit dem nächsten Punkt hier. / Und dann kommt der Schluss.'), F2 = R.finden(W2), rest2 = W2.map((w, i) => (F2.tot[i] ? null : w.raw)).filter(Boolean).join(' ');
    check(!/^Das war der Satz davor\. (mit|dem|nächsten|Punkt)/.test(rest2), 'V12 kein halber Satz: „Regie: weiter geht es mit dem nächsten Punkt hier.“ wird nicht nach drei Wörtern abgeschnitten', rest2);
  }
  // ein Satz über das Schneiden ist keine Ansage, auch wenn er wie eine anfängt
  for (const text of ['Die Regie, das Video einblenden war eine gute Idee von ihr.', 'Regie, zurück in die Zukunft ist mein Lieblingsfilm.', 'Die Regie hat die letzten zehn Sekunden rausgeschnitten und das war gut so.']) {
    const W = woerter(`Das war der Satz davor. ${text} Und so geht es weiter.`), F = R.finden(W), weg = F.tot.filter(Boolean).length;
    check(weg === 0, `V12 kein Schnitt: „${text}“`, F.liste.map(e => e.status + ' ' + e.aktionen.map(a => a.typ).join('+')).join(' | '));
  }
  // „das eben raus“ nennt, wie viel das war, und warnt bei einem auffällig langen Satz (verschluckter Punkt)
  {
    const lang = Array.from({ length: 45 }, (_, i) => 'wort' + i).join(' ');
    const k = R.finden(woerter('Ein kurzer Satz davor. Der verpatzte Satz. / Regie: das eben raus. / Weiter.')).liste[0].aktionen[0], l = R.finden(woerter(`${lang} / Regie: das eben raus. / Weiter.`)).liste[0].aktionen[0];
    check(/^Den Satz davor herausgeschnitten \([^,)]+ Sekunden?\)$/.test(R.beschreiben(k)) && /ungewöhnlich lang: bitte ansehen/.test(R.beschreiben(l)), 'V12 „das eben raus“ sagt, wie lang der Satz war, und warnt bei einem auffällig langen', `${R.beschreiben(k)} · ${R.beschreiben(l)}`);
  }
}

/* V13: Sätze ohne „Regie“ nur in einem Video, in dem auch Regie geführt wird */
{
  const ohne = s => { const W = woerter(`${VOR} / ${s} / ${NACH}`), F = R.finden(W); return F.liste.length === 0 && !F.tot.some(Boolean); };
  const S = ['Jetzt wird mein Kater eingeblendet.', 'Hier bitte das zweite Video einblenden.', 'Das schneiden wir später raus.', 'Das war nichts, nochmal.', 'Die letzten zwei Sekunden bitte rausschneiden.', 'Das schneiden wir raus.', 'Das kommt raus.'];
  const durch = S.filter(s => !ohne(s));
  check(!durch.length, `V13 ohne eine einzige Ansage mit „Regie“ im Video: ${S.length} Sätze, kein Schnitt, kein Vorschlag`, durch.join(' | '));
  // eine Ansage, die du als „Keine Ansage“ markiert hast, zählt nicht; eine ausgeschaltete oder nicht verstandene zählt
  const text = `${VOR} / Jetzt wird mein Kater eingeblendet. / ${NACH} || Noch eine Aufnahme. / Regie: mehr Kontrast. / Schluss.`, W = woerter(text), F = R.finden(W), echt = F.liste.find(e => e.art !== 'frei');
  check(F.liste.length === 2 && F.liste.some(e => e.art === 'frei' && e.status === 'ok'), 'V13 mit einer Ansage mit „Regie“ irgendwo im Video gilt der Satz');
  const k = R.finden(W, { keine: new Set([echt.key]) }), a = R.finden(W, { aus: new Set([echt.key]) });
  check(k.liste.length === 1 && k.liste[0].status === 'keine' && k.tot.filter(Boolean).length === 0, 'V13 … als „Keine Ansage“ markiert: dann gilt auch der Satz nicht mehr', k.liste.map(e => e.status).join(','));
  check(a.liste.length === 2 && a.liste.some(e => e.art === 'frei' && e.status === 'ok'), 'V13 … nur ausgeschaltet: Der Satz gilt weiter', a.liste.map(e => e.status).join(','));
  const u = R.finden(woerter(`${VOR} / Jetzt wird mein Kater eingeblendet. / ${NACH} || Noch eine Aufnahme. / Regie: mach das bitte irgendwie schöner. / Schluss.`));
  check(u.liste.some(e => e.art === 'frei' && e.status === 'ok'), 'V13 … nicht verstandene Ansage mit „Regie“: Der Satz gilt (du führst Regie)', u.liste.map(e => e.status).join(','));
}

/* V14: Bilder per Ansage */
for (const [sag, art, nr, sek, gross] of [
  ['Bild einblenden', 'ein', null, null, false], ['das Bild hier einblenden', 'ein', null, null, false], ['Bild zwei einblenden', 'ein', 2, null, false], ['das zweite Foto einblenden', 'ein', 2, null, false],
  ['Bild drei zehn Sekunden einblenden', 'ein', 3, 10, false], ['nächstes Bild für zwanzig Sekunden einblenden', 'ein', null, 20, false], ['Bild einschneiden', 'rein', null, null, false], ['das nächste Foto einschneiden', 'rein', null, null, false],
  ['Bild zwei reinschneiden', 'rein', 2, null, false], ['Bild groß einblenden', 'ein', null, null, true], ['das große Bild einblenden', 'ein', null, null, true], ['Bild zwei als Vollbild einblenden', 'ein', 2, null, true], ['Foto bildfüllend einblenden', 'ein', null, null, true],
  ['Bild ein schneiden', 'rein', null, null, false], ['nächstes Bild eingeschnitten', 'rein', null, null, false]]) {
  const v = R.verstehen(sag.split(' ')).aktionen, x = v[0] || {};
  check(v.length === 1 && x.typ === 'video' && x.was === 'foto' && x.art === art && x.nr === nr && x.sek === sek && !!x.gross === gross && !x.name, `V14 verstanden: „${sag}“`, x.typ ? `${x.was}, ${x.art}, Nummer ${x.nr}, ${x.sek} s, groß ${!!x.gross}, „${x.name}“` : 'nicht verstanden');
}
// „Bild so und so“: die kurze Form mit Nummer geht immer, mit Namen nur, wenn ein geladenes Bild so heißt
{
  const NAMEN = ['kater', 'strand_sommer', 'img_2041'], v = (sag, namen) => R.verstehen(sag.split(' '), { namen }).aktionen;
  for (const [sag, name, sek] of [['Bild Kater', 'Kater', null], ['jetzt Bild Kater', 'Kater', null], ['Bild vom Strand', 'Strand', null], ['Foto Strand', 'Strand', null], ['jetzt kommt das Bild vom Kater', 'Kater', null], ['Bild Kater zehn Sekunden', 'Kater', 10], ['jetzt Bild Strand groß', 'Strand', null]]) {
    const a = v(sag, NAMEN), x = a[0] || {};
    check(a.length === 1 && x.typ === 'video' && x.was === 'foto' && x.name === name && x.sek === sek && x.nr === null, `V14 „${sag}“ mit einem geladenen Bild dieses Namens`, x.typ ? `${x.was}, „${x.name}“, ${x.sek} s` : 'nicht verstanden');
  }
  for (const [sag, namen] of [['Bild Kater', ['garten']], ['Bild Kater', undefined], ['Bild schärfer', NAMEN], ['Bild ist schön geworden', NAMEN], ['Bild für Bild geplant', NAMEN]]) {
    const a = v(sag, namen); check(!a.some(x => x.typ === 'video'), `V14 keine Einblendung: „${sag}“${namen ? ' (kein Bild heißt so)' : ' (ohne geladene Bilder)'}`, a.map(x => x.typ).join(', '));
  }
  { const a = v('Bild heller', ['heller']); check(a.length === 1 && a[0].typ === 'look', 'V14 ein Wort aus den Regeln gewinnt gegen einen Dateinamen: „Bild heller“ bleibt die Farbe'); }
  const text = 'Das ist mein Kater. / Regie: jetzt Bild Kater. / Er schläft den ganzen Tag.', mit = R.finden(woerter(text), { namen: NAMEN }), ohne = R.finden(woerter(text), {});
  check(mit.liste.length === 1 && mit.liste[0].status === 'ok' && mit.liste[0].aktionen[0].typ === 'video' && bild(woerter(text), mit) === '....AAAA.....', 'V14 „Regie: jetzt Bild Kater.“ im Video: verstanden und herausgeschnitten', bild(woerter(text), mit));
  check(!ohne.liste.some(e => e.aktionen.some(x => x.typ === 'video')), 'V14 … ohne ein Bild dieses Namens: keine Einblendung', ohne.liste.map(e => e.status).join(','));
}
// ein Wort wie „groß“ ändert nichts an Ansagen, die kein Bild meinen
for (const [sag] of [['Untertitel größer'], ['Bild heller'], ['ganz nah'], ['großer Zoom']]) { const v = R.verstehen(sag.split(' ')).aktionen; check(v.length >= 1 && v[0].typ !== 'video', `V14 keine Einblendung: „${sag}“`, v.map(x => x.typ).join(', ')); }

/* V16: was die Spracherkennung wirklich schreibt (Hörtest, Messlauf 64) */
{
  const lauf = text => { const W = woerter(text), F = R.finden(W); return { F, e: F.liste[0], weg: W.map((w, i) => (F.tot[i] ? w.raw : null)).filter(Boolean).join(' '), rest: W.map((w, i) => (F.tot[i] ? null : w.raw)).filter(Boolean).join(' ') }; };
  // ein Wort, das wie „Regie“ klingt, deutlich abgesetzt, dahinter eine ganze Ansage aus dem Kern
  for (const [sag, typ] of [['Egi, Bild 2.', 'video'], ['Engie, die letzten 10 Sekunden aus.', 'raus'], ['Beggy, nächstes Video einblenden.', 'video'], ['Reggie, das eben raus.', 'raus'], ['Reschi, die letzten fünf Sekunden raus.', 'raus'],
    ['Engie, ab hier wieder.', 'rein'], ['Regi, Video zwei reinschneiden.', 'video'], ['Egi: nächstes Bild.', 'video'], ['Okay, Egi, Bild zwei.', 'video'], ['Reji, den letzten Satz raus.', 'raus']]) {
    const r = lauf(`Das war der Satz davor. / ${sag} / Und so geht es weiter.`), x = r.e && r.e.aktionen[0];
    check(r.F.liste.length === 1 && r.e.status === 'ok' && x && x.typ === typ && /geht es weiter\.$/.test(r.rest) && !/Egi|Engie|Beggy|Reggie|Reschi|Regi|Reji|Bild|Video|Sekunden/.test(r.rest), `V16 klingt wie „Regie“, dahinter der Kern: „${sag}“`, `${r.e ? r.e.status + ' ' + r.e.aktionen.map(a => a.typ).join('+') : 'nicht gefunden'} · bleibt: ${r.rest}`);
  }
  // „zurück“ allein gilt so nur, solange eine Einblendung läuft
  { const mit = lauf('Das ist mein Beet. / Regie: nächstes Video einblenden. / Hier seht ihr es von oben. / Beggy, zurück. / Und weiter im Text.'), ohne = lauf('Das ist mein Beet. / Hier seht ihr es von oben. / Beggy, zurück. / Und weiter im Text.');
    check(mit.F.liste.length === 2 && mit.F.liste[1].aktionen[0].typ === 'zurueck' && !/Beggy|zurück/.test(mit.rest), 'V16 „Beggy, zurück.“ beendet eine laufende Einblendung', mit.rest);
    check(!ohne.F.liste.length && !ohne.weg, 'V16 „Beggy, zurück.“ ohne laufende Einblendung: nichts', ohne.weg); }
  // … aber nichts anderes: kein Kern dahinter, nicht abgesetzt, weitergeredet, oder das Wort klingt nicht so
  for (const text of ['Egi, mehr Kontrast.', 'Egi, näher ran.', 'Peggy, komm mal bitte her.', 'Egi, Bild zwei ist wirklich schön geworden.', 'Beggy Bild zwei',
    'Regen, Bild zwei.', 'Serie, Bild zwei.', 'Eddie, Bild zwei.', 'Steffi, nächstes Video einblenden.', 'Regel, die letzten zehn Sekunden raus.', 'Reise, ab hier raus.', 'Energie, das eben raus.', 'Egi, Text: Bild zwei.']) {
    const r = lauf(`Das war der Satz davor. / ${text} / Und so geht es weiter.`);
    check(!r.weg && !r.F.liste.some(e => e.status === 'ok'), `V16 keine Ansage: „${text}“`, `weg: ${r.weg} · ${r.F.liste.map(e => e.status).join(',')}`);
  }
  // „aus“ statt „raus“: nur, wenn die Ansage sonst nichts enthält
  for (const [sag, pruef] of [['das eben aus', x => x.typ === 'raus' && x.n === 1], ['den letzten Satz aus', x => x.typ === 'raus' && x.n === 1], ['ab hier aus', x => x.typ === 'raus' && x.ab], ['die letzten zehn Sekunden aus', x => x.typ === 'raus' && x.sek === 10],
    ['die letzten 10 Sekunden bitte aus', x => x.typ === 'raus' && x.sek === 10], ['Untertitel aus', x => x.typ === 'untertitel'], ['ab hier Untertitel aus', x => x.typ === 'untertitel'], ['Musik aus', x => x.typ === 'musik']]) {
    const v = R.verstehen(sag.split(' ')).aktionen; check(v.length === 1 && pruef(v[0]), `V16 „aus“: „${sag}“ → ${v.map(x => x.typ).join(', ') || 'nichts'}`);
  }
  // die echten Sätze aus dem Messlauf, im Zusammenhang
  { const r = lauf('Das hier war ein schlimmer Versprecher. / Egi, das eben aus. / Im Sommer wachsen hier Tomaten.');
    check(r.rest === 'Im Sommer wachsen hier Tomaten.', 'V16 „Egi, das eben aus.“ (so gehört im Messlauf 64): Der Satz davor und die Ansage sind heraus', r.rest); }
  // V13 gilt weiter: Eine Ansage, die nur wie „Regie“ klingt und umgesetzt ist, zählt als geführte Regie
  { const r = lauf('Ein Satz hier vorne. / Jetzt wird mein Kater eingeblendet. / Noch ein Satz. || Zweite Aufnahme. / Egi, Bild 2. / Schluss.');
    check(r.F.liste.length === 2 && r.F.liste.every(e => e.status === 'ok'), 'V16 … und macht Sätze ohne „Regie“ im selben Video gültig (V13)', r.F.liste.map(e => e.status).join(',')); }
}

/* V17: was die Spracherkennung bei einer natürlichen Stimme schreibt (Hörtest, Messlauf 68) */
{
  // „//“ ist eine kurze Pause von 0,6 s (unter der Grenze von 0,7 s, an der eine Ansage sonst endet)
  const W2 = text => { const out = []; let t = 0, gap = 9, n = 0; for (const raw of text.split(/\s+/).filter(Boolean)) { if (raw === '/') { gap = 0.8; continue; } if (raw === '//') { gap = 0.6; continue; } const d = 0.08 + raw.length * 0.045, w = { raw, gap, k: 't1', asset: 'a1', s: t + gap, e: t + gap + d, w: { i: 'w' + n } }; t = w.e; out.push(w); n++; gap = /[.!?…:]$/.test(raw) ? 0.35 : /,$/.test(raw) ? 0.2 : 0.08; } return out; };
  const lauf = text => { const W = W2(text), F = R.finden(W); return { F, weg: W.map((w, i) => (F.tot[i] ? w.raw : null)).filter(Boolean).join(' '), rest: W.map((w, i) => (F.tot[i] ? null : w.raw)).filter(Boolean).join(' '), typ: F.liste.map(e => e.status + ' ' + e.aktionen.map(a => a.typ).join('+')).join(' | ') }; };
  // so geschrieben im Messlauf 68: der Auslöser
  for (const [sag, typ, bleibt] of [['Regdie, das eben raus.', 'raus', 'Und so geht es weiter.'], ['Regis, nächstes Video einblenden.', 'video', 'Der Satz davor. Und so geht es weiter.'], ['Predi, Bild 2', 'video', 'Der Satz davor. Und so geht es weiter.'],
    ['Regis, bitte die letzten 5 Sekunden raus schneiden,', 'raus', 'Und so geht es weiter.'], ['Regis, zehn Sekunden raus.', 'raus', 'Und so geht es weiter.'], ['Resi, Bild zwei.', 'video', 'Der Satz davor. Und so geht es weiter.'], ['Régie, das eben raus.', 'raus', 'Und so geht es weiter.']]) {
    const r = lauf(`Der Satz davor. / ${sag} / Und so geht es weiter.`), x = r.F.liste[0] && r.F.liste[0].aktionen[0];
    check(r.F.liste.length === 1 && r.F.liste[0].status === 'ok' && x.typ === typ && r.rest === bleibt, `V17 so geschrieben: „${sag}“`, `${r.typ} · bleibt: ${r.rest}`);
  }
  // Komma statt Punkt, ohne Pause weiter: Die Ansage endet an der Nummer oder am Tätigkeitswort
  for (const [text, bleibt] of [['Der Satz davor. / Predi, Bild 2 und das ist mein Kater der am liebsten im Beet liegt.', 'Der Satz davor. und das ist mein Kater der am liebsten im Beet liegt.'],
    ['Der Satz davor. / Engie, Bild 2 und dann erzähle ich einfach weiter davon.', 'Der Satz davor. und dann erzähle ich einfach weiter davon.'],
    ['Der Satz davor. / Regis, nächstes Video einblenden und hier seht ihr das ganze Beet von oben.', 'Der Satz davor. und hier seht ihr das ganze Beet von oben.']]) {
    const r = lauf(text); check(r.F.liste.length === 1 && r.F.liste[0].status === 'ok' && r.F.liste[0].aktionen[0].typ === 'video' && r.rest === bleibt, `V17 ohne Pause weiter: „${text.slice(17, 60)}…“`, `${r.typ} · bleibt: ${r.rest}`);
  }
  // „ab hier wieder“ schließt, was offen ist: auch mit Komma und nur 0,6 s Pause (so im Messlauf 68; vorher fehlte der Rest der Aufnahme)
  { const r = lauf('Der Satz davor. // Reggie, ab hier raus, // das hier soll niemand sehen. // Reggie, ab hier wieder, // ge gossen wird bei mir immer am abend // und noch ein Satz der bleiben soll.');
    check(r.F.liste.length === 2 && r.F.liste[1].aktionen[0].typ === 'rein' && r.rest === 'Der Satz davor. ge gossen wird bei mir immer am abend und noch ein Satz der bleiben soll.', 'V17 „Reggie, ab hier wieder, ge gossen wird …“: Das „wieder“ wird erkannt, der Rest der Aufnahme bleibt', `${r.typ} · bleibt: ${r.rest}`); }
  // … auch wenn die Spracherkennung den Auslöser ganz verschluckt
  { const r = lauf('Der Satz davor. / Regie: ab hier raus. / Das soll niemand sehen. / Ab hier wieder. / Und so geht es weiter.'), o = lauf('Der Satz davor. / Ab hier wieder. / Und so geht es weiter. / Regie: mehr Kontrast. / Schluss.');
    check(r.F.liste.length === 2 && r.F.liste[1].aktionen[0].typ === 'rein' && r.rest === 'Der Satz davor. Und so geht es weiter.', 'V17 „Ab hier wieder.“ ohne Auslöser, solange ein „ab hier raus“ offen ist: schließt', `${r.typ} · bleibt: ${r.rest}`);
    check(!o.F.liste.some(e => e.aktionen.some(x => x.typ === 'rein')) && /Ab hier wieder\./.test(o.rest), 'V17 „Ab hier wieder.“ ohne Auslöser und ohne offenes „ab hier raus“: nichts', `${o.typ} · bleibt: ${o.rest}`); }
  { const r = lauf('Das ist mein Beet. / Regie: nächstes Video einblenden. / Hier seht ihr es von oben. / Zurück. / Und weiter im Text.'), o = lauf('Das ist mein Beet. / Hier seht ihr es von oben. / Zurück. / Und weiter im Text. / Regie: mehr Kontrast. / Schluss.'), z = lauf('Das ist mein Beet. / Regie: nächstes Video einblenden. / Hier seht ihr es von oben. / Zurück zum Thema, denn darum geht es. / Und weiter.');
    check(r.F.liste.length === 2 && r.F.liste[1].aktionen[0].typ === 'zurueck' && !/Zurück/.test(r.rest), 'V17 „Zurück.“ als ganzer Satz ohne Auslöser, solange eine Einblendung läuft: beendet sie', `${r.typ} · bleibt: ${r.rest}`);
    check(!o.F.liste.some(e => e.aktionen.some(x => x.typ === 'zurueck')) && /Zurück\./.test(o.rest), 'V17 „Zurück.“ ohne laufende Einblendung: nichts', o.typ);
    check(z.F.liste.length === 1 && /Zurück zum Thema/.test(z.rest), 'V17 „Zurück zum Thema, …“ ist ein Satz, auch während eine Einblendung läuft', `${z.typ} · bleibt: ${z.rest}`); }
  // Sekunden ohne „letzten“; „die nächsten“ ist etwas anderes
  for (const [sag, sek] of [['zehn Sekunden raus', 10], ['10 Sekunden raus', 10], ['bitte fünf Sekunden rausschneiden', 5], ['zehn Sekunden aus', 10]]) { const v = R.verstehen(sag.split(' ')).aktionen; check(v.length === 1 && v[0].typ === 'raus' && v[0].sek === sek, `V17 „${sag}“ → die ${sek} Sekunden davor`, v.map(x => x.typ + ' ' + x.sek).join(', ')); }
  { const v = R.verstehen('die nächsten zehn Sekunden raus'.split(' ')).aktionen; check(!v.some(x => x.typ === 'raus' && x.sek), 'V17 „die nächsten zehn Sekunden raus“ schneidet nichts davor heraus', v.map(x => x.typ).join(', ')); }
  // das Wortende verschluckt
  { const r = lauf('Der Satz davor. / Jetzt wird mein Kater eingeblend. / Er schläft den ganzen Tag. / Regie: mehr Kontrast. / Schluss.'); check(r.F.liste.length === 2 && r.F.liste[0].art === 'frei' && r.F.liste[0].status === 'ok' && r.F.liste[0].aktionen[0].typ === 'video', 'V17 „Jetzt wird mein Kater eingeblend.“ (Wortende verschluckt): verstanden', r.typ); }
  // … und nichts anderes: kein Kern dahinter, ein Satz darüber, oder das Wort klingt nicht so
  for (const text of ['Resi, komm mal bitte her.', 'Freddy, das war wirklich super.', 'Predi, Bild 2 ist wirklich das schönste.', 'Regis, mehr Kontrast.', 'Rede, Bild zwei.', 'Teddy, Bild zwei.', 'Rita, Bild zwei.', 'Heidi, das eben raus.', 'Rettich, Bild zwei.', 'Regen, zehn Sekunden raus.']) {
    const r = lauf(`Der Satz davor. / ${text} / Und so geht es weiter.`); check(!r.weg && !r.F.liste.some(e => e.status === 'ok'), `V17 keine Ansage: „${text}“`, `weg: ${r.weg} · ${r.typ}`);
  }
}

/* V18: der Auslöser nach der Stelle (Hörtest, Messlauf 69) */
{
  const W2 = text => { const out = []; let t = 0, gap = 9, n = 0; for (const raw of text.split(/\s+/).filter(Boolean)) { if (raw === '/') { gap = 0.8; continue; } if (raw === '//') { gap = 0.6; continue; } const d = 0.08 + raw.length * 0.045, w = { raw, gap, k: 't1', asset: 'a1', s: t + gap, e: t + gap + d, w: { i: 'w' + n } }; t = w.e; out.push(w); n++; gap = /[.!?…:]$/.test(raw) ? 0.35 : /,$/.test(raw) ? 0.2 : 0.08; } return out; };
  const lauf = text => { const W = W2(text), F = R.finden(W); return { F, weg: W.map((w, i) => (F.tot[i] ? w.raw : null)).filter(Boolean).join(' '), rest: W.map((w, i) => (F.tot[i] ? null : w.raw)).filter(Boolean).join(' '), typ: F.liste.map(e => e.status + ' ' + e.aktionen.map(a => a.typ).join('+')).join(' | ') }; };
  // irgendein Wort mit „Re…“ oder „Pre…“, abgesetzt, vor einer ganzen Ansage zum Schneiden oder mit Tätigkeitswort
  for (const [sag, typ, bleibt] of [['Preghi, bitte die letzten 5 Sekunden rausschneiden.', 'raus', 'Und so geht es weiter.'], ['Preghi, nächstes Video einblenden.', 'video', 'Der Satz davor. Und so geht es weiter.'], ['Red, das eben raus.', 'raus', 'Und so geht es weiter.'],
    ['Reni, das eben raus.', 'raus', 'Und so geht es weiter.'], ['Rexi: die letzten zehn Sekunden raus.', 'raus', 'Und so geht es weiter.'], ['Retsche, Video zwei reinschneiden.', 'video', 'Der Satz davor. Und so geht es weiter.'], ['Preghi, Bild 2.', 'video', 'Der Satz davor. Und so geht es weiter.'],
    ['Redie, Bild zwei einblenden.', 'video', 'Der Satz davor. Und so geht es weiter.']]) {
    const r = lauf(`Der Satz davor. / ${sag} / Und so geht es weiter.`), x = r.F.liste[0] && r.F.liste[0].aktionen[0];
    check(r.F.liste.length === 1 && r.F.liste[0].status === 'ok' && x.typ === typ && r.rest === bleibt, `V18 nach der Stelle: „${sag}“`, `${r.typ} · bleibt: ${r.rest}`);
  }
  // der Ablauf aus Aufnahme D im Messlauf 69: „Red, ab hier raus,“ … „Redie, ab hier wieder, ge gossen wird …“ (0,6 s Pausen, Kommas)
  { const r = lauf('Der Satz davor. // Red, ab hier raus, // das hier soll niemand sehen. // Redie, ab hier wieder, // ge gossen wird bei mir immer am abend // und noch ein Satz der bleiben soll.');
    check(r.F.liste.length === 2 && r.F.liste[0].aktionen[0].ab && r.F.liste[1].aktionen[0].typ === 'rein' && r.rest === 'Der Satz davor. ge gossen wird bei mir immer am abend und noch ein Satz der bleiben soll.', 'V18 „Red, ab hier raus,“ … „Redie, ab hier wieder, ge gossen …“: beide erkannt, der Rest bleibt', `${r.typ} · bleibt: ${r.rest}`); }
  { const r = lauf('Das ist mein Beet. / Preghi, nächstes Video einblenden. / Hier seht ihr es von oben. / Preghi, zurück. / Und weiter im Text.');
    check(r.F.liste.length === 2 && r.F.liste[1].aktionen[0].typ === 'zurueck' && r.rest === 'Das ist mein Beet. Hier seht ihr es von oben. Und weiter im Text.', 'V18 „Preghi, zurück.“ beendet die Einblendung von „Preghi, nächstes Video einblenden.“', `${r.typ} · bleibt: ${r.rest}`); }
  // „ab hier wieder“ ohne Pause weiter, auch wenn das „ab hier raus“ davor nicht erkannt wurde: Die Ansage bleibt nicht hörbar stehen
  { const r = lauf('Der Satz davor. // Redie, ab hier wieder, // ge gossen wird bei mir immer am abend.');
    check(r.F.liste.length === 1 && r.rest === 'Der Satz davor. ge gossen wird bei mir immer am abend.', 'V18 „Redie, ab hier wieder, ge gossen …“ ohne offenes „ab hier raus“: Die Ansage ist heraus, sonst nichts', `${r.typ} · bleibt: ${r.rest}`); }
  // „ab hier wieder“ vor einer anderen Ansage bleibt diese Ansage (in der Revision gefunden: Mit Komma wurde daraus ein „wieder rein“
  // und „mehr Kontrast.“ blieb hörbar; mit Doppelpunkt war das schon seit der Kern-Runde so)
  for (const [sag, typ] of [['Regie, ab hier wieder mehr Kontrast.', 'look'], ['Regie: ab hier wieder mehr Kontrast.', 'look'], ['Regie, ab hier wieder ohne Untertitel.', 'untertitel'], ['Regie, ab hier wieder näher ran.', 'zoom'], ['Regie: ab hier wieder in Farbe.', 'look']]) {
    const r = lauf(`Der Satz davor. / ${sag} / Und so geht es weiter.`), x = r.F.liste[0] && r.F.liste[0].aktionen[0];
    check(r.F.liste.length === 1 && x && x.typ === typ && r.rest === 'Der Satz davor. Und so geht es weiter.', `V18 „${sag}“ bleibt, was es ist, und nichts davon bleibt hörbar`, `${r.typ} · bleibt: ${r.rest}`);
  }
  { const r = lauf('Der Satz davor. / Regie, ab hier wieder mit Musik. / Und so geht es weiter.'); check(!/^Der Satz davor\. (mit|Musik)/.test(r.rest), 'V18 „Regie, ab hier wieder mit Musik.“: kein halber Rest („mit Musik.“) bleibt hörbar', `${r.typ} · bleibt: ${r.rest}`); }
  // … und nichts anderes: die kurze Form ohne Tätigkeitswort, gängige Wörter, kein Kern, ein Satz darüber, andere Anfänge
  for (const text of ['Red, Bild 2.', 'Renate, Bild zwei.', 'Rechts, nächstes Video einblenden.', 'Rechts: Bild zwei.', 'Rede, das eben raus.', 'Rest, ab hier raus.', 'Preis, die letzten zehn Sekunden raus.', 'Regisseur, das eben raus.', 'Retro, mehr Kontrast.',
    'Renate, komm mal bitte her.', 'Reni, das eben raus war wirklich knapp.', 'Frei, das eben raus.', 'Drei, zwei, eins, ab hier raus.', 'Reden wir über das Video, das eben raus kam.', 'Radio, das eben raus.', 'Rudi, das eben raus.']) {
    const r = lauf(`Der Satz davor. / ${text} / Und so geht es weiter.`); check(!r.weg && !r.F.liste.some(e => e.status === 'ok'), `V18 keine Ansage: „${text}“`, `weg: ${r.weg} · ${r.typ}`);
  }
}

/* V19: Das Ende einer Ansage ohne „Danke“ und ohne lange Pause (Ibo, 17. Dezember 2026: „Ich wusste bloß nicht, dass ich am
   Ende Danke sagen muss.“). Bis 2.0.81 endete eine Ansage nur an einem Punkt oder an einer Pause ab 0,7 s; „Danke.“ brachte den
   Punkt mit. Jetzt endet sie an ihrem Befehl: „Regie, Bild zwei und das ist mein Kater“ */
{
  // Text → Wörter: „/“ Pause 0,8 s, „~“ kurze Pause 0,3 s; nach Satzzeichen 0,35 s, Komma 0,2 s, sonst 0,08 s.
  // laerm: Die Pausenerkennung versagt (lauter Raum), jede Pause zählt höchstens 0,12 s
  const woerter19 = (text, laerm) => {
    const out = []; let t = 0, gap = 9, n = 0;
    for (const raw of text.split(/\s+/).filter(Boolean)) {
      if (raw === '/') { gap = 0.8; continue; } if (raw === '~') { gap = 0.3; continue; }
      const g = laerm && n ? Math.min(gap, 0.12) : gap, d = 0.08 + raw.length * 0.045, w = { raw, gap: g, k: 't1', asset: 'a1', s: t + g, e: t + g + d, w: { i: 'w' + n } };
      t = w.e; out.push(w); n++; gap = /[.!?…:]$/.test(raw) ? 0.35 : /,$/.test(raw) ? 0.2 : 0.08;
    }
    return out;
  };
  // Jede Ansage aus dem Kern × Ende (Punkt, Komma, nichts, „danke.“, „. Danke.“, „danke“) × Pause danach (lang, kurz, keine) × Lärm
  // × Zeichen vor „Regie“ (Punkt, Komma, nichts und keine Pause) × Schreibweise von „Regie“ × 22 Sätze danach (auch solche, die
  // wie ein Teil der Ansage anfangen: „Zehn Minuten später …“, „Bitte abonniert …“, „Groß ist …“, „Raus geht es …“)
  const FOLGE = ['So, weiter geht es mit dem Garten.', 'Und das ist mein Kater.', 'Hier seht ihr das ganze Beet.', 'Die Tomaten brauchen viel Sonne.', 'Zehn Minuten später war alles fertig.',
    'Bitte abonniert meinen Kanal.', 'Lange hat es nicht gedauert.', 'Für mich ist das wichtig.', 'Als nächstes kommen die Bohnen.', 'Ein Bild sagt mehr als tausend Worte.', 'Das Video dazu kommt morgen.',
    'Groß ist der Garten nicht.', 'Raus geht es in den Garten.', 'Ich erzähle euch jetzt etwas über meinen Kater.', 'Jetzt wird es spannend.', 'Weiter geht es mit den Bohnen.', 'Zurück zum Garten, denn darum geht es heute.',
    'Okay, das war es für heute.', 'Zwei Wochen später sah das so aus.', 'Danach gießen wir alles.', 'Mein Kater liegt gern im Beet.', 'Wieder ein schöner Tag im Garten.'];
  const VOR = 'Hallo zusammen, heute zeige ich euch meinen Garten. Das hier war ein ganz schlimmer Versprecher.';
  const KERN = [
    ['das eben raus', a => a.typ === 'raus' && !a.sek && !a.ab], ['den letzten Satz raus', a => a.typ === 'raus' && !a.sek && !a.ab],
    ['die letzten zehn Sekunden raus', a => a.typ === 'raus' && a.sek === 10], ['bitte die letzten fünf Sekunden rausschneiden', a => a.typ === 'raus' && a.sek === 5],
    ['ab hier raus', a => a.typ === 'raus' && a.ab, null, true], ['ab hier wieder', a => a.typ === 'rein', 'Das bleibt drin. / Regie: ab hier raus. / Das soll weg, ich suche meinen Zettel'],
    ['nächstes Video einblenden', a => a.typ === 'video' && a.art === 'ein' && a.was === 'video' && !a.nr], ['Video zwei reinschneiden', a => a.typ === 'video' && a.art === 'rein' && a.nr === 2],
    ['Bild zwei', a => a.typ === 'video' && a.was === 'foto' && a.nr === 2 && !a.sek && !a.gross], ['nächstes Bild', a => a.typ === 'video' && a.was === 'foto' && !a.nr],
    ['Bild zwei zehn Sekunden', a => a.typ === 'video' && a.was === 'foto' && a.nr === 2 && a.sek === 10], ['Bild zwei groß', a => a.typ === 'video' && a.was === 'foto' && a.nr === 2 && a.gross],
    ['Bild zwei einblenden', a => a.typ === 'video' && a.was === 'foto' && a.nr === 2 && a.art === 'ein'], ['zurück', a => a.typ === 'zurueck', 'Hallo zusammen. / Regie: nächstes Video einblenden. / Hier seht ihr das Beet von oben']
  ];
  const ENDEN = { 'Punkt': c => c + '.', 'Komma': c => c + ',', 'nichts': c => c, ', danke.': c => c + ', danke.', '. Danke.': c => c + '. Danke.', ' danke': c => c + ' danke' };
  const bild19 = (W, F) => W.map((w, i) => (!F.tot[i] ? '.' : F.tot[i].kind === 'ansage' ? 'A' : 'x')).join('');
  // Ergebnis je Fall: Die ganze Ansage ist heraus, der Satz danach bleibt ganz (bei „ab hier raus“ fliegt er mit raus), umgesetzt wird das Richtige
  const fall = (cmd, will, vorspann, folgeWeg, text, nF, ansage, laerm) => {
    const W = woerter19(text, laerm), F = R.finden(W, {}), b = bild19(W, F), iA = W.length - nF - ansage, e = F.liste[F.liste.length - 1], x = e && e.aktionen[0];
    return b.slice(-nF) === (folgeWeg ? 'x' : '.').repeat(nF) && b.slice(iA, iA + ansage) === 'A'.repeat(ansage) && x && will(x) && e.status === 'ok' && e.a === iA ? null : `${text.replace(/ [/~] /g, ' ')} → ${b.slice(iA)}`;
  };
  const zahl = { ohne: [0, 0], mit: [0, 0] }, beispiele = [];
  for (const [cmd, will, vorspann, folgeWeg] of KERN) for (const [en, ende] of Object.entries(ENDEN)) for (const vz of ['.', ',', '']) for (const rz of ['Regie,', 'Regie:', 'Regie'])
    for (const p of ['/', '~', '']) for (const laerm of [false, true]) for (const f of FOLGE) {
      const vor = (vorspann || VOR).replace(/[.,]$/, '') + vz, text = `${vor} ${laerm || vz === '' ? '' : '/'} ${rz} ${ende(cmd)} ${p} ${f}`;
      const fehler = fall(cmd, will, vorspann, folgeWeg, text, f.split(' ').length, ende(cmd).split(' ').length + 1, laerm), z = /danke/i.test(en) ? zahl.mit : zahl.ohne;
      z[0]++; if (fehler) { z[1]++; if (beispiele.length < 4) beispiele.push(fehler); }
    }
  check(!zahl.ohne[1], `V19 ohne „Danke“: Jede Ansage aus dem Kern endet an ihrem Befehl, auch ohne Punkt und ohne Pause, in jeder Schreibweise (${zahl.ohne[0]} Fälle, ${zahl.ohne[1]} falsch)`, beispiele.join(' | '));
  check(!zahl.mit[1], `V19 mit „Danke“ (auch ohne Punkt): das „Danke“ ist mit heraus, alles andere wie ohne (${zahl.mit[0]} Fälle, ${zahl.mit[1]} falsch)`, beispiele.join(' | '));
  // Gegenprobe mit anderen Sätzen danach und anderen Formen derselben Ansagen (nicht zum Einstellen der Regeln benutzt)
  const FOLGE2 = ['Zwei Dinge sind mir dabei wichtig.', 'Drei Tipps habe ich noch für euch.', 'Bild für Bild entsteht so ein Film.', 'Erstens braucht ihr gute Erde.', 'Hundert Prozent Bio, versprochen.',
    'Danke an alle, die zuschauen.', 'Bitte schön, so sieht das aus.', 'Für heute reicht das.', 'Als Kind war ich oft im Garten.', 'Lang lebe der Kompost.', 'Groß werden die Pflanzen erst im Juli.',
    'Einblenden kann man das auch später noch.', 'Video Nummer drei kommt nächste Woche.', 'Fünf Sekunden später regnet es.', 'Weg mit dem Unkraut, sage ich immer.', 'Zurück im Haus koche ich Tee.',
    'Nächste Woche zeige ich euch den Teich.', 'Wie ihr seht, wächst alles prima.', 'Man sieht hier die Wurzeln.', 'Super, jetzt wird gegossen.', 'Kurz noch zur Erde.', 'Mal schauen, was daraus wird.',
    'Viel Spaß beim Nachmachen.', 'Ehrlich gesagt war das harte Arbeit.', 'Morgen geht es weiter.', 'Schön, dass ihr dabei seid.', 'Achtet auf die Schnecken.', 'Von hier aus sieht man alles.'];
  const KERN2 = [
    ['Bild Nummer drei', a => a.typ === 'video' && a.was === 'foto' && a.nr === 3], ['drittes Bild', a => a.typ === 'video' && a.was === 'foto' && a.nr === 3],
    ['Bild drei bitte', a => a.typ === 'video' && a.was === 'foto' && a.nr === 3], ['nächstes Video bitte einblenden', a => a.typ === 'video' && a.was === 'video' && a.art === 'ein'],
    ['Video eins zehn Sekunden einblenden', a => a.typ === 'video' && a.nr === 1 && a.sek === 10 && a.art === 'ein'], ['Video zwei für fünf Sekunden reinschneiden', a => a.typ === 'video' && a.nr === 2 && a.sek === 5 && a.art === 'rein'],
    ['die letzten zwei Sätze raus', a => a.typ === 'raus' && a.n === 2], ['das bitte rausschneiden', a => a.typ === 'raus'], ['den Satz davor löschen', a => a.typ === 'raus'],
    ['ab jetzt bitte kürzen', a => a.typ === 'raus' && a.ab, null, true], ['Bild eins als Vollbild', a => a.typ === 'video' && a.nr === 1 && a.gross], ['zwanzig Sekunden raus', a => a.typ === 'raus' && a.sek === 20]
  ];
  const VOR2 = 'Hallo, ich bin wieder im Garten. Das war jetzt leider ein Versprecher.'; let n2 = 0; const f2 = [];
  for (const [cmd, will, , folgeWeg] of KERN2) for (const [en, ende] of Object.entries(ENDEN)) if (en !== '. Danke.') for (const vz of ['.', '']) for (const laerm of [false, true]) for (const f of FOLGE2) {
    const text = `${VOR2.replace(/\.$/, '')}${vz} ${vz && !laerm ? '/' : ''} Regie, ${ende(cmd)} ${laerm ? '' : '~'} ${f}`;
    n2++; const fehler = fall(cmd, will, null, folgeWeg, text, f.split(' ').length, ende(cmd).split(' ').length + 1, laerm); if (fehler) f2.push(fehler);
  }
  check(!f2.length, `V19 Gegenprobe mit anderen Sätzen und Formen: ${n2} Fälle, ${f2.length} falsch`, f2.slice(0, 4).join(' | '));
  // Ein kurzer Satz direkt danach, der die Ansage nur ergänzt, gehört dazu; ein gewöhnlicher Satz nicht
  for (const [text, muster, name] of [
    ['Hallo. / Regie, Bild 2. 10 Sekunden. Und das ist mein Kater.', '.AAAAA.....', '„Regie, Bild 2. 10 Sekunden.“ (Punkt mitten in der Ansage)'],
    ['Hallo. / Regie, Bild zwei. Groß. Und das ist mein Kater.', '.AAAA.....', '„Regie, Bild zwei. Groß.“'],
    ['Hallo. / Regie, Bild zwei. Zehn Sekunden. Groß. Und das ist er.', '.AAAAAA....', '„Regie, Bild zwei. Zehn Sekunden. Groß.“'],
    ['Hallo. / Regie, Bild zwei. Zehn Sekunden später war alles fertig.', '.AAA......', '„… Bild zwei. Zehn Sekunden später war alles fertig.“ bleibt ein Satz'],
    ['Hallo. / Regie, Bild zwei. Groß ist der Garten nicht.', '.AAA.....', '„… Bild zwei. Groß ist der Garten nicht.“ bleibt ein Satz'],
    ['Hallo. / Regie, Bild zwei, danke an alle, die zuschauen.', '.AAA.....', '„danke an alle“ bleibt'],
    ['Das war falsch. / Regie, das eben raus, bitte abonniert meinen Kanal.', 'xxxAAAA....', '„bitte abonniert …“ bleibt'],
    ['Hallo. / Regie, Bild zwei danke schön und das ist mein Kater.', '.AAAAA.....', '„danke schön“ ist mit heraus']
  ]) { const W = woerter19(text), F = R.finden(W, {}), ist = bild19(W, F); check(ist === muster, `V19 ${name}`, ist === muster ? '' : `ist ${ist}, soll ${muster}`); }
  // Fallen: „Regie“ mitten im Satz oder als Teil eines Satzes. Nichts davon wird geschnitten, auch nicht im lauten Raum
  const FALLEN = ['Ich finde Regie das Schwierigste am ganzen Film.', 'Heute lernt ihr Regie Bild für Bild.', 'Ich mache Regie zwei Wochen lang.', 'Gute Regie Bild zwei ist besser als schlechte.',
    'Wir üben heute Regie nächstes Video einblenden zu sagen.', 'Bei Regie Bild zwei denke ich an meinen Kater.', 'Er hat Regie das eben raus genannt.', 'Ohne Regie Bild drei geht es nicht.',
    'Meine Regie Arbeit war das eben raus aus dem Haus.', 'Mit Regie ab hier raus aus der Stadt.', 'Sie studiert Regie, ab hier wird es ernst.', 'Er führt Regie, das nächste Bild malt er selbst.',
    'Die Regie das letzte Mal war besser.', 'Ich will Regie, zurück zu den Wurzeln.', 'Das Wort Regie, Bild zwei und Video drei kennt die App.', 'Für Regie die letzten zehn Sekunden zu opfern ist gut.',
    'Der Kurs heißt Regie, Bild und Ton.', 'Unser Kurs Regie das eben raus war lustig.', 'Wie Regie Bild zwei klingt, hört ihr gleich.', 'Ohne Regie nächstes Video, das wäre langweilig.',
    'Im Fach Regie Video zwei reinschneiden lernt man früh.', 'Ich habe Regie ab hier wieder gelernt.', 'Wir sagen Regie Bild zwei, wenn das Bild kommen soll.', 'Kino ohne Regie zurück zu bringen ist schwer.',
    'Das ist die Regie, Bild zwei hat sie ausgesucht.', 'Eine Regie Bild für Bild ist anstrengend.', 'Deine Regie zehn Sekunden raus war gut.', 'Ihre Regie, das eben raus, hat super geklappt.',
    'Ich erzähle von Regie, Bild zwei und so.', 'Regie ist, wenn man Bild zwei zeigt.', 'Die Regie will das Bild einblenden lassen und ich finde das gut.', 'Ich führe Regie, das nächste Video einblenden kann die App dann selbst.',
    'Bei der Regie das Video einblenden klappt nicht immer.', 'Regie führen heißt, das Video einblenden zu lassen, wann man will.', 'Mit Regie kannst du Bilder einblenden und Videos reinschneiden, wann du willst.',
    'Sag einfach Regie, Bild einblenden, und schon ist es drin.', 'Die Regie musste zehn Sekunden rausschneiden, weil der Ton fehlte.', 'Unsere Regie, die letzten zehn Sekunden rausschneiden wollte sie nie.',
    'Ich sage dann Regie, das eben raus, und der Satz ist weg.', 'Wenn du Regie sagst und dann zurück, endet die Einblendung.', 'Meine Regie-Karte zeigt, wie man ein Bild einblenden kann.'];
  const geschnitten = [];
  for (const sz of FALLEN) for (const laerm of [false, true]) { const W = woerter19(`Das war der Satz davor. ${sz} Und so geht es weiter.`, laerm), F = R.finden(W, {}); if (F.tot.some(Boolean)) geschnitten.push(`${sz}${laerm ? ' (Lärm)' : ''}`); }
  check(!geschnitten.length, `V19 Fallen: „Regie“ mitten im Satz oder als Teil eines Satzes, nichts geschnitten (${FALLEN.length} Sätze, still und laut)`, geschnitten.slice(0, 4).join(' | '));
}

/* V20: Natürliche Formen der Ansagen aus dem Kern (17. Dezember 2026, Politur nach V19). Ohne „Danke“ endet eine Ansage an
   ihrem Befehl. Was danach noch dazugehört, muss die App kennen, sonst bleibt es im Video („Regie, Bild zwei rein“ ließ „rein“
   stehen, „blende Bild zwei ein“ wurde ein Übergang). Dazu Laute wie „äh“, „Bild Nr. 2“, „Regie, Bild, 2“ */
{
  const woerter20 = text => {
    const out = []; let t = 0, gap = 9, n = 0;
    for (const raw of text.split(/\s+/).filter(Boolean)) {
      if (raw === '/') { gap = 0.8; continue; } if (raw === '~') { gap = 0.3; continue; } if (raw === '//') { gap = 1.5; continue; }
      const d = 0.08 + raw.length * 0.045, w = { raw, gap, k: 't1', asset: 'a1', s: t + gap, e: t + gap + d, w: { i: 'w' + n } };
      t = w.e; out.push(w); n++; gap = /[.!?…:]$/.test(raw) ? 0.35 : /,$/.test(raw) ? 0.2 : 0.08;
    }
    return out;
  };
  const laut = W => W.map(w => ({ ...w, gap: w.gap > 5 ? w.gap : Math.min(w.gap, 0.12) }));
  const foto = (nr, f = a => true) => a => a.typ === 'video' && a.was === 'foto' && a.nr === nr && f(a), vid = (nr, f = a => true) => a => a.typ === 'video' && a.was === 'video' && a.nr === nr && f(a);
  const NATUR = [
    ['Bild zwei rein', foto(2)], ['Video zwei rein', vid(2)], ['Bild zwei dazu', foto(2)], ['zeig Bild zwei', foto(2)], ['zeig mal Bild zwei', foto(2)], ['Bild zwei zeigen', foto(2)],
    ['blende Bild zwei ein', foto(2, a => a.art === 'ein')], ['blend mal Bild zwei ein', foto(2, a => a.art === 'ein')], ['schneid Video zwei rein', vid(2, a => a.art === 'rein')],
    ['spiel Video zwei ab', vid(2, a => a.art === 'rein')], ['füg Bild zwei ein', foto(2)], ['nimm Bild zwei rein', foto(2)], ['pack Bild zwei rein', foto(2)], ['leg Bild zwei drüber', foto(2, a => a.art === 'ein')],
    ['Bild zwei ganz groß', foto(2, a => a.gross)], ['Bild zwei im Vollbild', foto(2, a => a.gross)], ['Bild zwei in groß', foto(2, a => a.gross)],
    ['Bild zwei klein', foto(2, a => a.form === 'ecke' && !a.gross)], ['Bild zwei oben rechts', foto(2, a => a.form === 'ecke')], ['Bild zwei in der Ecke', foto(2, a => a.form === 'ecke')],
    ['Bild zwei in der Mitte', foto(2, a => a.form === 'karte')], ['Video zwei mit Ton', vid(2, a => a.art === 'rein')], ['Video zwei ohne Ton', vid(2, a => a.art === 'ein')], ['Video zwei stumm', vid(2, a => a.art === 'ein')],
    ['Bild Nr. 2', foto(2)], ['das 2. Bild', foto(2)], ['äh, Bild zwei', foto(2)], ['Bild, äh, zwei', foto(2)], ['Bild, 2', foto(2)], ['nächstes Video rein', a => a.typ === 'video' && a.was === 'video' && !a.nr],
    ['das kommt raus', a => a.typ === 'raus' && !a.sek && !a.ab, true], ['das muss raus', a => a.typ === 'raus' && !a.sek && !a.ab, true], ['das war nix', a => a.typ === 'raus' && !a.sek && !a.ab, true]
  ];
  // Sätze danach: nach einem Punkt groß, nach einem Komma klein, ohne Zeichen groß oder mit „und“. Darunter solche, die wie eine
  // Ergänzung anfangen („Links seht ihr …“, „Mit Ton ist …“, „Dazu gibt es …“): Sie bleiben ganz
  const FOLGE = ['und das ist mein Kater.', 'hier seht ihr das ganze Beet.', 'die Tomaten brauchen viel Sonne.', 'groß ist der Garten nicht.', 'links seht ihr den Kater.', 'oben rechts wächst der Salat.',
    'mit Ton ist das viel schöner.', 'dazu gibt es noch etwas zu sagen.', 'zeigen kann ich euch das morgen.', 'rein in die Küche gehen wir später.', 'weiter geht es mit den Bohnen.', 'danach gießen wir alles.'];
  const gross1 = x => x.charAt(0).toLocaleUpperCase('de-DE') + x.slice(1);
  const VOR = 'Hallo zusammen, heute zeige ich euch meinen Garten. Das hier war ein ganz schlimmer Versprecher.';
  let n = 0; const falsch = [];
  for (const [cmd, will, weg] of NATUR) for (const folge of FOLGE) for (const [ende, f] of [['.', gross1(folge)], [',', folge], ['', gross1(folge)], ['', 'und ' + folge.replace(/^und /, '')]]) for (const l of [false, true]) {
    const text = `${VOR} / Regie, ${cmd}${ende} ${f}`, W0 = woerter20(text), W = l ? laut(W0) : W0, F = R.finden(W, {}); n++;
    const nVor = woerter20(VOR).length, nAns = woerter20(`Regie, ${cmd}${ende}`).length, nVers = 7;
    const bild = W.map((w, i) => (F.tot[i] ? 'A' : '.')).join(''), soll = '.'.repeat(nVor - nVers) + (weg ? 'A' : '.').repeat(nVers) + 'A'.repeat(nAns) + '.'.repeat(W.length - nVor - nAns);
    const ok = F.liste.length === 1 && F.liste[0].status === 'ok' && F.liste[0].aktionen.length === 1 && will(F.liste[0].aktionen[0]) && bild.replace(/A/g, 'x') === soll.replace(/A/g, 'x');
    if (!ok) falsch.push(`${l ? 'laut: ' : ''}„Regie, ${cmd}${ende} ${f}“ → ${F.liste.map(e => e.status + ' ' + JSON.stringify(e.aktionen.map(a => [a.typ, a.was, a.nr, a.art, a.gross, a.form]))).join(' ')} ${bild.slice(nVor - nVers)}`);
  }
  check(!falsch.length, `V20 natürliche Formen ohne „Danke“: ${NATUR.length} Formen × ${FOLGE.length} Sätze danach × Ende × Lärm = ${n} Fälle, ${falsch.length} falsch`, falsch.slice(0, 3).join(' | '));
  // Im Zusammenhang: „ab hier wieder weiter“ und „weiter“ bei offenem „ab hier raus“, „Bild weg“ während eine Einblendung läuft,
  // „Danke.“ nach einem Atemzug
  for (const [text, muster, name] of [
    ['Das bleibt. / Regie, ab hier raus. / Ich suche meinen Zettel. / Regie, ab hier wieder weiter, und so geht es weiter.', '..AAAAxxxxAAAAA.....', '„ab hier wieder weiter“ ganz heraus'],
    ['Das bleibt. / Regie, ab hier raus. / Ich suche meinen Zettel. / Regie, weiter, und so geht es weiter.', '..AAAAxxxxAA.....', '„weiter“ beendet ein offenes „ab hier raus“'],
    ['Das bleibt. / Regie, Bild zwei. / Hier seht ihr den Kater. / Regie, Bild weg, und so geht es weiter.', '..AAA.....AAA.....', '„Bild weg“ beendet die Einblendung'],
    ['Das bleibt. / Regie, Bild zwei. // Danke. / Und so geht es weiter.', '..AAAA.....', '„Danke.“ nach 1,5 s gehört noch dazu'],
    ['Das bleibt. / Regie, Bild zwei. // Danke, dass ihr zuschaut.', '..AAA....', '„Danke, dass ihr zuschaut“ bleibt'],
    ['Das bleibt. / Regie, Bild zwei, und so weiter.', '..AAA...', '„und so weiter“ nach der Ansage bleibt (nichts ist offen)'],
    ['Das bleibt. / Regie, das eben raus, und weiter gehts mit den Bohnen.', 'xxAAAA......', '„und weiter gehts …“ nach der Ansage bleibt'],
    // so schrieb Whisper „Regie: Bild zwei“ in den Messläufen 69 und 82 (natürliche Stimme)
    ['Das bleibt. / Regie, Wild 2. Und das ist mein Kater.', '..AAA.....', '„Regie, Wild 2.“ ist Bild zwei'],
    ['Das bleibt. / Redi, Wild 2, und das ist mein Kater.', '..AAA.....', '„Redi, Wild 2,“ ist Bild zwei'],
    ['Das bleibt. / Reti, Wild 2. Und das ist mein Kater.', '..AAA.....', '„Reti, Wild 2.“ ist Bild zwei'],
    ['Das bleibt. / Regie will zwei Takes, sagt sie.', '........', '„Regie will zwei Takes“ bleibt ein Satz']
  ]) { const W = woerter20(text), F = R.finden(W, {}), ist = W.map((w, i) => (!F.tot[i] ? '.' : F.tot[i].kind === 'ansage' ? 'A' : 'x')).join('');
    const typen = F.liste.filter(e => e.status === 'ok').map(e => e.aktionen.map(a => a.typ).join('+')).join(' ');
    check(ist === muster, `V20 ${name}`, ist === muster ? typen : `ist ${ist}, soll ${muster} (${typen})`); }
  // „Regie, Bild, 2“ ist Bild zwei; „Regie, Bild: …“ mit Doppelpunkt bleibt wie bisher eine Ansage an das Bild
  { const W1 = woerter20('Das bleibt. / Regie, Bild, 2, und so geht es weiter.'), F1 = R.finden(W1, {}), W2 = woerter20('Das bleibt. / Regie, Bild: 2 Sekunden länger.'), F2 = R.finden(W2, {});
    const e1 = F1.liste[0], e2 = F2.liste[0];
    check(e1 && e1.ziel === 'regie' && e1.aktionen[0] && e1.aktionen[0].nr === 2 && e2 && e2.ziel === 'bild', 'V20 „Regie, Bild, 2“ ist Bild zwei, „Regie, Bild: …“ bleibt eine Ansage an das Bild',
      `${e1 ? e1.ziel + ' ' + JSON.stringify(e1.aktionen) : '–'} | ${e2 ? e2.ziel : '–'}`); }
  // Fallen: „Regie“ am Satzanfang mit einer Ansage, danach beschreibt ein Satzteil das Bild. Er bleibt im Video
  for (const [text, muster, name] of [
    ['Hallo. / Regie, Bild zwei, links der Kater, rechts die Katze.', '.AAA......', '„links der Kater“ bleibt'],
    ['Hallo. / Regie, Bild zwei, oben seht ihr den Kater.', '.AAA.....', '„oben seht ihr …“ bleibt'],
    ['Hallo. / Regie, Bild zwei in der Ecke steht die Bank.', '.AAA......', '„in der Ecke steht …“ bleibt'],
    ['Hallo. / Regie, Video zwei, mit Ton ist das viel schöner.', '.AAA......', '„mit Ton ist …“ bleibt'],
    ['Hallo. / Regie, nächstes Video, dazu gibt es noch was zu sagen.', '.AAA.......', '„dazu gibt es …“ bleibt'],
    ['Hallo. / Regie, Bild zwei rein in die Küche gehen wir jetzt.', '.AAA.......', '„rein in die Küche …“ bleibt']
  ]) { const W = woerter20(text), F = R.finden(W, {}), ist = W.map((w, i) => (F.tot[i] ? 'A' : '.')).join('');
    const ok = ist === muster;
    check(ok, `V20 Falle: ${name}`, ok ? '' : `ist ${ist}, soll ${muster} (${F.liste.map(e => e.status + ' ' + e.aktionen.map(a => a.typ).join('+')).join(', ')})`); }
}

/* V21: nie das Gegenteil, und nie stumm (gefunden beim Gegenlesen am 1. Januar 2027) */
{
  const lauf = sag => { const W = woerter('Hallo Leute. Hier ist mein Kater. / ' + sag + ' / Und hier ist mein Hund.'), F = R.finden(W, {}); return { F, e: F.liste }; };
  // „ausblenden“, „weg“, „doch nicht“ und eine Berichtigung blenden nichts ein
  for (const sag of ['Regie, Bild zwei ausblenden.', 'Regie, Bild zwei wieder weg.', 'Regie, Bild zwei doch nicht.', 'Regie, Bild zwei nicht einblenden.', 'Regie, Bild zwei, nein, Bild drei.', 'Regie, Bild 1 und 2.', 'Regie, Bild elf ausblenden.', 'Regie, Bild zwei lieber nicht.', 'Regie, Bild zwei ausblenden, jetzt wird gekocht.', 'Regie, Bild eins, zwei und drei.']) {
    const { e } = lauf(sag), ein = e.some(x => x.status === 'ok' && x.aktionen.some(a => a.typ === 'video' && !a.ende && a.nr)), frage = e.length > 0 && e.every(x => x.status !== 'ok' || x.aktionen.every(a => !a.nr));
    check(!ein && e.length > 0 && frage, `V21 „${sag}“ blendet nichts ein: beendet die Einblendung oder fragt nach`, e.map(x => x.status + ' ' + JSON.stringify(x.aktionen)).join(' | '));
  }
  // Ansagen aus dem Kern nach „Regie,“: umgesetzt oder gefragt, nie ohne ein Wort übergangen
  for (const sag of ['Regie, Bild zwei und Bild drei.', 'Regie, Bild eins, dann Bild zwei.', 'Regie, Video eins und Bild zwei.', 'Regie, das kannst du rausschneiden.', 'Regie, hier schneiden.', 'Regie, Schnitt.', 'Regie, Bild 25.']) {
    const { e } = lauf(sag); check(e.length > 0, `V21 „${sag}“ wird umgesetzt oder gefragt, nie stumm übergangen`, e.map(x => x.status).join(', ') || 'kein Eintrag');
  }
  // Wer nach der Ansage weiterredet, wurde verstanden: Sie wird umgesetzt, nicht gefragt und nicht übergangen
  for (const [sag, typ] of [['Regie, das eben raus, das Bild war schlecht.', 'raus'], ['Regie, die letzten zehn Sekunden raus, Bild war unscharf.', 'raus'], ['Regie, das eben raus, Video war dunkel.', 'raus'], ['Regie, Bild zwei, das ist mein Bild.', 'video'], ['Regie, Bild zwei, ein schönes Foto.', 'video'], ['Regie, Bild zwei, das Foto mag ich.', 'video']]) {
    const { e } = lauf(sag); check(e.length === 1 && e[0].status === 'ok' && e[0].aktionen.some(a => a.typ === typ && (typ !== 'video' || a.nr === 2)), `V21 „${sag}“ wird umgesetzt`, e.map(x => x.status + ' ' + JSON.stringify(x.aktionen)).join(' | ') || 'kein Eintrag');
  }
  // … und gewöhnliche Sätze bleiben gewöhnliche Sätze
  for (const satz of ['Die Regie, das war früher meine Schwester.', 'Die Regie hat entschieden, dass wir das Brot schneiden.', 'Regie, das ist ein schöner Beruf.']) {
    const W = woerter('Hallo Leute. / ' + satz + ' / Und hier ist mein Hund.'), F = R.finden(W, {}); check(!F.liste.some(e => e.status !== 'vielleicht') && !W.some((w, i) => F.tot[i]), `V21 Falle: „${satz}“ bleibt im Video`, F.liste.map(e => e.status).join(', '));
  }
}

/* V4: Zahlen */
{
  const Z = { '7': 7, '20': 20, zwanzig: 20, einundzwanzig: 21, fünfundvierzig: 45, dreissig: 30, neunzig: 90, hundert: 100, hundertzwanzig: 120, zweihundert: 200, zweihundertfünfzig: 250, zwölf: 12, siebzehn: 17, kater: null, undzwanzig: null, hunderttausend: null };
  const falsch = Object.entries(Z).filter(([w, n]) => R.zahlVon(w) !== n).map(([w, n]) => `${w} → ${R.zahlVon(w)} (soll ${n})`);
  check(!falsch.length, 'V4 Zahlen: Ziffern und Zahlwörter', falsch.join(', '));
}
console.log(fails.length ? `${fails.length} Prüfungen nicht bestanden.` : 'Alle Prüfungen bestanden.');
process.exit(fails.length ? 1 : 0);
