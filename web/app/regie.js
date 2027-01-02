/* Schnittplatz – Regie per Ansage.
   Beim Filmen sagst du „Regie: ab hier mehr Kontrast“ oder „Jetzt für die Kamera: näher ran“. Die Automatik findet die
   Ansage im Mitgeschriebenen, schneidet sie heraus und setzt sie an genau dieser Stelle um. Dort ist ohnehin ein Schnitt,
   also wirkt ein Zoom oder ein Look-Wechsel wie ein gewollter Kamerawechsel.

   finden(W)     Ansagen in den Wörtern der Zeitleiste (Form wie SP.slipWords): Auslöser, Ende, wie sicher
   verstehen(…)  feste Sätze, dann Stichwörter; was dann noch offen ist, kann Claude deuten (festes Schema, geprüft)
   Seite         Zonen für Farbe und Zoom (in Quellzeit), Übergang an einem Schnitt, Text, Titel, Untertitel, Musik …

   finden und verstehen sind reine Funktionen und werden in Node gemessen (tools/smoke/regie-korpus.mjs, docs/ABNAHME.md R1,
   R2, R7, R8). Raten gibt es nicht: Was nicht sicher verstanden ist, steht wörtlich in der Liste „Deine Ansagen“. */
(function (root) {
  'use strict';

  /* ---------- Wörter ---------- */
  // klein, ß → ss, Akzente weg (Umlaute bleiben), nur Buchstaben und Ziffern
  const AKZ = { á: 'a', à: 'a', â: 'a', é: 'e', è: 'e', ê: 'e', ë: 'e', í: 'i', ì: 'i', î: 'i', ï: 'i', ó: 'o', ò: 'o', ô: 'o', ú: 'u', ù: 'u', û: 'u', ç: 'c', ñ: 'n' };
  const tok = raw => String(raw).toLowerCase().replace(/ß/g, 'ss').replace(/[áàâéèêëíìîïóòôúùûçñ]/g, c => AKZ[c]).replace(/[^\p{L}\p{N}]+/gu, '');
  const satzEnde = raw => /[.!?…]["“”»)]*$/.test(String(raw));
  const trenner = raw => /[:,;.!?…–—-]["“”»)]*$/.test(String(raw));
  const lev = (a, b) => {
    if (Math.abs(a.length - b.length) > 2) return 9;
    const p = [...Array(b.length + 1).keys()];
    for (let i = 1; i <= a.length; i++) { let d = p[0]; p[0] = i; for (let j = 1; j <= b.length; j++) { const t = p[j]; p[j] = Math.min(p[j] + 1, p[j - 1] + 1, d + (a[i - 1] === b[j - 1] ? 0 : 1)); d = t; } }
    return p[b.length];
  };
  // Gleich genug: kurze Wörter genau, ab 6 Buchstaben ein Fehler, ab 10 zwei (Whisper schreibt „Kontrasst“, „Schwarzweis“)
  const gleich = (a, b) => a === b || (a.length >= 6 && b.length >= 6 && lev(a, b) <= (Math.min(a.length, b.length) >= 10 ? 2 : 1));

  /* ---------- Auslöser ---------- */
  const ZIEL = { kamera: 'kamera', camera: 'kamera', kammera: 'kamera', schnitt: 'schnitt', cut: 'schnitt', cutter: 'schnitt', schnittmeister: 'schnitt', editor: 'schnitt', regie: 'regie', ton: 'ton', bild: 'bild' };
  const REGIE = ['regie', 'regieanweisung', 'regieanweisungen', 'regieansage', 'regieansagen'];
  const REGIE_UNSCHARF = ['regi', 'rege', 'reggie', 'regy', 'reschi', 'regieh'];
  // „Regie führte …“, „Regie von …“: ein normaler Satz, keine Ansage
  const KEIN_REGIE = new Set(['führen', 'führte', 'führt', 'geführt', 'führe', 'führst', 'fuehren', 'fuehrte', 'von', 'der', 'des', 'bei', 'hat', 'hatte', 'war', 'ist', 'macht', 'machte', 'übernimmt', 'übernahm', 'und', 'oder', 'im', 'in']);
  const FUER = new Set(['für', 'fuer', 'fürs', 'fuers', 'an', 'ans', 'zur', 'zum']);
  const ART = new Set(['die', 'den', 'das', 'dem', 'der']);
  const NOTIZ = new Set(['notiz', 'hinweis', 'anweisung', 'info', 'ansage', 'nachricht']);
  const LOS = new Set(['jetzt', 'so', 'also', 'okay', 'ok', 'nun']);
  // „Und Regie: …“, „So, Regie: …“, „Kurze Regieanweisung: …“: höchstens zwei solche Wörter davor gehören zum Auslöser
  const VORWORT = new Set(['und', 'so', 'also', 'okay', 'ok', 'jetzt', 'nun', 'dann', 'ach', 'äh', 'ähm', 'noch', 'eine', 'kurze', 'kleine', 'kurz', 'moment']);

  // Klingt wie „Regie“: Die Spracherkennung schreibt das Wort oft anders. Mit natürlicher Stimme (Hörtest, Messlauf 68) schrieb
  // Whisper „Reggie“, „Regdie“, „Regis“ und „Predi“, mit der Roboterstimme „Egi“, „Engie“ und „Beggy“. Zwei Muster, nach einem
  // „s“ oder „h“ am Ende abgeschnitten: (A) höchstens zwei Laute davor, „e“, ein weiches „g/sch/j“, „i“; (R) mit „r“ vorn darf
  // der Laut in der Mitte auch „d“, „s“ oder „z“ sein. So ein Wort löst allein nichts aus: Es gilt nur deutlich abgesetzt und
  // mit einer ganz verstandenen Ansage aus dem Kern dahinter („Regdie, das eben raus.“, „Predi, Bild 2“). Das prüft finden.
  const WIE_REGIE_A = /^[b-df-hj-np-tv-xz]{0,2}en?(?:gg?|gd|dg|sch|sh|j|dsch)(?:ie?|y|ee|ey)e?$/u;
  const WIE_REGIE_R = /^[bdfgkpt]?re(?:gg?h?|gd|dg|sch|sh|j|dsch|tsch|ch|dd?|tt?|ss?|z)(?:ie?|y|ee|ey)e?$/u;     // „Reti“, „Rettie“: Messlauf 82 (V20)
  const klingtWieRegie = t => { if (!t || t.length < 3 || t.length > 8) return false; const k = t.replace(/[éèê]/gu, 'e').replace(/[sh]$/u, ''); return WIE_REGIE_A.test(k) || WIE_REGIE_R.test(k); };
  // Nach der Stelle statt nach der Schreibweise (Hörtest, Messlauf 69: schnell gesprochen schrieb Whisper „Red“, „Redie“ und
  // „Preghi“, in jedem Lauf etwas anderes). Was allen Schreibweisen der natürlichen Stimme gemeinsam ist: Das Wort beginnt mit
  // „Re“ oder „Pre“. So ein Wort gilt als Auslöser nur am Anfang einer Äußerung, abgesetzt, und nur vor einer ganz verstandenen
  // Ansage zum Schneiden oder mit einem Tätigkeitswort („Red, ab hier raus“, „Preghi, nächstes Video einblenden“), nicht vor
  // der kurzen Form „Bild zwei“ (die steht auch in gewöhnlichen Sätzen: „Rechts: Bild zwei.“). Gängige Wörter sind ausgenommen.
  const KEIN_RE = new Set(('rechts recht rechte rest reste rein reine regel regeln regen rede reden redet reise reisen reihe rente respekt reich reif reis rennen retten rezept regal region register reklame rekord'
    + ' religion reparatur republik reserve resultat reaktion real relativ preis preise presse premiere predigt prellen pressen redaktion regisseur regierung reichlich reizend rennt renne rettung').split(' '));
  const reWort = t => !!t && t.length >= 3 && t.length <= 7 && /^p?r[eéä]\p{L}+$/u.test(t) && !KEIN_RE.has(t);
  const istRegie = t => REGIE.includes(t) || REGIE_UNSCHARF.includes(t) || (t.length >= 12 && REGIE.some(r => r.length >= 12 && gleich(t, r)));
  // Nur genau: „Schritt“ ist nicht „Schnitt“, „Kamerad“ nicht „Kamera“ (die üblichen Schreibweisen stehen in ZIEL)
  const zielVon = t => ZIEL[t] || null;

  // Passt an Stelle i ein Auslöser? → { len, art: 'regie' | 'satz' | 'kurz' | 'aehnlich', ziel, jetzt }
  function ausloeser(W, T, i) {
    const t = T[i];
    let r = i; while (r - i < 2 && VORWORT.has(T[r]) && T[r + 1] !== undefined && !/[.!?…:]["“”»)]*$/.test(W[r].raw) && W[r + 1].gap < 0.7 && W[r + 1].k === W[i].k) r++;
    if (istRegie(T[r])) {
      const nx = T[r + 1], v = r - i;
      if (nx && KEIN_REGIE.has(nx) && !trenner(W[r].raw)) return null;
      // „Regie, Kamera: näher ran“: das Ziel gehört zum Auslöser
      const z = nx && ZIEL[nx];
      // Nach einem Satzende nicht: „Regie: Schnitt. Jetzt wird es heller.“ ist keine Ansage an den Schnitt
      // „Regie, Bild, 2.“: Mit einer Nummer danach ist „Bild“ das Bild zum Einblenden, kein Ziel wie in „Regie, Bild: heller“ (V20)
      let q = r + 2; while (q < T.length && AEH.has(T[q])) q++;
      const nummer = z === 'bild' && !/:["“”»)]*$/.test(W[r + 1].raw) && ((zahlVon(T[q]) != null && !['ein', 'eine', 'einen', 'einer'].includes(T[q])) || T[q] === 'nummer' || T[q] === 'nr');
      if (z && z !== 'regie' && !nummer && !satzEnde(W[r + 1].raw) && (/[:,;–—-]["“”»)]*$/.test(W[r + 1].raw) || (W[r + 2] && W[r + 2].gap >= 0.25))) return { len: v + 2, art: 'regie', ziel: z };
      return { len: v + 1, art: 'regie', ziel: 'regie' };
    }
    if ((klingtWieRegie(T[r]) || reWort(T[r])) && T[r + 1] !== undefined && W[r + 1].k === W[r].k && (trenner(W[r].raw) || W[r + 1].gap >= 0.25)) return { len: r - i + 1, art: 'aehnlich', ziel: 'regie', weit: !klingtWieRegie(T[r]) };
    // [und] [jetzt|so] (für|an) [die|den] Ziel   ·   (Notiz|Hinweis) (für|an) [die|den] Ziel
    let j = i, jetzt = false, notiz = false;
    if (T[j] === 'und' && (LOS.has(T[j + 1]) || FUER.has(T[j + 1]))) j++;
    if (LOS.has(T[j])) { jetzt = T[j] === 'jetzt' || T[j] === 'nun'; j++; }
    else if (NOTIZ.has(T[j])) { notiz = true; j++; }
    if (FUER.has(T[j])) {
      j++; if (ART.has(T[j])) j++;
      const z = T[j] && zielVon(T[j]);
      if (z && (jetzt || notiz || trenner(W[j].raw) || (W[j + 1] && W[j + 1].gap >= 0.25))) return { len: j - i + 1, art: 'satz', ziel: z, jetzt: jetzt || notiz };
      return null;
    }
    // „Kamera: näher ran“, „Schnitt: Blende“ – nur mit Absetzen und einer sicher verstandenen Anweisung (prüft finden)
    if ((t === 'kamera' || t === 'schnitt') && i === j) return { len: 1, art: 'kurz', ziel: ZIEL[t] };
    return null;
  }

  /* ---------- Verstehen ---------- */
  // \b in JavaScript kennt nur a–z: Vor „überall“ oder nach „schön“ fände es keine Wortgrenze. U baut jede Regel einmal mit
  // Wortgrenzen für alle Buchstaben um (auch \w), gemerkt nach Quelltext
  const UB = '(?:(?<![\\p{L}\\p{N}])(?=[\\p{L}\\p{N}])|(?<=[\\p{L}\\p{N}])(?![\\p{L}\\p{N}]))', UC = new Map();
  const U = re => { let r = UC.get(re.source); if (!r) { r = new RegExp(re.source.replace(/\\b/g, UB).replace(/\\w/g, '[\\p{L}\\p{N}]'), re.flags.replace('u', '') + 'u'); UC.set(re.source, r); } return r; };
  // Wörter, die Whisper oft leicht anders schreibt: auf die bekannte Schreibweise ziehen
  const VOKAB = ['kontrast', 'kontrastreicher', 'kontrastärmer', 'schwarzweiss', 'schwarzweis', 'überblendung', 'überblenden', 'übergang', 'schwarzblende',
    'untertitel', 'nahaufnahme', 'großaufnahme', 'reinzoomen', 'rauszoomen', 'ranzoomen', 'totale', 'halbtotale', 'heller', 'dunkler', 'wärmer', 'kälter', 'kühler',
    'kräftiger', 'kräftigere', 'blasser', 'entsättigt', 'einblenden', 'einblendung', 'texteinblendung', 'überschrift', 'abspann', 'schlusstext', 'musik', 'lauter',
    'leiser', 'zeitlupe', 'zeitraffer', 'einstieg', 'streichen', 'löschen', 'rausschneiden', 'wegschneiden', 'betonen', 'hervorheben', 'wischer', 'lichtleck',
    'kinolook', 'filmlook', 'nachtlook', 'retrolook', 'pastell', 'tiktok', 'podcast', 'dokumentation', 'lockerer', 'knapper', 'schneller', 'langsamer', 'knackiger',
    'satter', 'bunter', 'farbiger', 'gedeckter', 'abdunkeln', 'aufhellen', 'helligkeit', 'detailaufnahme', 'schwarzweiß', 'graustufen', 'monochrom', 'vintage'];
  const kanon = t => {
    if (t.length < 6) return t;
    let best = t, d0 = 9;
    // Ein Fehler ab 6 Buchstaben, zwei erst ab 12: „Nachtaufnahme“ ist keine „Nahaufnahme“
    for (const v of VOKAB) { if (v === t) return t; const d = lev(t, v); if (d < d0 && d <= (Math.min(t.length, v.length) >= 12 ? 2 : 1)) { d0 = d; best = v; } }
    return best;
  };
  const GLEICH = { schwarzweis: 'schwarzweiss', schwarzweiß: 'schwarzweiss', kinolook: 'kinolook', totalen: 'totale', übergangs: 'übergang', closeup: 'closeup' };
  // Bekannte Wörter bleiben, wie sie sind: sonst würde „runter“ zu „bunter“
  const kanon2 = t => { if (GLEICH[t]) return GLEICH[t]; if (kenne().has(t)) return t; const k = kanon(t); return GLEICH[k] || k; };

  const ZAHL = { ein: 1, eins: 1, einen: 1, eine: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, '1': 1, '2': 2, '3': 3, '4': 4, '5': 5 };

  /* ---------- Zahlen und Zeitspannen: „die letzten 20 Sekunden“, „zehn Sekunden“, „Video zwei“, „das dritte Video“ ---------- */
  const EINER = { ein: 1, eins: 1, eine: 1, einen: 1, einer: 1, zwei: 2, zwo: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12, dreizehn: 13, vierzehn: 14, fünfzehn: 15, sechzehn: 16, siebzehn: 17, achtzehn: 18, neunzehn: 19 };
  const ZEHNER = { zwanzig: 20, dreissig: 30, vierzig: 40, fünfzig: 50, sechzig: 60, siebzig: 70, achtzig: 80, neunzig: 90 };
  const ORDNUNG = { erste: 1, ersten: 1, erstes: 1, erster: 1, zweite: 2, zweiten: 2, zweites: 2, zweiter: 2, dritte: 3, dritten: 3, drittes: 3, dritter: 3, vierte: 4, vierten: 4, viertes: 4, vierter: 4, fünfte: 5, fünften: 5, fünftes: 5, fünfter: 5, sechste: 6, sechsten: 6, sechstes: 6 };
  // „20“, „zwanzig“, „fünfundvierzig“, „hundertzwanzig“ → Zahl, sonst null
  const zahlVon = w => {
    if (w == null) return null;
    if (/^\d{1,3}$/.test(w)) return +w;
    if (EINER[w] != null) return EINER[w];
    if (ZEHNER[w] != null) return ZEHNER[w];
    let m = /^(\p{L}+?)und(\p{L}+)$/u.exec(w);
    if (m && EINER[m[1]] >= 1 && EINER[m[1]] <= 9 && ZEHNER[m[2]]) return EINER[m[1]] + ZEHNER[m[2]];
    m = /^(ein|zwei|drei|vier|fünf)?hundert(\p{L}*)$/u.exec(w);
    if (m) { const r = m[2] ? zahlVon(m[2]) : 0; return r == null || r >= 100 ? null : (m[1] ? EINER[m[1]] : 1) * 100 + r; }
    return null;
  };
  const EINHEIT = { sekunde: 1, sekunden: 1, sek: 1, minute: 60, minuten: 60, min: 60 };
  const HALB = { halbe: 0.5, halben: 0.5, anderthalb: 1.5, eineinhalb: 1.5, zweieinhalb: 2.5 };
  // Zeitspanne in den Wörtern: { sek, a, b (Stellen, die dazugehören), rueck („die letzten …“, „… zurück“) }
  const spanne = T => {
    for (let i = 0; i < T.length; i++) {
      const u = EINHEIT[T[i]]; if (!u) continue;
      let n = null, von = i;
      if (HALB[T[i - 1]] != null) { n = HALB[T[i - 1]]; von = i - 1; if (['eine', 'einer', 'ne'].includes(T[i - 2])) von = i - 2; }
      else if (zahlVon(T[i - 1]) != null) { n = zahlVon(T[i - 1]); von = i - 1; }
      const letzt = /^letzt/.test(T[von - 1] || '') || (n == null && /^letzt/.test(T[i - 1] || ''));
      if (n == null && letzt) n = 1;                         // „die letzte Minute“
      if (n == null || !(n > 0)) continue;
      const danach = ['zurück', 'davor', 'vorher', 'zuvor', 'rückwärts'].includes(T[i + 1]), rueck = letzt || danach;
      let a = von, b = danach ? i + 1 : i;
      if (/^letzt/.test(T[a - 1] || '')) a--;
      if (['die', 'der', 'den'].includes(T[a - 1])) a--;
      return { sek: Math.min(900, Math.round(n * u * 10) / 10), a, b, rueck };
    }
    return null;
  };
  const SCHNEID = new Set('raus weg heraus streichen streich löschen lösch rausschneiden wegschneiden herausschneiden entfernen rausnehmen rauslassen weglassen kürzen kürze kürz schneiden schneide schneid abschneiden rausfliegen rauswerfen wegmachen kappen verwerfen'.split(' '));
  const SCHNEID_FUELL = new Set('bitte mal jetzt hier das dies die der den dem alles ganze ganzen ganz komplett teil part stück stelle abschnitt zeug aufnahme material einfach und also ok okay ja so dann kannst kann könntest du wir man ich es noch auch gleich äh ähm nun da einmal doch schon aus video clip'.split(' '));
  const VIDEOWORT = new Set(['video', 'videos', 'clip', 'clips', 'einspieler', 'zusatzvideo', 'zweitvideo', 'videoclip', 'broll']);
  const FOTOWORT = new Set(['bild', 'bilder', 'foto', 'fotos', 'photo', 'photos']);
  // Ein Bild „groß“, „als Vollbild“, „bildfüllend“ oder „reinschneiden“: Es füllt das ganze Bild. Sonst entscheidet sein Format
  const GROSS = new Set(['groß', 'gross', 'große', 'großes', 'großen', 'grosse', 'grosses', 'grossen', 'vollbild', 'bildfüllend', 'bildschirmfüllend', 'formatfüllend']);
  // „Bild zwei klein“, „… in der Ecke“, „… oben rechts“: klein in die Ecke oben rechts. „… in der Mitte“: als Karte (V20).
  // Andere Orte („unten links“) gehören zur Ansage, das Bild kommt aber wie sonst
  const KLEINWORT = new Set(['klein', 'kleine', 'kleines', 'kleinen', 'kleiner', 'ecke', 'eck']);
  const ORT = new Set(['oben', 'unten', 'links', 'rechts', 'mitte', 'mittig', 'zentriert']);
  // „Video zwei mit Ton“: mit eigenem Ton dazwischen (wie reinschneiden). „… ohne Ton“, „… stumm“: deine Stimme läuft weiter (V20)
  const TONWORT = new Set(['ton', 'sound', 'originalton']);
  const TON_MEIN = new Set(['eigenem', 'eigenen', 'ihrem', 'ihren', 'seinem', 'seinen', 'dem', 'den', 'originalem', 'original', 'vollem']);
  // Getrennte Verben: Das Verb steht vorn, das kleine Wort am Ende („blende Bild zwei ein“, „schneid Video zwei rein“, „leg Bild
  // zwei drüber“, „blende das Bild aus“). Gelesen wie das ganze Verb am Ende (V20)
  const TRENN = { blende: { ein: 'einblenden', aus: 'ausblenden' }, blend: { ein: 'einblenden', aus: 'ausblenden' },
    schneide: { rein: 'reinschneiden', ein: 'einschneiden' }, schneid: { rein: 'reinschneiden', ein: 'einschneiden' },
    spiel: { ein: 'einspielen', ab: 'abspielen' }, spiele: { ein: 'einspielen', ab: 'abspielen' },
    leg: { drüber: 'drüberlegen', darüber: 'drüberlegen', drauf: 'drüberlegen' }, lege: { drüber: 'drüberlegen', darüber: 'drüberlegen', drauf: 'drüberlegen' } };
  // Laute wie „äh“ und „ähm“ zählen in einer Ansage nicht („Regie, äh, Bild zwei“): dieselben, die der Schnitt als Füllwörter
  // kennt, ohne „um“ (auch ein Verhältniswort) (V20)
  const AEH = new Set(['äh', 'ähm', 'öh', 'öhm', 'ehm', 'hm', 'hmm', 'mhm', 'uh', 'uhm']);
  const zaehlt = r => { const t = tok(r); return !!t && !AEH.has(t); };
  // Zusammengesetzte Wörter schreibt eine Spracherkennung oft getrennt („rein schneiden“, „ein blenden“, „raus nehmen“)
  const FUGE = new Set(['reinschneiden', 'einschneiden', 'rausschneiden', 'wegschneiden', 'herausschneiden', 'einblenden', 'einfügen', 'einspielen', 'einbauen', 'einsetzen', 'reinnehmen', 'rausnehmen',
    'rauslassen', 'weglassen', 'rauswerfen', 'wegmachen', 'abschneiden', 'drüberlegen', 'dazwischenschneiden', 'abspielen']);
  const fuge = T => { const out = []; for (let i = 0; i < T.length; i++) { if (i + 1 < T.length && FUGE.has(T[i] + T[i + 1])) { out.push(T[i] + T[i + 1]); i++; } else out.push(T[i]); } return out; };
  // Verhört: „dass eben raus“, „das eben heraus“. Nur innerhalb einer Ansage
  const VERHOERT = { dass: 'das', heraus: 'raus', herausnehmen: 'rausnehmen', wider: 'wieder' };
  // Stimme läuft weiter (einblenden) · kommt mit eigenem Ton dazwischen (reinschneiden)
  const V_EIN = new Set(['einblenden', 'eingeblendet', 'einblende', 'drüberlegen', 'überlagern']);
  const V_REIN = new Set(['reinschneiden', 'reingeschnitten', 'reinschneide', 'einschneiden', 'eingeschnitten', 'einschneide', 'einfügen', 'eingefügt', 'einfüge', 'einspielen', 'eingespielt', 'abspielen', 'abgespielt', 'dazwischen', 'dazwischenschneiden', 'reinnehmen', 'einbauen', 'eingebaut', 'einsetzen', 'eingesetzt']);
  // ohne das Wort „Video“ reichen nur diese (ein „zeig die Hände“ ist keine Einblendung)
  const V_ALLEIN = new Set(['einblenden', 'eingeblendet', 'reinschneiden', 'reingeschnitten', 'einfügen', 'eingefügt', 'einspielen', 'eingespielt']);
  const V_FUELL = new Set(('bitte mal jetzt hier das die der den dem ein eine einen einem mein meine meinen meinem unser unsere unseren dann also ok okay ja so nun da an dieser stelle noch auch gleich kurz für lang nummer nr und wird werden soll sollen kommt kommen wir ich blende blenden schneide schneiden füge fügen spiel spiele spielen mit von vom zu zum als nächstes bild bilder foto fotos aufnahme aufnahmen' +
    // das kleine Wort am Ende und Verben davor („Bild zwei rein“, „zeig mal Bild zwei“), „ganz groß“, „im Vollbild“ (V20)
    ' rein rin dazu drüber darüber drauf zeig zeige zeigen anzeigen nimm pack packe mach mache tu tue hol hole füg blend schneid leg lege ganz richtig sehr schön im in ins auf').split(' '));
  // Wörter, an denen eine Ansage zum Schneiden oder Einblenden zu Ende ist, und solche, die danach noch dazugehören
  const SCHLUSS = new Set([...SCHNEID, ...V_EIN, ...V_REIN].filter(t => !['weg', 'heraus', 'dazwischen', 'schneiden', 'schneide', 'schneid'].includes(t)));
  const ANHANG = new Set(['bitte', 'danke', 'für', 'lang', 'lange', 'als']);
  // Steht eines dieser Wörter direkt hinter dem Tätigkeitswort, ist es ein Satz über das Schneiden, keine Ansage („Das Video einblenden war eine gute Idee.“)
  const SATZVERB = new Set(['ist', 'war', 'wäre', 'sind', 'waren', 'wird', 'würde', 'hat', 'hatte', 'kann', 'könnte', 'muss', 'müsste', 'soll', 'sollte', 'finde', 'fand', 'geht', 'ging', 'klappt', 'dauert', 'bringt', 'macht', 'heißt']);
  // Ansagen aus dem Kern (Schneiden, wieder rein, Videos und Bilder, zurück) und was nach ihnen noch dazugehören darf (V19)
  const KERN_TYP = new Set(['raus', 'rein', 'video', 'zurueck']);
  const NACHWORT = new Set(['bitte', 'danke', 'dankeschön', 'merci']);
  const AUFFORDERUNG = new Set(('abonniert abonnieren abonniere schreibt schreib lasst lass denkt denk teilt teil folgt folg achtet achte schaut schau kommentiert '
    + 'vergesst vergiss bleibt bleib gebt gib nehmt nimm seid sei helft hilf liked like klickt klick drückt drück kommt komm macht mach probiert versucht beachtet').split(' '));
  const DANK_AN = new Set(['an', 'für', 'fürs', 'dass', 'daß', 'euch', 'dir', 'ihnen', 'allen', 'auch', 'vielmals']);
  // Nach einer Dauer gehört dieses Wort zum nächsten Satz: „Bild zwei. Zehn Minuten später …“
  const ZEIT_WEITER = new Set(['später', 'danach', 'vorher', 'zuvor', 'her', 'davor', 'darauf', 'drauf', 'früher', 'nachher']);
  // Steht eines dieser Wörter direkt dahinter, war das letzte Wort schon der Anfang des nächsten Satzes („Groß ist der Garten nicht.“)
  const VERB2 = new Set([...SATZVERB, 'habe', 'hab', 'haben', 'bin', 'bist', 'seid', 'wurde', 'wurden', 'werden', 'will', 'wollte', 'darf', 'mag', 'möchte',
    'sieht', 'sah', 'seht', 'gibt', 'gab', 'kommt', 'kam', 'liegt', 'lag', 'steht', 'stand', 'braucht', 'brauchte', 'zeigt', 'bleibt', 'blieb', 'läuft', 'lief',
    'passt', 'gefällt', 'wirkt', 'schmeckt', 'sagt', 'sagte', 'kostet', 'hält', 'wächst', 'fängt', 'fing', 'gehört']);
  // Vor „Regie“ mitten im Satz: Damit ist das Wort ein Hauptwort oder jemand spricht über das Wort
  const DAVOR_HAUPTWORT = new Set(['die', 'der', 'des', 'den', 'dem', 'das', 'eine', 'einer', 'einen', 'meine', 'meiner', 'deine', 'deiner', 'unsere', 'unserer', 'eure', 'eurer',
    'ihre', 'ihrer', 'seine', 'seiner', 'keine', 'bei', 'mit', 'ohne', 'für', 'von', 'zur', 'zum', 'als', 'wie', 'oder', 'per', 'beim', 'gute', 'guter', 'gutes']);
  const UEBER_DAS_WORT = new Set(['sag', 'sage', 'sagst', 'sagt', 'sagen', 'gesagt', 'sagte', 'sagten', 'sprich', 'sprichst', 'spricht', 'rufe', 'rufst', 'ruft',
    'wort', 'worte', 'begriff', 'heißt', 'heisst', 'nennt', 'nennen', 'schreib', 'schreibe', 'schreibt', 'nutze', 'nutzt', 'benutze', 'benutzt',
    'führe', 'führst', 'führt', 'führen', 'führte', 'geführt', 'mache', 'machst', 'macht', 'machen', 'übernimmt', 'übernehme']);
  const SATZANFANG = new Set('und so also jetzt hier da dann das die der den dem ich wir du ihr man es er sie mein meine unser unsere okay ok gut nun wie was schaut seht guckt'.split(' '));
  const KEIN_VIDEO = new Set(['untertitel', 'text', 'texte', 'titel', 'überschrift', 'schrift', 'schriftzug', 'musik', 'logo', 'abspann', 'schlusstext', 'texteinblendung', 'einblendung', 'ton', 'lied', 'song', 'blende', 'überblendung', 'übergang']);
  const VORWEG = '(?:(?:und|jetzt|dann|bitte|so|okay|ok|also|äh|ähm) )*';
  const ZURUECK = new RegExp('^' + VORWEG + '(?:(?:wieder )?zurück(?: zu mir| zur kamera| zum hauptvideo| zum video| ins bild)?|wieder ich|wieder zu mir|(?:die )?einblendung (?:ende|weg|aus|raus|beenden)|(?:das )?(?:video|clip|bild|foto)(?: (?:nummer |nr )?(?:\\d{1,2}|eins|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn))? (?:wieder )?(?:weg|aus|raus|ende|ausblenden|rausnehmen|wegnehmen))(?: bitte)?$', 'u');
  const AB_HIER = /(^| )(ab (hier|jetzt|da|dieser stelle|sofort)|von (hier|jetzt|da) an|das folgende|was jetzt kommt)( |$)/u;
  const WIEDER = new RegExp('^' + VORWEG + '(?:(?:ab|von) (?:hier|jetzt|da)(?: an)? (?:wieder|weiter)(?: (?:rein|drin|dabei|verwenden|nehmen|aufnehmen|normal|im video|ins video|weiter|mit rein|mit drin))?|(?:hier|jetzt) (?:geht es|gehts) (?:wieder )?weiter|weiter(?: gehts| geht es)?|wieder (?:rein|drin|aufnehmen)|(?:schnitt|kürzen|rausschneiden) ende|ende (?:schnitt|kürzen))(?: bitte)?$', 'u');
  const BIS_HIER = /(^| )(bis (hier|hierhin|hierher|jetzt|dahin)|alles (davor|vorher|bisher|bis hier|bis hierhin|bis jetzt))( |$)/u;
  // Ganze Ansagen, die die Regeln für Teilsätze nicht fassen: Schneiden nach der Uhr, Bereiche, Videos
  // namen: die Dateinamen der geladenen Bilder und Zusatzvideos (klein), für die kurze Form „Bild Kater“
  // Die Spracherkennung verschluckt das „r“ von „raus“ („das eben aus“, „die letzten 10 Sekunden aus“, „ab hier aus“). Nur wenn
  // die Ansage sonst nichts enthält: „Untertitel aus“ und „ab hier Untertitel aus“ bleiben, was sie sind.
  function ausAlsRaus(T) {
    const k = T.filter(t => t !== 'bitte' && t !== 'danke' && t !== 'mal');
    if (k.length < 2 || k[k.length - 1] !== 'aus') return T;
    const kopf = k.slice(0, -1), ks = kopf.join(' '), sp = spanne(kopf);
    const abHier = kopf.every(t => ['ab', 'hier', 'jetzt', 'von', 'an', 'da'].includes(t)) && AB_HIER.test(ks);
    const zeit = !!sp && !kopf.some((t, i) => !(i >= sp.a && i <= sp.b) && !['die', 'der', 'den', 'das', 'letzten', 'letzte', 'vorigen', 'vorherigen'].includes(t));
    const satz = /^(das|den|die) (eben|gerade)$/u.test(ks) || /^(den|das|die) (letzten?|vorigen?|vorherigen?)( satz| teil| abschnitt| take)?$/u.test(ks);
    if (!abHier && !zeit && !satz) return T;
    const j = T.lastIndexOf('aus'); return T.map((t, i) => (i === j ? 'raus' : t));
  }
  function sonder(T, raw, namen) {
    // „rein schneiden“ → „reinschneiden“. Die Schreibweise (raw) läuft mit, damit Namen ihre Großbuchstaben behalten
    if (T.some((t, i) => i + 1 < T.length && FUGE.has(t + T[i + 1]))) { const R2 = []; for (let i = 0; i < T.length; i++) { if (i + 1 < T.length && FUGE.has(T[i] + T[i + 1])) { R2.push(raw ? raw[i] + raw[i + 1] : null); i++; } else R2.push(raw ? raw[i] : null); } T = fuge(T); raw = raw ? R2 : raw; }
    // „blende Bild zwei ein“ → „Bild zwei einblenden“: das Verb höchstens als drittes Wort, das kleine Wort am Ende (danach nur
    // noch Dauer, Größe, Ort, „bitte“: „blende Bild zwei ein für zehn Sekunden“), mit mindestens einem Wort dazwischen.
    // („schneide das ein bisschen kürzer“: Das „ein“ steht nicht am Ende)
    for (let i = 0; i < Math.min(3, T.length); i++) {
      const v = TRENN[T[i]]; if (!v) continue;
      let j = -1;
      for (let q = T.length - 1; q >= i + 2; q--) {
        if (v[T[q]]) { j = q; break; }
        if (!(zahlVon(T[q]) != null || EINHEIT[T[q]] || GROSS.has(T[q]) || KLEINWORT.has(T[q]) || ORT.has(T[q]) || NACHWORT.has(T[q]) || ['für', 'lang', 'lange', 'als', 'im', 'in', 'der', 'ganz'].includes(T[q]))) break;
      }
      if (j < 0) break;
      const inf = v[T[j]], ohne = (A, x) => [...A.slice(0, i), ...A.slice(i + 1, j), x, ...A.slice(j + 1)];
      T = ohne(T, inf); if (raw) raw = ohne(raw, inf);
      break;
    }
    const s = T.join(' ');
    if (!T.length || T.some(t => t === 'nicht' || t === 'kein' || t === 'keine' || t === 'keinen')) {
      // „ab hier nicht mehr verwenden“ ist die eine Verneinung, die schneidet
      if (AB_HIER.test(s) && /(^| )nicht (mehr )?(verwenden|nehmen|benutzen|zeigen|drin lassen|im video)( |$)/u.test(s) && !/wieder|weiter/.test(s)) return [{ typ: 'raus', ab: true, umfang: null, staerke: 2 }];
      return null;
    }
    if (ZURUECK.test(s)) return [{ typ: 'zurueck', umfang: null, staerke: 2 }];
    if (WIEDER.test(s)) return [{ typ: 'rein', umfang: null, staerke: 2 }];
    const schneid = T.some(t => SCHNEID.has(t)), sp = spanne(T);
    const rest = (weg, fuell) => T.filter((t, i) => !weg(t, i) && !fuell.has(t));
    // „die letzten 20 Sekunden raus“
    // auch ohne „letzten“ („zehn Sekunden raus“): Gemeint ist das eben Gesagte, außer es heißt ausdrücklich „die nächsten“
    const vor = T.some(t => /^(nächst|folgend|kommend)/u.test(t));
    if (sp && (sp.rueck || !vor) && schneid && !rest((t, i) => (i >= sp.a && i <= sp.b) || SCHNEID.has(t), SCHNEID_FUELL).length) return [{ typ: 'raus', sek: sp.sek, umfang: null, staerke: 2 }];
    // „alles bis hier raus“ (vor „ab hier“ prüfen: „alles bis hier“ enthält es nicht)
    if (BIS_HIER.test(s) && schneid && !AB_HIER.test(s) && !rest(t => SCHNEID.has(t) || ['bis', 'hier', 'hierhin', 'hierher', 'jetzt', 'dahin', 'davor', 'vorher', 'bisher'].includes(t), SCHNEID_FUELL).length) return [{ typ: 'raus', bis: true, umfang: null, staerke: 2 }];
    // „ab hier raus“, „ab hier bitte kürzen“
    if (AB_HIER.test(s) && schneid && !/(^| )(wieder|weiter)( |$)/.test(s) && !rest(t => SCHNEID.has(t) || ['ab', 'hier', 'jetzt', 'da', 'dieser', 'sofort', 'von', 'an', 'folgende', 'was', 'kommt'].includes(t), SCHNEID_FUELL).length) return [{ typ: 'raus', ab: true, umfang: null, staerke: 2 }];
    // Videos: „nächstes Video einblenden“, „Video zwei zehn Sekunden einblenden“, „den Kater reinschneiden“
    // „mit Ton“, „ohne eigenen Ton“, „stumm“ (V20): gehört zur Einblendung, auch wenn „Ton“ sonst eine andere Ansage ist
    let tonArt = null; const tonTeil = new Set();
    for (let i = 0; i < T.length; i++) {
      if (T[i] === 'stumm' || T[i] === 'tonlos') { tonArt = 'ein'; tonTeil.add(i); continue; }
      if (T[i] !== 'mit' && T[i] !== 'ohne') continue;
      const j = TON_MEIN.has(T[i + 1]) ? i + 2 : i + 1;
      if (TONWORT.has(T[j])) { tonArt = T[i] === 'mit' ? 'rein' : 'ein'; for (let q = i; q <= j; q++) tonTeil.add(q); i = j; }
    }
    if (T.some((t, i) => KEIN_VIDEO.has(t) && !tonTeil.has(i)) || (raw || []).some(r => /:["“”»)]*$/.test(r))) return null;       // „einblenden: Drei Tipps“ ist ein Text
    // „Video“ heißt: ein Video. „Foto“ oder „Bild“: ein Foto. Ohne beides („den Kater einblenden“): was als Nächstes dran ist
    const ivid = T.findIndex(t => VIDEOWORT.has(t)), ifo = ivid < 0 ? T.findIndex(t => FOTOWORT.has(t)) : -1, iv = ivid >= 0 ? ivid : ifo, allein = T.some(t => V_ALLEIN.has(t));
    if (iv < 0 && !allein) return null;
    const benutzt = new Set(); let nr = null;
    if (iv >= 0) {
      benutzt.add(iv);
      let j = iv + 1; if (T[j] === 'nummer' || T[j] === 'nr') j++;
      const z = zahlVon(T[j]);
      if (z != null && z >= 1 && z <= 20 && !EINHEIT[T[j + 1]] && !['ein', 'eine', 'einen', 'einer'].includes(T[j])) { nr = z; benutzt.add(j); }
      else if (ORDNUNG[T[iv - 1]]) { nr = ORDNUNG[T[iv - 1]]; benutzt.add(iv - 1); }
      // „das 2. Bild“: die Ziffer mit Punkt davor ist eine Ordnungszahl
      else if (raw && /^\d{1,2}\.$/.test(raw[iv - 1] || '') && +T[iv - 1] >= 1 && +T[iv - 1] <= 20) { nr = +T[iv - 1]; benutzt.add(iv - 1); }
    } else { const o = T.findIndex(t => ORDNUNG[t]); if (o >= 0) { nr = ORDNUNG[T[o]]; benutzt.add(o); } }
    const d = sp && !sp.rueck ? sp : null;
    if (d) for (let i = d.a; i <= d.b; i++) benutzt.add(i);
    for (const q of tonTeil) benutzt.add(q);
    const ein = T.some(t => V_EIN.has(t)) || tonArt === 'ein', rein = T.some(t => V_REIN.has(t)) || tonArt === 'rein';
    const gross = T.some(t => GROSS.has(t));
    const form = gross ? null : T.some(t => KLEINWORT.has(t)) || (T.includes('oben') && T.includes('rechts')) ? 'ecke' : T.some(t => t === 'mitte' || t === 'mittig' || t === 'zentriert') ? 'karte' : null;
    const name = (raw || T).filter((r, i) => { const t = T[i]; return !benutzt.has(i) && !V_EIN.has(t) && !V_REIN.has(t) && !V_FUELL.has(t) && !GROSS.has(t) && !KLEINWORT.has(t) && !ORT.has(t) && !/^nächst/.test(t) && t !== 'sekunden' && t !== 'sekunde'; });
    // Ohne Tätigkeitswort nur die knappe Form: „Video zwei“, „nächstes Video“. („im ganzen Video heller“ ist keine Einblendung)
    // … und „Bild Kater“, „jetzt Bild vom Strand“: nur wenn ein geladenes Bild oder Video wirklich so heißt (sonst wäre
    // „Bild schärfer“ eine Einblendung)
    const heisst = !!namen && iv >= 0 && nr == null && name.length >= 1 && name.length <= 3 && name.some(r => { const w = tok(r); return w.length >= 3 && namen.some(n => n.includes(w)); });
    if (!ein && !rein && !heisst && !(iv >= 0 && !name.length && (nr != null || T.some(t => /^nächst/.test(t))))) return null;
    // Der Name ist frei („Kater“), aber kein Wort aus den Regeln („Kontrast“, „ganzen“): Dann ist etwas anderes gemeint
    if (name.length > 4 || name.some(r => kenne().has(tok(r))) || (iv < 0 && !name.length && nr == null)) return null;
    return [{ typ: 'video', art: tonArt || (rein && !ein ? 'rein' : 'ein'), was: ivid >= 0 ? 'video' : ifo >= 0 ? 'foto' : null, nr, gross: gross || undefined, form: form || undefined, sek: d ? Math.max(1, Math.min(120, d.sek)) : null, name: name.map(r => (raw ? r : r.charAt(0).toLocaleUpperCase('de-DE') + r.slice(1))).join(' ').replace(/[.,;:!?]+$/, ''), umfang: null, staerke: 2 }];      // ohne Schreibweise (Satz ohne „Regie“): groß wie ein Hauptwort
  }

  /* ---------- Sätze ohne Auslöser: nur, was eindeutig vom Schneiden des Videos handelt ---------- */
  const FREI_VOR = '(?:(?:und|so|okay|ok|also|ach|äh|ähm|gut) )*';
  const ZWISCHEN = '(?:(?:hier|jetzt|dann|gleich|bitte|mal|kurz) )*';
  const FREI_VIDEO = [
    // „Jetzt wird mein Kater eingeblendet.“
    [new RegExp('^' + FREI_VOR + '(?:jetzt|hier|nun|gleich|da|dann|an dieser stelle) (?:wird|werden) ' + ZWISCHEN + '(.{2,60}?) (eingeblendet|reingeschnitten|eingefügt|eingespielt)(?: bitte)?$', 'u'), null],
    // „Hier blenden wir den Kater ein.“
    [new RegExp('^' + FREI_VOR + '(?:jetzt|hier|nun|da|dann|an dieser stelle) (blenden|schneiden|fügen|spielen) wir ' + ZWISCHEN + '(.{2,60}?) (ein|rein)$', 'u'), { blenden: 'einblenden', schneiden: 'reinschneiden', fügen: 'einfügen', spielen: 'einspielen' }],
    // „Hier bitte den Kater einblenden.“
    [new RegExp('^' + FREI_VOR + '(?:jetzt|hier|an dieser stelle|da) ' + ZWISCHEN + '(.{2,60}?) (einblenden|reinschneiden|einfügen|einspielen)(?: bitte)?$', 'u'), null]
  ];
  const DAS = '(?:das|den teil|die stelle|den satz|das eben|den part|diesen teil|diesen part|das gerade|den abschnitt|das stück|den quatsch|den mist|das ganze)';
  const SPAETER = '(?:später|nachher|im schnitt|am ende|danach|aus dem video|aus dem clip)';
  // [Muster, Stufe]: „ja“ nur, wenn der Satz vom Video selbst spricht („später“, „im Schnitt“, „rausschneiden“)
  const FREI_RAUS = [
    [new RegExp('^' + FREI_VOR + DAS + ' (?:schneiden wir|schneide ich|schneid ich|schneidest du|kommt|muss|fliegt|kann|soll) (?:(?:bitte|dann|wieder|noch|eh|sowieso) )*' + SPAETER + ' (?:(?:bitte|dann|wieder|noch) )*(?:raus|weg|heraus)(?: bitte)?$', 'u'), 'ja'],
    [new RegExp('^' + FREI_VOR + '(?:' + DAS + ' )?(?:bitte )?(?:' + SPAETER + ' )?(?:rausschneiden|wegschneiden|herausschneiden)(?: bitte)?$', 'u'), 'ja'],
    [new RegExp('^' + FREI_VOR + 'das war (?:nichts|nix|mist|murks|quatsch) (?:also )?(?:nochmal|noch mal|von vorne|nochmal von vorne)$', 'u'), 'ja'],
    [new RegExp('^' + FREI_VOR + DAS + ' (?:schneiden wir|schneide ich|schneid ich|kommt|muss|fliegt|kann|soll) (?:(?:bitte|dann|wieder|noch|eh|sowieso) )*(?:raus|weg|heraus)(?: bitte)?$', 'u'), 'vielleicht'],
    [new RegExp('^' + FREI_VOR + 'das war (?:nichts|nix|mist|murks|quatsch)$', 'u'), 'vielleicht']
  ];
  // Ein ganzer Satz ab Stelle i → { b (Ende, ausschließlich), aktionen, stufe } oder null
  function frei(W, T, i) {
    let b = i; const n = W.length;
    while (b < n && b - i < 16 && W[b].k === W[i].k && (b === i || W[b].gap < 0.7)) { b++; if (satzEnde(W[b - 1].raw)) break; }
    // Der Satz muss zu Ende sein: Satzzeichen, Pause oder Ende der Aufnahme. Mitten im Reden ist es keine Ansage
    if (b - i < 2 || !(satzEnde(W[b - 1].raw) || b >= n || W[b].k !== W[i].k || W[b].gap >= 0.7)) return null;
    const idx = []; for (let q = i; q < b; q++) if (T[q]) idx.push(q);
    // die Spracherkennung verschluckt manchmal das Wortende („Jetzt wird mein Kater eingeblend.“)
    const t = idx.map(q => (/^eingeblend\p{L}{0,2}$/u.test(T[q]) ? 'eingeblendet' : T[q])), s = t.join(' ');
    if (t.length < 2 || t.length > 14) return null;
    for (const [re, verb] of FREI_VIDEO) {
      const m = re.exec(s); if (!m) continue;
      const obj = (verb ? m[2] : m[1]).split(' '), v = verb ? verb[m[1]] : m[2];
      // „eingeblendet“ sagt man nur über ein Video. „Reingeschnitten“ und „eingefügt“ auch über Zwiebeln und Dübel: dann nur mit dem Wort „Video“
      if (!V_EIN.has(v) && !obj.some(o => VIDEOWORT.has(o))) continue;
      const a = sonder([...obj, v], null);
      if (a && a[0].typ === 'video') return { b, aktionen: a, stufe: 'ja' };
    }
    for (const [re, stufe] of FREI_RAUS) if (re.test(s)) return { b, aktionen: [{ typ: 'raus', n: 1, umfang: null, staerke: 2 }], stufe };
    // „Die letzten 20 Sekunden bitte rausschneiden.“ · „Ab hier bitte rausschneiden.“ (nur mit „…schneiden“: sonst zu alltäglich)
    if (t.some(x => /schneiden$/.test(x)) && !t.some(x => AUSSAGE.has(x))) { const a = sonder(t, null); if (a && a[0].typ === 'raus' && (a[0].sek || a[0].ab || a[0].bis)) return { b, aktionen: a, stufe: 'ja' }; }
    return null;
  }
  // Stärke: „etwas“ 1, ohne Angabe 2, „viel“ 3
  const LEISE = U(/\b(ein (bisschen|bisserl|wenig|tick|klein wenig|stück)|bisschen|bissel|etwas|leicht|minimal|dezent|sanft|klein bisschen|nur leicht|ein wenig)\b/);
  const LAUT = U(/\b(viel|deutlich|stark|richtig|sehr|extrem|maximal|ordentlich|krass|massiv|kräftig mehr|ganz viel|noch mehr|übertrieben)\b/);
  // Umfang: ab hier (Standard), überall, nur diesen Satz
  const AB = U(/\b(ab (hier|jetzt|sofort|da|dieser stelle|dem moment|hier an)|von (hier|jetzt|da) an|ab hier bis zum (ende|schluss)|bis zum (ende|schluss))\b/);
  const ALLES = U(/\b(überall|im ganzen video|das ganze video|ganzes video|ganze video|insgesamt|generell|durchgehend|komplett|für alles|von anfang an|alles)\b/);
  const SATZ = U(/\b(nur (kurz|hier|jetzt|diesen satz|den nächsten satz|für diesen satz|für den nächsten satz|einen moment|für einen moment)|für (diesen|den nächsten|den folgenden) satz|nur für den satz|kurz)\b/);

  const STIL = { kino: 'kino', tiktok: 'tiktok', reel: 'tiktok', reels: 'tiktok', shorts: 'tiktok', podcast: 'podcast', doku: 'doku', dokumentation: 'doku' };
  // Eindeutige Look-Wörter gelten überall im Satz
  const LOOKS = [
    [U(/\b(schwarzweiss weich|weiches schwarzweiss|schwarzweiss soft)\b/), 'swweich'],
    [U(/\b(schwarzweiss|schwarz weiss|s w|graustufen|ohne farbe|farblos|monochrom|grau in grau|farbe (ganz |komplett )?(raus|weg|aus))\b/), 'sw'],
    [U(/\b(kinolook|kino look|wie im kino|cinematic|hollywood|hollywoodlook)\b/), 'kino'],
    [U(/\b(filmlook|film look|analogfilm|analoglook)\b/), 'film'],
    [U(/\b(nachtlook|nacht look|nachtstimmung)\b/), 'nacht'],
    [U(/\b(retrolook|retro|vintage|vintagelook|vintage look|siebziger|70er)\b/), 'retro'],
    [U(/\b(goldene stunde|golden hour|goldlook)\b/), 'gold'],
    [U(/\b(nordisch|skandinavisch|nordlook)\b/), 'nord'],
    [U(/\b(pastell|pastellig)\b/), 'pastell'],
    [U(/\b(matter look|mattlook)\b/), 'matt'],
    [U(/\b(klarer look)\b/), 'klar'],
    [U(/\b(knalliger look|kräftiger look|look kräftig)\b/), 'kraft']
  ];
  // Alltagswörter („Kino“, „Nacht“, „klar“): nur mit „Look“ oder „Filter“ im selben Teil oder wenn sonst nichts dasteht.
  // „alles klar“, „Film ab“, „Gold wert“ und „frisch ans Werk“ sind kein Look. „klar“ und „frisch“ allein auch nicht
  const LOOKWORT = { kino: 'kino', film: 'film', analog: 'film', nacht: 'nacht', gold: 'gold', golden: 'gold', nord: 'nord', matt: 'matt', klar: 'klar', frisch: 'klar', knallig: 'kraft' };
  const NIE_ALLEIN = new Set(['klar', 'frisch']);
  const LOOKNAH = U(/\b(\w*look|filter|stimmung|optik|bildstil|farbstil)\b/);
  const LEERWORT = new Set('bitte mal jetzt so den die das ein einen eine im in auf mit mach mache machen es wieder hier dann noch und also ja ok okay nun äh ähm ganze ganzen video bild gern gerne'.split(' '));
  // Bleibt ohne Umfang („ab hier“, „überall“) und Füllwörter genau ein Wort aus der Liste übrig?
  const allein = (s, darf) => {
    const rest = s.replace(new RegExp(AB.source, 'gu'), ' ').replace(new RegExp(ALLES.source, 'gu'), ' ').replace(new RegExp(SATZ.source, 'gu'), ' ').split(' ').filter(x => x && !LEERWORT.has(x));
    return rest.length === 1 && darf(rest[0]) ? rest[0] : null;
  };
  // → { name, schwach }: schwach heißt, nur ein Alltagswort allein („Kino“, „Film“) hat den Look genannt
  const lookVon = s => {
    for (const [re, name] of LOOKS) if (re.test(s)) return { name };
    const w = s.split(' ').find(x => LOOKWORT[x]);
    if (!w) return null;
    if (LOOKNAH.test(s)) return { name: LOOKWORT[w] };
    const a = allein(s, x => LOOKWORT[x] && !NIE_ALLEIN.has(x));
    return a ? { name: LOOKWORT[a], schwach: true } : null;
  };
  // Schneiden („das eben raus“): nur, wenn sonst nichts im Teil steht. „Brille weg“, „nochmal näher ran“ und „raus aus dem
  // Bild“ sind kein Schnitt. Ein falscher Schnitt nimmt einen ganzen Satz weg, darum hier die enge Liste
  const RAUS = U(/\b(raus|weg|streichen|streich|löschen|lösch|rausschneiden|wegschneiden|herausschneiden|entfernen|rausnehmen|rauslassen|weglassen|vergiss|vergessen|war nichts|war nix|war mist|war murks|nochmal|noch mal)\b/);
  const RAUS_OK = new Set(('das dies dieses diesen diese den die der dem es eben gerade vorhin davor letzte letzten letzter letztes satz sätze stelle teil stück versprecher ' +
    'abschnitt take aufnahme ganzen ganze bitte mal einfach komplett damit nimm nehmen mach mache schneid schneide schneiden kannst kann man wir war nichts mist murks ' +
    // „das kommt raus“, „das muss raus“, „das war nix“ (V20)
    'kommt muss fliegt soll nix ' +
    'nochmal noch und also ja ok okay äh ähm eins zwei drei vier fünf auch gleich hier jetzt ' +
    'raus weg streichen streich löschen lösch rausschneiden wegschneiden herausschneiden entfernen rausnehmen rauslassen weglassen vergiss vergessen').split(' '));
  // Neuanfang als fester Satz („nochmal von vorne“). „Anfang raus“ meint nicht den Satz davor und bleibt unverstanden
  const RAUS_FEST = U(/^((das|bitte|also|ok|okay|und|ja|so) )*(nochmal von vorne?|noch mal von vorne?|nochmal neu|noch mal neu|neuer versuch|neu anfangen|zurück auf anfang)( bitte)?$/);
  const NOCHNICHT = [
    [U(/\b(zeitlupe|slow ?motion|slowmo|langsamer abspielen|verlangsam\w*)\b/), 'Zeitlupe'],
    [U(/\b(zeitraffer|timelapse|schneller abspielen|vorspulen|doppelte geschwindigkeit)\b/), 'Zeitraffer'],
    [U(/\b(rückwärts)\b/), 'Rückwärts abspielen'],
    [U(/\b(spiegeln|gespiegelt|spiegelverkehrt)\b/), 'Spiegeln'],
    [U(/\b(kapitel|chapter)\b/), 'Kapitel'],
    [U(/\b(soundeffekt|sound effekt|geräusch|whoosh|wusch)\b/), 'Soundeffekt an einer Stelle'],
    [U(/\b(musik ab hier|ab hier musik|musik startet|musik beginnt)\b/), 'Musik ab einer Stelle'],
    [U(/\b(split ?screen|bild im bild|geteilter bildschirm)\b/), 'Geteiltes Bild']
  ];
  const TEXTWORT = new Set(['text', 'texteinblendung', 'einblendung', 'schrift', 'schriftzug', 'titel', 'überschrift', 'abspann', 'schlusstext', 'einblenden', 'schreib', 'schreibe', 'bauchbinde']);
  const TEXTFUELL = new Set(['einblenden', 'ein', 'rein', 'dazu', 'oben', 'unten', 'mittig', 'zeigen', 'anzeigen', 'bitte', 'mit', 'dem', 'inhalt', 'lautet', 'sagt', 'zeig', 'hier', 'jetzt', 'groß', 'klein']);
  // Verneint („kein Schwarzweiß“, „nicht näher“): nur umsetzen, wenn die Regel selbst die Verneinung meint
  const NEG = U(/\b(nicht|kein|keine|keinen|keiner|ohne|nie|niemals|weder)\b/);
  // Worum es geht: Steht so ein Wort im Teil, ist „raus“ kein Schnitt („Kontrast raus“ schneidet keinen Satz weg)
  const THEMA = U(/\b(musik|untertitel|text|titel|ton|kontrast\w*|farbe|farben|sättigung|helligkeit|wärme|licht|\w*look|filter|effekt|zoom\w*|lautstärke)\b/);
  const RUNTER = U(/\b(runter|raus|weniger|niedriger|schwächer|geringer|absenken|senken|rausnehmen|zurücknehmen|runterdrehen|zurückdrehen|rausdrehen|reduzieren|verringern|runternehmen)\b/);
  const HOCH = U(/\b(hoch|rauf|mehr|höher|stärker|kräftiger|rein|hochdrehen|aufdrehen|raufdrehen|anheben|erhöhen|verstärken|reindrehen)\b/);
  // Beschwerden: „zu dunkel“, „nicht so bunt“ → die Gegenrichtung
  // „nicht zu hell“ ist eine Grenze, keine Beschwerde (siehe verstehen)
  const ZU = '(?:(?<!nicht )(?<!nicht all)zu|nicht so|nicht ganz so|nicht mehr so|weniger)';
  const KLAGE = [
    [U(new RegExp('\\b' + ZU + ' (dunkel|düster|finster)\\b')), 'exp', 1], [U(new RegExp('\\b' + ZU + ' (hell|grell)\\b')), 'exp', -1],
    [U(new RegExp('\\b' + ZU + ' (warm|gelb|gelblich|orange|rot|rötlich)\\b')), 'temp', -1], [U(new RegExp('\\b' + ZU + ' (kalt|kühl|blau|bläulich)\\b')), 'temp', 1],
    [U(new RegExp('\\b' + ZU + ' (blass|grau|fahl)\\b')), 'sat', 1], [U(new RegExp('\\b' + ZU + ' (bunt|knallig|farbig|kräftig|satt)\\b')), 'sat', -1],
    [U(new RegExp('\\b' + ZU + ' (flau|flach|weich|matt)\\b')), 'con', 1], [U(new RegExp('\\b' + ZU + ' (hart|kontrastreich)\\b')), 'con', -1],
    [U(/\bzu wenig kontrast\b/), 'con', 1], [U(/\bzu viel kontrast\b/), 'con', -1], [U(/\bzu wenig (farbe|farben|sättigung)\b/), 'sat', 1], [U(/\bzu viel (farbe|farben|sättigung)\b/), 'sat', -1],
    [U(/\bzu wenig licht\b/), 'exp', 1], [U(/\bzu viel licht\b/), 'exp', -1],
    [U(/\bnicht (mehr |ganz )?so viel kontrast\b/), 'con', -1], [U(/\bnicht (mehr |ganz )?so viel (farbe|farben|sättigung)\b/), 'sat', -1], [U(/\bnicht (mehr |ganz )?so viel licht\b/), 'exp', -1]
  ];
  const KEINTEXT = new Set(['raus', 'weg', 'aus', 'löschen', 'entfernen', 'ausblenden', 'ausmachen', 'ausschalten', 'größer', 'kleiner', 'bitte', 'wieder', 'an', 'nicht', 'mehr', 'ab', 'hier']);
  const sig = x => JSON.stringify([x.typ, x.d, x.look, x.reset, x.farbe, x.z, x.art, x.text, x.n, x.an, x.groesse, x.mal, x.stil, x.menge, x.betonen, x.was]);
  const ENDE = [['und', 'bitte'], ['und', 'action'], ['bitte'], ['danke'], ['ende'], ['action'], ['ende', 'regie'], ['regie', 'ende']];

  // Eine Teilanweisung („etwas wärmer“) → Aktion oder null
  function regel(s0, ctx) {
    const neg = { ok: false }, a = regel0(s0, ctx, neg);
    if (!a || !NEG.test(s0) || neg.ok) return a;
    // Verneint und die Regel meint die Verneinung nicht („Musik nicht leiser“, „das nicht vergessen“): nicht verstanden
    return a.typ === 'nochnicht' ? a : null;
  }
  function regel0(s0, ctx, neg) {
    const klage = KLAGE.filter(([re]) => re.test(s0));
    // „zu viel Kontrast“, „nicht so stark“: das ist keine Stärke
    const st = klage.length ? ctx.staerke || 2 : LAUT.test(s0) ? 3 : LEISE.test(s0) ? 1 : ctx.staerke || 2;
    // Stärke ist gemerkt, die Regeln sehen den Satz ohne sie: „Kontrast etwas runter“ wie „Kontrast runter“
    const s = s0.replace(new RegExp(LAUT.source, 'gu'), ' ').replace(new RegExp(LEISE.source, 'gu'), ' ').replace(/\s+/g, ' ').trim() || s0;
    // „ab hier alles in Schwarzweiß“: „ab hier“ gilt, „alles“ ist dort nur ein Füllwort
    const um = SATZ.test(s0) ? 'satz' : AB.test(s0) ? 'ab' : ALLES.test(s0) ? 'alles' : ctx.umfang || null;
    const mit = a => Object.assign(a, { staerke: st, umfang: a.umfang === undefined ? um : a.umfang });
    for (const [re, was] of NOCHNICHT) if (re.test(s)) return mit({ typ: 'nochnicht', was, umfang: null });

    /* Schnitt */
    if (!THEMA.test(s) && !klage.length) {
      // „nicht raus“, „bitte nicht schneiden“: bleibt drin
      if (U(/\b(nicht|nie) (raus|weg|schneiden|streichen|löschen|rausschneiden|wegschneiden|rausnehmen|entfernen|kürzen)\b/).test(s)) { neg.ok = true; return mit({ typ: 'bleibt', umfang: null }); }
      const n = (s.match(U(/\b(?:die )?letzten (\w+) sätze\b/)) || [])[1];
      if (RAUS_FEST.test(s) || (RAUS.test(s) && !U(/^vergiss es\b/).test(s) && s.split(' ').every(w => RAUS_OK.has(w) || /^\d$/.test(w))))
        return mit({ typ: 'raus', n: Math.min(5, ZAHL[n] || (U(/\bsätze\b/).test(s) ? 2 : 1)), umfang: null });
      if (U(/\b(bleibt( drin)?|drin ?lassen|drinlassen|behalten|stehen lassen|lass das drin|soll drin bleiben)\b/).test(s)) return mit({ typ: 'bleibt', umfang: null });
      // Mit einem fremden Wort im Teil lieber nicht: „geh mal nach vorne“ setzt keinen Satz an den Anfang
      if (!ctx.fremd && U(/\b(als (einstieg|hook|intro|anfang|aufhänger)|(ist|wird) (mein|der|unser) (einstieg|hook|intro|aufhänger)|an den anfang|nach vorne|damit anfangen|zum einstieg|ganz vorne hin|vor(ne)? hin)\b/).test(s)) return mit({ typ: 'einstieg', umfang: null });
    }
    /* Übergang an diesem Schnitt */
    if (U(/\b(schwarzblende|ins schwarze|abblende|schwarz abblenden)\b/).test(s)) return mit({ typ: 'uebergang', art: 'blende', umfang: null });
    if (U(/\b(lichtleck|light ?leak|lichtblitz)\b/).test(s)) return mit({ typ: 'uebergang', art: 'licht', umfang: null });
    if (U(/\b(zoomübergang|zoom übergang|übergang mit zoom|zoom blende|mit zoom (überblenden|übergang|blende|blenden)|zoom überblenden)\b/).test(s)) return mit({ typ: 'uebergang', art: 'zoom', umfang: null });
    if (U(/\b(wischer|wisch|wischen|wischblende)\b/).test(s)) return mit({ typ: 'uebergang', art: 'wisch', umfang: null });
    if (U(/\b(blitz|flash)\b/).test(s)) return mit({ typ: 'uebergang', art: 'blitz', umfang: null });
    if (U(/\b(schieben|reinschieben|schiebeblende)\b/).test(s)) return mit({ typ: 'uebergang', art: 'schieben', umfang: null });
    if (U(/\b(harter schnitt|harten schnitt|hart schneiden|(ohne|kein|keine|keinen) (übergang|blende|überblendung|effekt am schnitt)|(übergang|blende|überblendung|wischer|blitz) (wieder |bitte |hier )?(weg|raus|aus))\b/).test(s)) { neg.ok = true; return mit({ typ: 'uebergang', art: 'keiner', umfang: null }); }
    if (U(/\b(überblendung|überblenden|blende|übergang|crossfade|weich überblenden|weicher übergang)\b/).test(s)) return mit({ typ: 'uebergang', art: 'ueber', umfang: null });

    /* Untertitel und Musik */
    if (U(/\buntertitel\b/).test(s)) {
      // „keine Untertitel“, „Untertitel nicht mehr“: aus. „Untertitel nicht ausblenden“ meint das Gegenteil und bleibt unverstanden
      if (U(/\b(ohne|keine|kein)\b/).test(s) || U(/\bnicht mehr( (zeigen|anzeigen|einblenden|sehen))?$/).test(s0)) { neg.ok = true; return mit({ typ: 'untertitel', an: false, umfang: 'alles' }); }
      if (U(/\b(aus|weg|ausblenden|ausmachen|abschalten|ausschalten|raus)\b/).test(s)) return mit({ typ: 'untertitel', an: false, umfang: 'alles' });
      // Beschwerde zuerst: „zu klein“ heißt größer
      if (U(/\b((?<!nicht )zu|nicht (ganz |mehr )?so) klein\b/).test(s0)) { neg.ok = true; return mit({ typ: 'untertitel', groesse: 1, umfang: 'alles' }); }
      if (U(/\b((?<!nicht )zu|nicht (ganz |mehr )?so) (groß|gross)\b/).test(s0)) { neg.ok = true; return mit({ typ: 'untertitel', groesse: -1, umfang: 'alles' }); }
      if (U(/\b(größer|groß|grösser)\b/).test(s)) return mit({ typ: 'untertitel', groesse: 1, umfang: 'alles' });
      if (U(/\b(kleiner|klein)\b/).test(s)) return mit({ typ: 'untertitel', groesse: -1, umfang: 'alles' });
      if (U(/\b(an|ein|einblenden|wieder|einschalten)\b/).test(s)) return mit({ typ: 'untertitel', an: true, umfang: 'alles' });
    }
    if (U(/\bmusik\b/).test(s)) {
      if (U(/\b(ohne|keine|kein)\b/).test(s) || U(/\bnicht mehr( (spielen|abspielen|laufen lassen))?$/).test(s0)) { neg.ok = true; return mit({ typ: 'musik', mal: 0, umfang: 'alles' }); }
      if (U(/\b(aus|weg|stopp|stop|raus|ausmachen|ausschalten|abschalten)\b/).test(s)) return mit({ typ: 'musik', mal: 0, umfang: 'alles' });
      if (U(/\b((?<!nicht )zu laut|nicht (ganz |mehr )?so laut|weniger laut)\b/).test(s0)) { neg.ok = true; return mit({ typ: 'musik', mal: [0.75, 0.55, 0.35][st - 1], umfang: 'alles' }); }
      if (U(/\b((?<!nicht )zu leise|nicht (ganz |mehr )?so leise)\b/).test(s0)) { neg.ok = true; return mit({ typ: 'musik', mal: [1.3, 1.6, 2][st - 1], umfang: 'alles' }); }
      if (U(/\b(lauter|mehr|hoch|rauf)\b/).test(s)) return mit({ typ: 'musik', mal: [1.3, 1.6, 2][st - 1], umfang: 'alles' });
      if (U(/\b(leiser|weniger|runter|zurück|dezenter)\b/).test(s)) return mit({ typ: 'musik', mal: [0.75, 0.55, 0.35][st - 1], umfang: 'alles' });
      if (U(/\b(an|rein|dazu|ein|unterlegen|drunter)\b/).test(s)) return mit({ typ: 'musik', an: true, umfang: 'alles' });
    }
    // „die Musik ist zu laut, leiser bitte“: der zweite Teil meint noch die Musik
    if (ctx.musik && U(/^(bitte |mach |mal |etwas |ein bisschen )*(leiser|lauter)( bitte| machen)*$/).test(s0)) return mit({ typ: 'musik', mal: /leiser/.test(s0) ? [0.75, 0.55, 0.35][st - 1] : [1.3, 1.6, 2][st - 1], umfang: 'alles' });
    /* Stil und Tempo der ganzen Automatik */
    const sm = s.match(U(/\b(kino|tiktok|reel|reels|shorts|podcast|doku|dokumentation) ?stil\b/)) || s.match(U(/\b(?:stil|stil wie(?: bei| eine| ein| im)?|wie(?: bei| auf| ein| eine)?|im stil von|als) (kino|tiktok|reel|reels|shorts|podcast|doku|dokumentation)\b/));
    if (sm) return mit({ typ: 'stil', stil: STIL[sm[1]], umfang: 'alles' });
    if (U(/\b((schneller|knapper|enger|straffer|zackiger|härter|mehr) (schneiden|geschnitten|kürzen|gekürzt)|schneid(e)? (enger|knapper|schneller|straffer)|mehr tempo|tempo (hoch|rauf)|mehr rausschneiden|schnellerer schnitt)\b/).test(s)) return mit({ typ: 'menge', menge: 'mehr', umfang: 'alles' });
    if (U(/\b((lockerer|ruhiger|langsamer|weniger|sanfter) (schneiden|geschnitten|kürzen|gekürzt)|schneid(e)? (lockerer|ruhiger|langsamer)|mehr luft|mehr pausen|weniger tempo|weniger rausschneiden|ruhigerer schnitt)\b/).test(s)) return mit({ typ: 'menge', menge: 'weniger', umfang: 'alles' });

    /* Kamera: Bildausschnitt */
    if (U(/\b(zoom hier|punch( in)?|ruckzoom|ruck zoom|kurz ran|reinzucken|zoom kurz)\b/).test(s)) return mit({ typ: 'zoom', z: [1.1, 1.16, 1.24][st - 1], umfang: 'satz' });
    if (U(/\b(ganz nah|sehr nah|extrem nah|ganz dicht|detail|detailaufnahme|großaufnahme|ganz groß|super nah)\b/).test(s)) return mit({ typ: 'zoom', z: 1.5 });
    if (U(/\b(nicht (mehr |ganz )?so (nah|dicht|eng)|weniger (nah|dicht|eng)|(ohne|kein|keinen) zoom|zoom (aus|weg))\b/).test(s0)) { neg.ok = true; return mit({ typ: 'zoom', z: 1 }); }
    if (U(/\b(weniger zoom|zoom (weniger|runter|zurücknehmen|rausnehmen)|zoom (wieder |bitte )?normal|weg mit (dem )?zoom|weg (vom|von dem|von meinem) gesicht|weg von mir)\b/).test(s)) return mit({ typ: 'zoom', z: 1 });
    if (U(/\b(weiter weg|weiter raus|rauszoomen|raus zoomen|zoom (wieder |bitte |jetzt )?(raus|out|zurück|weg)|(wieder|bitte) (raus|zurück) ?zoomen|totale|halbtotale|wieder weit|zurück zoomen|zurückzoomen|normale größe|normaler ausschnitt|ganzes bild)\b/).test(s)) return mit({ typ: 'zoom', z: 1 });
    if (U(/\b(näher( ran| dran)?|ran ?zoomen|reinzoomen|rein zoomen|zoom (rein|ran|in)|nahaufnahme|nah ran|close ?up|enger|dichter( ran)?|ran (an|ans) (mich|das gesicht|gesicht)|ran ans gesicht|(gesicht|kopf|mich) (bitte |etwas |viel )?(größer|grösser|näher)|größer ins bild|ran|zoom)\b/).test(s)) return mit({ typ: 'zoom', z: [1.15, 1.3, 1.5][st - 1] });
    if (U(/\b(betonen|betont|hervorheben|hervorgehoben)\b/).test(s)) return mit({ typ: 'zoom', z: [1.1, 1.16, 1.24][st - 1], umfang: 'satz', betonen: true });

    /* Look und Farbe */
    if (U(/\b((kein|nicht mehr|nicht|ohne) (schwarzweiss|schwarz weiss)|schwarzweiss (aus|weg|beenden|ende))\b/).test(s)) { neg.ok = true; return mit({ typ: 'look', farbe: true }); }
    if (U(/\b(wieder (in )?farbe|in farbe|farbe zurück|farben zurück|wieder farbig|farbig|zurück zu(r)? farbe|wieder bunt|zurück in farbe)\b/).test(s)) return mit({ typ: 'look', farbe: true });
    // „natürlich“, „normal“, „neutral“, „original“ nur mit Zusammenhang („wieder natürlich“, „Farben normal“) oder allein
    // („normal“, „neutral“, „original“). „ja natürlich“ und „natürlich näher ran“ setzen nichts zurück
    if (U(/\b(alles normal|(wieder|zurück zu|zurück auf|zurück zum) (natürlich\w*|normal\w*|neutral\w*|original\w*)|(farbe|farben|look|bild|video) (wieder |bitte |ganz )?(natürlich|normal|neutral|original)|(natürlich|normal|neutral|original)(e|er|en|es)? (farbe|farben|look|bild)|(\w*look|filter|effekt)( \w+)? (zurück|aus|weg|normal|raus)|(ohne|kein|keinen) (look|filter|effekt)|zurücksetzen)\b/).test(s)
      || allein(s, x => ['normal', 'neutral', 'original', 'natur'].includes(x))) {
      // „wieder normal schneiden“, „Musik wieder normal“: das meint nicht die Farbe
      if (U(/\b(schneiden|schneid|schnitt|geschnitten|tempo|sprechen|reden|musik|untertitel|ton|lautstärke|text|titel)\b/).test(s)) return null;
      neg.ok = true; return mit({ typ: 'look', reset: true });
    }
    if (U(/\b(ohne farbe|farblos)\b/).test(s)) neg.ok = true;
    // „Schwarzweiß wieder aus“, „Kinolook bitte weg“: ein Look mit „aus“ endet hier, er beginnt nicht
    const lookAus = U(/\b(aus|weg|raus|beenden|ende|ausschalten|ausmachen|abschalten|rausnehmen|wegnehmen)\b/).test(s);
    const lk = klage.length ? null : lookVon(s), name = lk && lk.name;
    if (name) return mit(lookAus && !U(/\bfarbe (ganz |komplett )?(raus|weg|aus)\b/).test(s) ? (name === 'sw' || name === 'swweich' ? { typ: 'look', farbe: true } : { typ: 'look', reset: true }) : { typ: 'look', look: name, ...(lk.schwach ? { schwach: true } : {}) });
    const d = {};
    // Beschwerde zuerst: „zu warm“ heißt kühler, nicht wärmer
    for (const [, k, v] of klage) if (d[k] === undefined) d[k] = v;
    if (klage.length) { neg.ok = true; return mit({ typ: 'look', d }); }
    // Richtung auch mit Abstand: „Kontrast bitte runter“, „den Kontrast ein wenig rausnehmen“
    if (U(/\bkontrast\b/).test(s) && (RUNTER.test(s) || HOCH.test(s))) d.con = RUNTER.test(s) ? -1 : 1;
    else if (U(/\bhelligkeit\b/).test(s) && (RUNTER.test(s) || HOCH.test(s))) d.exp = RUNTER.test(s) ? -1 : 1;
    else if (U(/\b(farben|sättigung)\b/).test(s) && (RUNTER.test(s) || HOCH.test(s))) d.sat = RUNTER.test(s) ? -1 : 1;
    else if (U(/\bwärme\b/).test(s) && RUNTER.test(s)) d.temp = -1;
    if (Object.keys(d).length) return mit({ typ: 'look', d });
    if (U(/\b(mehr kontrast|kontrast (hoch|rauf|höher|mehr|stärker|verstärken|anheben|rein)|kontrastreicher|knackiger|mehr punch|mehr tiefe|härter)\b/).test(s)) d.con = 1;
    else if (U(/\b(weniger kontrast|kontrast (runter|raus|weniger|niedriger|schwächer|absenken)|flacher|kontrastärmer|softer|weicher)\b/).test(s)) d.con = -1;
    else if (allein(s, x => x === 'kontrast')) d.con = 1;
    if (U(/\b(heller|mehr licht|aufhellen|helligkeit (hoch|rauf|mehr)|lichter|freundlicher)\b/).test(s)) d.exp = 1;
    else if (U(/\b(dunkler|weniger licht|abdunkeln|helligkeit (runter|weniger)|düsterer|düster)\b/).test(s)) d.exp = -1;
    if (U(/\b(wärmer|warm|warmes|warme|warmen|wärme|gelblicher|sonniger|sommerlicher)\b/).test(s)) d.temp = 1;
    else if (U(/\b(kälter|kühler|kalt|kaltes|kalte|kühl|kühles|kühle|bläulicher|blauer|winterlicher)\b/).test(s)) d.temp = -1;
    if (U(/\b(kräftiger|kräftigere farben|mehr farbe|mehr farben|bunter|satter|satte farben|farbiger|knalliger|leuchtender|lebendiger|farbintensiver|farben? (hoch|rauf|mehr|kräftiger|stärker)|mehr sättigung|sättigung (hoch|rauf|mehr|rein))\b/).test(s)) d.sat = 1;
    else if (U(/\b(blasser|weniger farbe|weniger farben|entsättigt|entsättigen|gedeckter|gedeckte farben|fahler|ausgewaschen|farben? (runter|raus|weniger|zurück|reduzieren|schwächer)|weniger sättigung|sättigung (runter|raus|weniger))\b/).test(s)) d.sat = -1;
    if (Object.keys(d).length) return mit({ typ: 'look', d });
    return null;
  }

  // Wörter, die in einer Ansage vorkommen dürfen: alles aus den Regeln oben und kleine Wörter. Ein Teil mit zwei fremden
  // Wörtern ist ein normaler Satz („Licht war heller als gedacht“), keine Ansage
  const KLEIN = 'bitte jetzt mal einmal noch doch ganz ganze ganzen gesamte so also hier da dort das die der den dem des ein eine einen einem einer es mich mir uns wir ' +
    'ich du ihr man mach mache machen macht gib gebt mit von vom zum zur in im ins an am ans auf aus für fürs fuer bei bis ab nach vor über unter und oder aber dann ' +
    'sowie plus auch nur kurz etwas bisschen wenig viel sehr stark deutlich richtig leicht wieder mehr weniger bild bilder video videos szene stelle stellen satz ' +
    'sätze teil gesicht person sprecher ok okay ja nein nicht kein keine danke gerne schön eben gerade vorhin davor danach sofort dieser diesen diese dieses dies ' +
    'nun alles insgesamt look farbe farben licht ton kamera schnitt regie einstellung ausschnitt bitteschön lass lasst lassen soll sollte setz setzen bisserl ' +
    'tick ran rein raus hoch runter mal zwei drei vier fünf eins ersten letzten letzte nächsten nächste folgenden kinostil tiktokstil reelstil podcaststil dokustil';
  let KENNE = null;
  // Bekannt ist, was in den Regeln steht: die Muster in regel0 (ohne Kommentare und Namen im Code) und die Listen
  const muster = f => [...f.toString().replace(/\/\/[^\n]*/g, ' ').matchAll(/U\(\/(.*?)\/\)/g)].map(m => m[1]).join(' ');
  const kenne = () => KENNE || (KENNE = new Set([muster(regel0)].concat([KLEIN, Object.keys(LOOKWORT).join(' '), LOOKNAH.source, RAUS.source, [...RAUS_OK].join(' '), RAUS_FEST.source, [...LEERWORT].join(' '), LEISE.source, LAUT.source, AB.source, ALLES.source, SATZ.source, NEG.source, THEMA.source, RUNTER.source, HOCH.source, ...KLAGE.map(([r]) => r.source),
    ...LOOKS.map(([r]) => r.source), ...NOCHNICHT.map(([r]) => r.source), Object.keys(STIL).join(' '), [...TEXTWORT, ...TEXTFUELL].join(' '), VOKAB.join(' ')])
    .join(' ').toLowerCase().match(/\p{L}{2,}/gu)));
  const fremd = teil => teil.filter(t => !kenne().has(t) && !/^\d+$/.test(t) && t.length > 1).length;

  // Die Anweisung nach dem Auslöser verstehen. raw: geschriebene Wörter (für Text). o.stark: deutlich abgesetzt
  // Ergebnis: { aktionen, offen (nicht verstandene Teile), unbekannt (fremde Wörter außerhalb eines Texts) }
  function verstehen(raw, o = {}) {
    raw = raw.filter(zaehlt);
    let T = raw.map(r => kanon2(tok(r)));
    // Endwort („und bitte“, „danke“) gehört zur Ansage, ist aber keine Anweisung
    for (const e of ENDE) if (T.length > e.length && e.every((w, q) => T[T.length - e.length + q] === w)) { T = T.slice(0, -e.length); raw = raw.slice(0, -e.length); break; }
    const aktionen = [], offen = [];
    if (!T.length) return { aktionen, offen, unbekannt: 0 };
    T = ausAlsRaus(T.map(t => VERHOERT[t] || t));
    // „Redi, Wild 2.“, „Redi will 2 und das ist …“: Whisper hört „Bild“ vor einer Nummer oft als „Wild“ oder „will“ (Messläufe 69 und
    // 82, natürliche Stimme). Nur als erstes Wort der ganzen Ansage, direkt vor einer Nummer bis 20, und nur, wenn danach Schluss ist
    // oder ein neuer Satzteil beginnt („Regie will zwei Takes“ bleibt ein Satz). Die Schreibweise wird mit berichtigt, damit die
    // Teile der Ansage (kernEnde) dasselbe lesen (V20)
    if (!o.rest && raw.length >= 2 && raw.length === T.length && ['wild', 'will', 'wilt', 'bilt', 'pild'].includes(T[0])) {
      const z = zahlVon(T[1]);
      if (z != null && z >= 1 && z <= 20 && !['ein', 'eine', 'einen', 'einer'].includes(T[1]) &&
        (T.length === 2 || /[,.;:!?…]["“”»)]*$/.test(raw[1]) || ['und', 'bitte', 'danke', 'so', 'also', 'okay', 'ok', 'jetzt', 'dann', 'das', 'hier', 'da'].includes(T[2]))) {
        T = ['bild', ...T.slice(1)]; raw = ['Bild' + ((String(raw[0]).match(/[,.;:!?…]+$/) || [''])[0]), ...raw.slice(1)];
      }
    }
    // Ohne Punkt und ohne Pause weitergeredet („Regie, Bild zwei und das ist mein Kater …“, „Regie, das eben raus so, weiter
    // geht es …“): Steht vorn eine ganze Ansage aus dem Kern, endet sie dort (V19). Zuerst geprüft: Sonst gälte der Rest als
    // Name des Bildes. Ein „Danke“ oder eine lange Pause braucht es dafür nicht.
    if (!o.rest) { const k = kernEnde(T, raw, o); if (k) return k; }
    // Schneiden nach der Uhr, Bereiche, Videos: ganze Ansagen mit eigenen Regeln
    const sv = sonder(T, raw, o.namen); if (sv) return { aktionen: sv, offen: [], unbekannt: 0, bis: null };
    // „Regie: zurück und so geht es weiter“: nur deutlich abgesetzt (Doppelpunkt, Punkt, Pause), sonst ist „Regie, zurück in
    // die Zukunft …“ ein normaler Satz
    // Ebenso, wenn gerade etwas offen ist: Läuft ein „ab hier raus“, wird „ab hier wieder“ auch ohne deutliches Absetzen
    // erkannt (sonst fehlt der Rest der Aufnahme); läuft eine Einblendung, ebenso „zurück“.
    // Nicht, wenn danach selbst eine Ansage steht („ab hier wieder mehr Kontrast“: Das ist die Farbe ab hier, kein „wieder rein“).
    // Und nur, wenn danach wirklich ein Satz weitergeht (mindestens vier Wörter): „ab hier wieder mit Musik“ ist eine Ansage.
    if (!o.rest) for (let L = 1; L <= 5 && L < T.length - 3; L++) {
      const kurz = sonder(T.slice(0, L), raw.slice(0, L));
      // („weiter geht es mit …“ ist ein Satz: Für „wieder rein“ muss „wieder“ oder „ab hier“ dabei sein)
      if (kurz && ((kurz[0].typ === 'zurueck' && (o.stark || o.laeuft)) || (kurz[0].typ === 'rein' && (o.stark || o.offen || (T.slice(0, L).includes('wieder') && (T[0] === 'ab' || T[0] === 'von'))) && (o.offen || T.slice(0, L).some(t => t === 'wieder' || t === 'ab')))) && !SATZVERB.has(T[L]) && !['in', 'zu', 'zur', 'zum', 'nach', 'an', 'auf'].includes(T[L])) { if (verstehen(raw.slice(L), { namen: o.namen, rest: true }).aktionen.length) break; return { aktionen: kurz, offen: [], unbekannt: 0, bis: L }; }
    }
    // Text: alles nach dem Textwort ist der Inhalt, auch „und“ und Kommas. Nur mit deutlichem Zeichen („Text:“,
    // „Text einblenden …“ oder abgesetzter Ansage), sonst ist „Text und Bild passen“ ein normaler Satz
    const p = T.findIndex((t, q) => TEXTWORT.has(t) && q <= 6 && !(t === 'titel' && T[q - 1] === 'den'));
    let inhalt = null, art = null, vorne = T;
    if (p >= 0 && !T.includes('untertitel') && (o.stark || /[:,–—-]$/.test(raw[p]) || TEXTFUELL.has(T[p + 1]) || T[p] === 'einblenden')) {
      let q = p + 1; while (q < T.length && TEXTFUELL.has(T[q]) && q - p <= 3) q++;
      // „schreib hier hin: Das ist wichtig“: nach einem Doppelpunkt kurz hinter dem Textwort beginnt der Inhalt
      const dp = raw.findIndex((r, x) => x >= p && x <= p + 4 && x < raw.length - 1 && /:$/.test(r)); if (dp >= 0) q = dp + 1;
      // „Titel raus“, „Text weg“: kein Text mit dem Inhalt „Raus“ (bleibt unverstanden und steht in der Liste)
      const keinText = dp < 0 && T.slice(q).length > 0 && T.slice(q).every(t => KEINTEXT.has(t));
      const txt = keinText ? '' : raw.slice(q).join(' ').replace(/^[\s:–—-]+/, '').replace(/\s+/g, ' ').trim();
      if (txt && /\p{L}/u.test(txt)) {
        art = ['titel', 'überschrift'].includes(T[p]) ? 'titel' : ['abspann', 'schlusstext'].includes(T[p]) ? 'abspann' : 'text';
        inhalt = txt.charAt(0).toLocaleUpperCase('de-DE') + txt.slice(1);
        vorne = T.slice(0, p);
        const v = vorne.join(' ');
        if (art === 'text' && /(^| )(am|zum|ganz am) (ende|schluss)( |$)/.test(v)) { art = 'abspann'; vorne = []; }
        // „blende den Text ein“, „zeig mal den Text“: das Verb gehört zum Text, kein Übergang
        else if (/^((blende|blend|zeig|zeige|mach|bitte|mal|jetzt|hier|den|die|das|einen|eine|noch|dann)( |$))+$/.test(v + ' ')) vorne = [];
      }
    }
    // Teile: „etwas wärmer und heller, ab hier Schwarzweiß“
    // Je Teil die Stellen seiner Wörter (für das Ende der Ansage, siehe unten)
    const teile = []; let cur = [];
    vorne.forEach((t, q) => {
      const schnitt = ['und', 'dann', 'sowie', 'plus', 'außerdem', 'ausserdem', 'danach'].includes(t) && cur.length;
      if (schnitt) { teile.push(cur); cur = []; return; }
      cur.push(q); if (/,$/.test(raw[q] || '') && q < vorne.length - 1) { teile.push(cur); cur = []; }
    });
    if (cur.length) teile.push(cur);
    const ctx = {}, art0 = [];   // je Teil: 'ja' (verstanden), 'erzählt' (klingt nach normalem Satz), 'offen', 'leer'
    let unbekannt = 0;
    for (const stellen of teile) {
      const teil = stellen.map(q => vorne[q]), s = teil.join(' '), u = fremd(teil); unbekannt += u;
      // „heller, aber nicht zu hell“: eine Grenze für die Anweisung davor (nur etwas), allein nicht verstanden
      if (/^((aber|und|bitte|nur|doch) )*nicht (all)?zu \p{L}+( bitte)?$/u.test(s)) {
        const last = aktionen[aktionen.length - 1];
        if (last && last.typ === 'look' && last.d) { last.staerke = 1; ctx.staerke = 1; art0.push('ja'); } else { offen.push(s); art0.push('offen'); }
        continue;
      }
      // Nachgeschoben: „Zoom rein, aber nur kurz“, „wärmer, aber nur ein bisschen“ ändern die Anweisung davor
      const nach = s.replace(/^((aber|und|bitte|doch|nur|dafür) )+/, ''), last = aktionen[aktionen.length - 1];
      if (last && ['look', 'zoom'].includes(last.typ) && !last.betonen && nach) {
        const ganz = re => { const m = nach.match(re); return !!m && m[0].length === nach.length; };
        const nurKurz = ganz(SATZ) || ganz(U(/\b(kurz|für (diesen|den nächsten|den folgenden) satz|für einen moment|einen moment)\b/));
        const um = nurKurz ? 'satz' : ganz(AB) ? 'ab' : ganz(ALLES) ? 'alles' : null, st = ganz(LEISE) ? 1 : ganz(LAUT) ? 3 : 0;
        if (um) { last.umfang = um; art0.push('ja'); continue; }
        if (st && (last.d || [1.15, 1.3, 1.5].includes(last.z))) { last.staerke = st; if (last.z) last.z = [1.15, 1.3, 1.5][st - 1]; art0.push('ja'); continue; }
      }
      ctx.fremd = u;
      const a = u >= 2 ? null : regel(s, ctx);
      if (a) {
        // „freundlicher und heller“: zweimal dasselbe zählt einmal (sonst doppelte Wirkung)
        if (!aktionen.some(x => sig(x) === sig(a))) aktionen.push(a);
        if (a.typ === 'musik') ctx.musik = true;
        // „etwas wärmer und heller“: Stärke und Umfang gelten für die folgenden Teile mit
        if (LAUT.test(s) || LEISE.test(s)) ctx.staerke = a.staerke;
        if (SATZ.test(s) || ALLES.test(s) || AB.test(s)) ctx.umfang = a.umfang;
        art0.push('ja');
      } else if (!/^(ab hier|ab jetzt|bitte|ok|okay|so|also|und|jetzt|hier|mal|noch|doch|ja|äh|ähm)( (ab hier|ab jetzt|bitte|ok|okay|so|also|und|jetzt|hier|mal|noch|doch|ja|äh|ähm))*$/.test(s)) {
        offen.push(s); art0.push(teil.some(t => AUSSAGE.has(t) || WEITER.has(t)) ? 'erzählt' : 'offen');   // fremde Wörter allein reichen nicht: „und zeige die Hände“ ist eine Anweisung
      } else { if (U(/\b(ab hier|ab jetzt)\b/).test(s)) ctx.umfang = 'ab'; art0.push('leer'); }
    }
    // Ohne Pause weitergeredet („Regie näher ran und dann zeige ich euch den nächsten Schritt“): Die Ansage endet nach dem
    // letzten verstandenen Teil. Was danach nur erzählt wird, gehört nicht dazu und bleibt im Video
    let bis = null;
    const letzter = art0.lastIndexOf('ja');
    if (!inhalt && letzter >= 0 && letzter < teile.length - 1 && art0.slice(letzter + 1).every(x => x === 'erzählt')) {
      const weg = teile.slice(letzter + 1);
      bis = teile[letzter][teile[letzter].length - 1] + 1;
      for (const st of weg) { const t = st.map(q => vorne[q]); unbekannt -= fremd(t); const i = offen.lastIndexOf(t.join(' ')); if (i >= 0) offen.splice(i, 1); }
    }
    if (inhalt) aktionen.push({ typ: art, text: inhalt.slice(0, 200), umfang: null, staerke: 2 });
    return { aktionen, offen, unbekannt, bis };
  }

  // Wie viele Wörter ab Stelle L gehören noch zu einer ganzen Ansage aus dem Kern (typ)? „Bild zwei | zehn Sekunden lang“,
  // „| groß“, „| einblenden“, „| danke“. { s: Anzahl, dauer: es war eine Dauer, nur: ändert nichts } – s: 0, wenn das Wort nicht mehr dazugehört
  function nachKern(T, L, typ, raw) {
    const t = T[L], t2 = T[L + 1]; if (t == null) return { s: 0 };
    // Ein großgeschriebenes Wort ohne Satzzeichen davor beginnt den nächsten Satz („… Bild zwei Groß ist der Garten nicht“,
    // „… Bild drei Einblenden kann man das auch später“). Die Spracherkennung schreibt so nur den Anfang eines Satzes groß.
    // „Bitte“ und „Danke“ beginnen ihn auch vor einer Aufforderung („bitte abonniert“) oder als Dank an jemanden („danke an alle“)
    // (nach einem Punkt ist der erste Buchstabe ohnehin groß: Das prüft kernAnhang)
    const R0 = raw[L] || '', zu = /[,.;:!?…]$/.test(R0), gross = /^\p{Lu}/u.test(R0) && !zu && !satzEnde(raw[L - 1] || '');
    const klein2 = !/^\p{Lu}/u.test(raw[L + 1] || '');
    if (t === 'danke') return t2 != null && !zu && DANK_AN.has(t2) && klein2 ? { s: 0 } : { s: t2 === 'schön' && klein2 ? 2 : 1, nur: true };
    if (NACHWORT.has(t)) return t === 'bitte' && t2 != null && !zu && (gross || (AUFFORDERUNG.has(t2) && klein2)) ? { s: 0 } : { s: 1, nur: true };     // ändert an der Ansage nichts
    if (gross && t !== 'vollbild') return { s: 0 };
    if (typ === 'video') {
      // eine Dauer in Sekunden (höchstens zwei Minuten), auch „für zehn Sekunden“, „zehn Sekunden lang“
      // (nur bis zur Einheit: „zehn Sekunden | zurück zum Garten …“ ist eine Dauer, kein „zurück“)
      const fuer = t === 'für' ? 1 : 0, u = [0, 1, 2].find(j => EINHEIT[T[L + fuer + j]]), sp = u == null ? null : spanne(T.slice(L + fuer, L + fuer + u + 1));
      if (sp && sp.a === 0 && !sp.rueck && sp.sek <= 120) { let s = fuer + sp.b + 1; if ((T[L + s] === 'lang' || T[L + s] === 'lange') && !VERB2.has(T[L + s + 1])) s++; return { s, dauer: true }; }
      if (GROSS.has(t)) return { s: 1 };
      if (t === 'als' && (GROSS.has(t2) || t2 === 'vollbild')) return { s: 2 };
      if (V_EIN.has(t) || V_REIN.has(t)) return { s: 1 };
      if (t2 && FUGE.has(t + t2) && (V_EIN.has(t + t2) || V_REIN.has(t + t2))) return { s: 2 };
      // „ganz groß“, „im Vollbild“, „in groß“ (V20)
      if (['ganz', 'richtig', 'sehr', 'schön'].includes(t) && GROSS.has(t2)) return { s: 2 };
      if (['im', 'in', 'ins', 'auf'].includes(t) && GROSS.has(t2)) return { s: 2 };
      // das kleine Wort am Ende („Bild zwei rein“, „… dazu“, „… zeigen“, „blende Bild zwei ein“), wenn danach ein Satzteil beginnt
      if (['rein', 'rin', 'dazu', 'drüber', 'darüber', 'drauf', 'ein', 'ab', 'zeigen', 'anzeigen'].includes(t) && neuerTeil(T, L + 1, raw, false)) return { s: 1 };
      // klein, mit oder ohne Ton, wenn danach ein Satzteil beginnt. Ein Ort (in der Ecke, oben rechts) nur, wenn der Satzteil
      // deutlich zu Ende ist („Bild zwei, links der Kater …“ beschreibt das Bild)
      const f = formLaenge(T, L, raw); if (f && neuerTeil(T, L + f, raw, T.slice(L, L + f).some(x => ORT.has(x) || x === 'ecke' || x === 'eck'))) return { s: f };
    }
    // getrennt geschrieben: „das eben raus | schneiden“
    if (typ === 'raus' && L > 0 && FUGE.has(T[L - 1] + t) && SCHNEID.has(T[L - 1] + t)) return { s: 1 };
    if (typ === 'rein' && ['rein', 'drin', 'dabei'].includes(t)) return { s: 1 };
    if (typ === 'rein' && t === 'mit' && (t2 === 'rein' || t2 === 'drin')) return { s: 2 };
    if (typ === 'rein' && (t === 'weiter' || t === 'aufnehmen') && neuerTeil(T, L + 1, raw, true)) return { s: 1 };
    if (typ === 'zurueck' && ['zu', 'zur', 'zum', 'ins'].includes(t)) return { s: 2 };
    return { s: 0 };
  }
  // Beginnt bei q ein neuer Satzteil? Ende, Satzzeichen davor, ein großgeschriebenes Wort; dazu „und“, „bitte“, „so“ … (streng)
  // oder ein Wort, mit dem ein Satz anfängt (sonst) (V20)
  function neuerTeil(T, q, raw, streng) {
    if (q >= T.length || /[,.;:!?…]["“”»)]*$/.test(raw[q - 1] || '') || /^\p{Lu}/u.test(raw[q] || '')) return true;
    return streng ? ['und', 'bitte', 'danke', 'okay', 'ok', 'so', 'also', 'jetzt', 'dann'].includes(T[q]) : SATZANFANG.has(T[q]) || NACHWORT.has(T[q]);
  }
  // Länge einer Angabe zu Ort oder Ton ab L: „klein“, „in der Ecke“, „oben rechts“, „mit Ton“, „ohne eigenen Ton“, „stumm“ (V20)
  function formLaenge(T, L, raw) {
    if (T[L] === 'mit' || T[L] === 'ohne') { const j = TON_MEIN.has(T[L + 1]) ? L + 2 : L + 1; return TONWORT.has(T[j]) ? j - L + 1 : 0; }
    if (T[L] === 'stumm' || T[L] === 'tonlos') return 1;
    let q = L; if (T[q] === 'in' || T[q] === 'im') { q++; if (['der', 'die', 'den'].includes(T[q])) q++; }
    // (bis zu drei Wörter, nicht über ein Satzzeichen oder ein großgeschriebenes Wort hinweg: „klein, links seht ihr …“)
    const a = q; while (q < T.length && q - a < 3 && (KLEINWORT.has(T[q]) || ORT.has(T[q])) && (q === a || (!/[,.;:!?…]["“”»)]*$/.test(raw[q - 1] || '') && !/^\p{Lu}/u.test(raw[q] || '')))) q++;
    return q > a ? q - L : 0;
  }
  // Ergänzt der kurze Satz nach eine ganze Ansage aus dem Kern (kopf) nur, ohne etwas Neues zu sagen? („Bild 2.“ + „10 Sekunden.“)
  function kernAnhang(kopf, nach, namen) {
    const v = verstehen(kopf, { namen, rest: true });
    if (!v.aktionen.length || v.offen.length || v.unbekannt || v.bis != null || !v.aktionen.every(x => KERN_TYP.has(x.typ))) return false;
    const raw = [...kopf, ...nach].filter(zaehlt), T = raw.map(r => { const t = kanon2(tok(r)); return VERHOERT[t] || t; }), k = kopf.filter(zaehlt).length;
    // nach einem Punkt ist der erste Buchstabe ohnehin groß
    const rawK = raw.map((r, i) => (i === k ? r.charAt(0).toLocaleLowerCase('de-DE') + r.slice(1) : r));
    let L = k; const typ = v.aktionen[0].typ;
    while (L < T.length) { const x = nachKern(T, L, typ, rawK); if (!x.s || L + x.s > T.length) return false; L += x.s; }
    const v2 = verstehen(raw, { namen, rest: true });
    return v2.aktionen.length > 0 && !v2.offen.length && !v2.unbekannt && v2.aktionen.every(x => KERN_TYP.has(x.typ));
  }
  // Endet vorn in T eine ganze Ansage aus dem Kern, und danach geht ein gewöhnlicher Satz weiter? → wie verstehen mit bis, sonst null
  function kernEnde(T, raw, o) {
    const n = T.length; if (n < 2 || ZURUECK.test(T.join(' '))) return null;
    const voll = L => {
      if (L < 1 || L > n) return null;
      const v = verstehen(raw.slice(0, L), { namen: o.namen, rest: true });
      return v.aktionen.length && !v.offen.length && !v.unbekannt && v.bis == null && v.aktionen.every(x => KERN_TYP.has(x.typ)) ? v : null;
    };
    let L = 0; for (let q = 1; q < Math.min(n, 12) && !L; q++) if (voll(q)) L = q;
    if (!L) return null;
    // Ein einzelnes Wort ist zu wenig („Regie: raus aus dem Bild“, „weg vom Gesicht“, „vergiss es“): Da geht die Ansage weiter.
    // Nur „zurück“ allein (mit eigenen Bedingungen, siehe unten)
    const kernWoerter = T.slice(0, L).filter(t => !NACHWORT.has(t) && !['mal', 'jetzt', 'so', 'okay', 'ok', 'also', 'und', 'nun', 'äh', 'ähm'].includes(t)).length;
    if (kernWoerter < 2 && voll(L).aktionen[0].typ !== 'zurueck') return null;
    // Endet sie etwas später an ihrem Tätigkeitswort („nächstes Bild von meinem Kater einblenden“), gilt das spätere Ende. Nach dem
    // Tätigkeitswort gehört nur noch dazu, was nachKern kennt: „Video zwei reinschneiden | als nächstes kommen die Bohnen“
    for (let q = Math.min(n, L + 7); q > L; q--) {
      const t = T[q - 1], f = q >= 2 ? T[q - 2] + t : '';
      // (nicht, wenn danach ein Verb steht: Dann beginnt mit diesem Wort der nächste Satz, „… das eben raus. Raus geht es …“)
      if ((SCHLUSS.has(t) || V_EIN.has(t) || V_REIN.has(t) || (FUGE.has(f) && SCHLUSS.has(f))) && !VERB2.has(T[q]) && voll(q)) { L = q; break; }
    }
    // „Bild zwei ausblenden, jetzt wird gekocht“, „Bild zwei wieder weg und …“: Das Wegnehmen gehört dazu, sonst käme das Gegenteil heraus
    for (let q = Math.min(n, L + 3); q > L; q--) if ((/^(ausblenden|rausnehmen|wegnehmen)$/u.test(T[q - 1]) || (T[q - 2] === 'wieder' && /^(weg|raus)$/u.test(T[q - 1]))) && !VERB2.has(T[q]) && ZURUECK.test(T.slice(0, q).join(' '))) { L = q; break; }
    if (L === n) return null;                                    // alles zusammen ist die Ansage: nichts abzuschneiden
    let v = voll(L); const typ = v.aktionen[0].typ;
    for (;;) {
      const x = nachKern(T, L, typ, raw); if (!x.s || L + x.s > n) break;
      const nx = T[L + x.s];
      // „zehn Sekunden später …“ ist der nächste Satz (ohne Satzzeichen dazwischen)
      if (nx != null && x.dauer && ZEIT_WEITER.has(nx) && !/[,.;:!?…]$/.test(raw[L + x.s - 1] || '') && !/^\p{Lu}/u.test(raw[L + x.s] || '')) break;
      // „Das nächste Video einblenden kann die App …“: Steht nach dem Tätigkeitswort ein Verb, ist es ein Satz über das Schneiden
      if (nx != null && VERB2.has(nx)) { if (V_EIN.has(T[L]) || V_REIN.has(T[L]) || SCHLUSS.has(T[L]) || (x.s === 2 && FUGE.has(T[L] + T[L + 1]))) return null; break; }
      if (L + x.s === n) { if (x.nur || voll(n)) return null; break; }   // reicht bis zum Ende: alles zusammen ist die Ansage
      const v2 = x.nur ? v : voll(L + x.s); if (!v2) break;
      L += x.s; v = v2;
    }
    if (L >= n || VERB2.has(T[L])) return null;                  // „Das Video einblenden war eine gute Idee.“, „… rausschneiden wollte sie nie“
    // „… Video einblenden zu sagen“, „… das eben raus genannt“: Die Ansage ist Teil eines Satzes
    if ((T[L] === 'zu' && /\p{L}{2,}en$/u.test(T[L + 1] || '')) || (/^ge\p{L}{3,}(t|en)$/u.test(T[L]) && !kenne().has(T[L]))) return null;
    // zurück und wieder: nur deutlich abgesetzt oder wenn gerade etwas offen ist, und nur, wenn danach wirklich ein Satz
    // weitergeht (sonst ist „Regie, zurück in die Zukunft …“ ein Satz und „ab hier wieder mit Musik“ eine Ansage)
    if (typ === 'zurueck' || typ === 'rein') {
      // „Bild zwei ausblenden, jetzt wird gekocht“ nennt eine Nummer: eindeutig, auch mit kurzem Satz dahinter. Läuft keins, sagt die Regie es
      const nummer = typ === 'zurueck' && T.slice(0, L).some((t, q) => (FOTOWORT.has(t) || VIDEOWORT.has(t)) && zahlVon(T[q + 1]) != null);
      if ((n - L < 4 && !nummer) || ['in', 'zu', 'zur', 'zum', 'nach', 'an', 'auf'].includes(T[L])) return null;
      if (typ === 'zurueck' && !(o.stark || o.laeuft || nummer)) return null;
      if (typ === 'rein' && !(o.stark || o.offen || (T.slice(0, L).includes('wieder') && (T[0] === 'ab' || T[0] === 'von')))) return null;
    }
    // Der Rest ist selbst eine ganz verstandene Ansage („Bild zwei und mehr Kontrast“): dann alles zusammen lesen
    const r0 = ['und', 'dann', 'danach'].includes(T[L]) ? 1 : 0, vr = verstehen(raw.slice(L + r0), { namen: o.namen, rest: true });
    // („… und so weiter“: „weiter“ ohne offenes „ab hier raus“ und „zurück“ ohne laufende Einblendung sind keine Ansage) (V20)
    if (vr.aktionen.length && !vr.offen.length && !vr.unbekannt && !vr.aktionen.some(x => ['text', 'titel', 'abspann'].includes(x.typ)) &&
      !vr.aktionen.every(x => (x.typ === 'rein' && !o.offen) || (x.typ === 'zurueck' && !o.laeuft))) return null;
    const rw = T.slice(L), rs = rw.join(' ');
    // Nachgefragt wird nur, wenn der Rest die Ansage wirklich ändert: eine zweite Nummer („Bild eins, zwei und drei“) oder ein Nein. Wer danach
    // bloß weiterredet („das eben raus, das Bild war schlecht“), wurde verstanden
    const zahlwort = t => t != null && zahlVon(t) != null && !/^eine?[nr]?$/.test(t), nochEins = rw.some((t, q) => (FOTOWORT.has(t) || VIDEOWORT.has(t)) && zahlwort(rw[q + 1]));
    const reihe = rw.some(zahlwort) && rw.every(t => zahlwort(t) || ['und', 'bis', 'oder', 'einblenden', 'zeigen', 'reinschneiden'].includes(t));
    if (rw.length <= 6 && ((typ === 'video' && (nochEins || reihe)) || /^((nein|doch|lieber|aber|bitte|jetzt) )*nicht( (einblenden|zeigen|mehr|bitte))?$/u.test(rs) || (typ === 'video' && /^(wieder )?(ausblenden|rausnehmen|wegnehmen)( |$)/u.test(rs)))) return { aktionen: [], offen: [T.join(' ')], unbekannt: 0, bis: null };
    return { aktionen: v.aktionen, offen: [], unbekannt: 0, bis: L };
  }

  /* ---------- Finden ---------- */
  // W: [{raw, gap, k, asset, s, e, w: {i}}]. o.aus / o.keine / o.ja: Sets von Schlüsseln (asset|Wort), o.claude: Deutungen,
  // o.namen: Dateinamen der geladenen Bilder und Zusatzvideos (für „Bild Kater“)
  // Ergebnis: Liste der Ansagen mit Wortbereich, Aktionen, Status; tot[i]: Wort i fliegt raus ({kind, why}); schutz: bleibt drin
  function finden(W, o = {}) {
    const n = W.length, T = W.map(w => tok(w.raw)), tot = new Array(n).fill(null), schutz = new Set(), liste = [];
    const aus = o.aus || new Set(), keine = o.keine || new Set(), ja = o.ja || new Set(), gedeutet = o.claude || {};
    const blockAnfang = i => i === 0 || W[i].k !== W[i - 1].k || W[i].gap >= 0.25 || /[.!?…:;,]["“”»)]*$/.test(W[i - 1].raw);
    const satzAnfang = i => i === 0 || W[i].k !== W[i - 1].k || W[i].gap >= 0.7 || satzEnde(W[i - 1].raw);
    // „Bild Nr. 2“, „das 2. Bild“: Der Punkt gehört zur Abkürzung oder zur Zahl, die Ansage geht weiter (V20)
    const keinEnde = q => q + 1 < n && W[q + 1].k === W[q].k && W[q + 1].gap < 0.5 && ((/^nr\.$/i.test(W[q].raw) && zahlVon(T[q + 1]) != null) ||
      (/^\d{1,2}\.$/.test(W[q].raw) && (VIDEOWORT.has(T[q + 1]) || FOTOWORT.has(T[q + 1]))));
    // „… meinen Garten Regie Bild zwei …“: ohne Satzzeichen und ohne hörbare Pause davor. Gilt nur für das Wort „Regie“ selbst und
    // nur, wenn danach eine ganz verstandene Ansage aus dem Kern kommt (siehe stufe, V19)
    // Nicht, wenn davor ein Wort steht, das „Regie“ zum Hauptwort macht („die Regie“, „unsere Regie“, „mit Regie“), oder wenn
    // jemand über das Wort spricht („Sag einfach Regie, …“, „Ich sage dann Regie, …“)
    const mitten = i => {
      if (i === 0 || W[i].k !== W[i - 1].k || !REGIE.includes(T[i]) || DAVOR_HAUPTWORT.has(T[i - 1]) || VERB2.has(T[i - 1])) return null;
      for (let q = Math.max(0, i - 3); q < i; q++) if (W[q].k === W[i].k && UEBER_DAS_WORT.has(T[q])) return null;
      const x = ausloeser(W, T, i); return x && x.art === 'regie' && !VERB2.has(T[i + x.len]) ? { ...x, mitten: true } : null;
    };
    let i = 0;
    // Was ist in dieser Aufnahme gerade offen? Ein „ab hier raus“ ohne „wieder“; eine Einblendung ohne „zurück“.
    const gilt = e => e.status !== 'keine' && e.status !== 'vielleicht' && e.status !== 'aus';
    const offenIn = k => { for (let q = liste.length - 1; q >= 0; q--) { const e = liste[q]; if (e.k !== k) break; if (!gilt(e)) continue; if (e.aktionen.some(x => x.typ === 'rein')) return false; if (e.aktionen.some(x => x.typ === 'raus' && x.ab)) return true; } return false; };
    const laeuftIn = k => { for (let q = liste.length - 1; q >= 0; q--) { const e = liste[q]; if (e.k !== k) break; if (!gilt(e)) continue; if (e.aktionen.some(x => x.typ === 'zurueck')) return false; if (e.aktionen.some(x => x.typ === 'video')) return true; } return false; };
    // Ganz ohne Auslöser (die Spracherkennung hat „Regie“ verschluckt): „Ab hier wieder“ am Satzanfang, solange ein „ab hier
    // raus“ offen ist, und „Zurück.“ als ganzer Satz, solange eine Einblendung läuft. Lieber einmal zu früh wieder drin als
    // der Rest der Aufnahme weg.
    const schliesst = i => {
      const k = W[i].k, t = []; let b = i;
      while (b < n && t.length < 4 && W[b].k === k && (b === i || W[b].gap < 0.7)) { if (T[b]) t.push(T[b]); b++; if (satzEnde(W[b - 1].raw)) break; }
      if (offenIn(k)) for (let L = Math.min(4, t.length); L >= 3; L--) { const s = t.slice(0, L).join(' '); if (/^(ab|von) (hier|jetzt|da) (an )?wieder( rein| drin)?$/u.test(s)) { let e = i, c = 0; while (c < L) { if (T[e]) c++; e++; } return { b: e, aktionen: [{ typ: 'rein' }], stufe: 'ja' }; } }
      if (laeuftIn(k) && t.length === 1 && t[0] === 'zurück' && (b >= n || W[b].k !== k || satzEnde(W[b - 1].raw) || W[b].gap >= 0.7)) return { b, aktionen: [{ typ: 'zurueck' }], stufe: 'ja' };
      return null;
    };
    while (i < n) {
      const m = blockAnfang(i) ? ausloeser(W, T, i) : mitten(i);
      if (!m) {
        // Ohne Auslöser: ein ganzer Satz, der eindeutig vom Schneiden handelt („Jetzt wird mein Kater eingeblendet.“)
        const f = satzAnfang(i) ? schliesst(i) || frei(W, T, i) : null;
        if (f) {
          const key = W[i].asset + '|' + W[i].w.i, said = W.slice(i, f.b).map(w => w.raw).join(' ');
          let status = f.stufe === 'vielleicht' ? 'vielleicht' : 'ok';
          if (keine.has(key)) status = 'keine'; else if (status === 'vielleicht' && ja.has(key)) status = 'ok'; else if (aus.has(key) && status !== 'vielleicht') status = 'aus';
          liste.push({ key, k: W[i].k, asset: W[i].asset, a: i, b: f.b - 1, ids: W.slice(i, f.b).map(w => w.w.i), said, ziel: 'regie', art: 'frei', aktionen: f.aktionen, offen: [], claude: false, status, stufe: f.stufe, nr: liste.length });
          if (status !== 'vielleicht' && status !== 'keine') for (let q = i; q < f.b; q++) tot[q] = { kind: 'ansage', why: 'Regieansage', key };
          i = f.b; continue;
        }
        i++; continue;
      }
      const a = i, z0 = i + m.len; let b = z0;
      // Die Anweisung reicht bis zur nächsten Pause, zum Satzende oder bis zum nächsten Auslöser (höchstens 18 Wörter)
      while (b < n && b - z0 < 18 && W[b].k === W[a].k) {
        if (b > z0 && W[b].gap >= 0.7) break;
        if (b === z0 && W[b].gap >= 3) break;
        if (b > z0 && blockAnfang(b)) { const nx = ausloeser(W, T, b); if (nx && nx.art !== 'aehnlich') break; }
        b++;
        if (satzEnde(W[b - 1].raw) && !keinEnde(b - 1)) {
          // „Text: Drei Tipps. Für dich.“ endet am ersten Satzende. Ein angehängtes „Und bitte.“ / „Danke.“ gehört noch dazu, auch nach
          // einer Pause bis 2,5 s (wer „Danke“ gelernt hat, sagt es oft erst nach einem Atemzug)
          for (const e of ENDE) {
            const l = e.length, c = b + l;
            if (c > n || W[b].k !== W[a].k || W[b].gap >= 2.5 || !e.every((w, q) => T[b + q] === w)) continue;
            if (c === n || satzEnde(W[c - 1].raw) || W[c].gap >= 0.5) { b = c; break; }
          }
          // Die Spracherkennung setzt manchmal mitten in die Ansage einen Punkt („Regie, die letzten zehn Sekunden. Raus.“):
          // Fehlt der Ansage bis hier das Tätigkeitswort und bringt es gleich ein ganz kurzer Satz, gehört er dazu
          const kopf = fuge(W.slice(z0, b).map(w => VERHOERT[tok(w.raw)] || tok(w.raw)).filter(t => t && !AEH.has(t))), ks = kopf.join(' '), b0 = b;
          if (kopf.length && !kopf.some(t => SCHNEID.has(t) || V_EIN.has(t) || V_REIN.has(t)) && (spanne(kopf) || AB_HIER.test(ks) || /^(bitte )?(das|den|die) (eben|gerade|letzten?|vorigen?|vorherigen?)( |$)/u.test(ks) || kopf.some(t => VIDEOWORT.has(t) || FOTOWORT.has(t)))) {
            let c = b; while (c < n && c - b < 3 && W[c].k === W[a].k && W[c].gap < (c === b ? 1.5 : 0.5)) { c++; if (satzEnde(W[c - 1].raw)) break; }
            const nach = fuge(W.slice(b, c).map(w => VERHOERT[tok(w.raw)] || tok(w.raw)).filter(t => t && !AEH.has(t)));
            if (nach.length && nach.every(t => SCHNEID.has(t) || V_EIN.has(t) || V_REIN.has(t) || t === 'bitte' || t === 'danke') && nach.some(t => SCHNEID.has(t) || V_EIN.has(t) || V_REIN.has(t)) && (c === n || satzEnde(W[c - 1].raw) || W[c].gap >= 0.5)) b = c;
          }
          // Die Ansage ist schon ganz, und ein kurzer Satz direkt danach ergänzt sie nur („Regie, Bild 2. 10 Sekunden.“, „Regie,
          // Bild zwei. Groß.“): Er gehört dazu (V19)
          // (höchstens zwei solche Sätze: „Bild zwei. Zehn Sekunden. Groß.“)
          if (b === b0) for (let k2 = 0; k2 < 2; k2++) {
            let c = b; while (c < n && c - b < 4 && W[c].k === W[a].k && W[c].gap < (c === b ? 1.5 : 0.5)) { c++; if (satzEnde(W[c - 1].raw)) break; }
            if (c > b && (c === n || satzEnde(W[c - 1].raw) || W[c].gap >= 0.5) && kernAnhang(W.slice(z0, b).map(w => w.raw), W.slice(b, c).map(w => w.raw), o.namen)) b = c; else break;
          }
          break;
        }
      }
      let raw = W.slice(z0, b).map(w => w.raw); const key = W[a].asset + '|' + W[a].w.i;
      // Abgesetzt: Doppelpunkt, Punkt oder Pause nach dem Auslöser (stark), Komma (schwach)
      // Ein Fragezeichen setzt nicht ab: „Regie? Brauche ich nicht.“
      const doppel = /:["“”»)]*$/.test(W[z0 - 1].raw) || (b > z0 && W[z0].gap >= 0.25), punkt = /[.!…]["“”»)]*$/.test(W[z0 - 1].raw), stark = doppel || punkt, komma = /[,;–—-]["“”»)]*$/.test(W[z0 - 1].raw);
      let v = verstehen(raw, { stark, namen: o.namen, offen: offenIn(W[a].k), laeuft: laeuftIn(W[a].k) });
      const vonClaude = gedeutet[key];
      // Nur ein Alltagswort („Film“) verstanden, nicht deutlich abgesetzt und der Satz geht weiter („Regie, Film und Fernsehen
      // sind zwei Welten.“): keine Ansage
      const duenn = !stark && v.aktionen.length > 0 && v.aktionen.every(x => x.schwach) && (v.bis != null || v.offen.length > 0);
      if (duenn) v = { aktionen: [], offen: [raw.map(tok).filter(Boolean).join(' ')], unbekannt: v.unbekannt + 2, bis: null };
      // Ohne Pause weitergeredet: die Ansage endet nach dem letzten verstandenen Teil (nicht, wenn Claude den ganzen Satz gedeutet hat)
      if (v.bis != null && !(vonClaude && Array.isArray(vonClaude.aktionen) && vonClaude.aktionen.length)) {
        const stellen = []; for (let q = z0; q < b; q++) if (zaehlt(W[q].raw)) stellen.push(q);
        if (v.bis > 0 && v.bis < stellen.length) { b = stellen[v.bis - 1] + 1; raw = W.slice(z0, b).map(w => w.raw); }
      }
      // Claude hat die ganze Ansage gelesen: seine Aktionen zählen, dazu, was die App selbst verstanden hat (ohne Doppelte)
      if (vonClaude && Array.isArray(vonClaude.aktionen) && vonClaude.aktionen.length && (v.offen.length || !v.aktionen.length)) {
        const seen = new Set(), all = [], gesagt = new Set(raw.map(tok));
        // Text von Claude nur wörtlich aus der Ansage: jedes Wort muss gesagt worden sein
        const woertlich = x => !['text', 'titel', 'abspann'].includes(x.typ) || (typeof x.text === 'string' && x.text.split(/\s+/).map(tok).filter(Boolean).every(t => gesagt.has(t)));
        for (const x of [...v.aktionen, ...vonClaude.aktionen.filter(woertlich)]) { const k = sig(x); if (!seen.has(k)) { seen.add(k); all.push(x); } }
        if (all.length > v.aktionen.length) v = { aktionen: all, offen: [], unbekannt: 0, claude: true };
      }
      const sicher = v.aktionen.length > 0, fremdWoerter = v.unbekannt;
      // Wie sicher ist es eine Ansage? „ja“: herausschneiden und (wenn verstanden) umsetzen. „vielleicht“: bleibt im Video,
      // steht aber in der Liste. „nein“: normaler Satz. Nur „Regie“ mit deutlichem Absetzen wird auch unverstanden geschnitten
      let stufe;
      // Unverstanden: Wer von sich erzählt („ich“, „ist“, „war“), gibt keine Anweisung. Nach Punkt oder Komma braucht es
      // dazu ein Befehlswort, sonst ist es ein normaler Satz („Regie, das klingt immer so groß.“)
      const erzaehlt = raw.some(r => AUSSAGE.has(tok(r))), bef = befehl(raw) && !erzaehlt;
      const kw = raw.filter(zaehlt).map(tok), kernWort = !erzaehlt && kw.length <= 8 && !kw.some(t => SATZVERB.has(t) && !['kann', 'muss', 'soll'].includes(t)) && (kw.some(t => SCHLUSS.has(t) || ['schneiden', 'schnitt', 'cut', 'stopp', 'stop'].includes(t)) || kw.some((t, q) => (FOTOWORT.has(t) || VIDEOWORT.has(t)) && zahlVon(kw[q + 1]) != null));
      if (b === z0) stufe = 'nein';
      // mitten im Satz: nur eine ganz verstandene Ansage aus dem Kern
      // (ohne freien Namen: „Regie will das Bild einblenden“ ist kein Bild namens „will“)
      // … und danach ein deutlicher Schluss: Satzzeichen, Pause, Ende, ein großgeschriebenes Wort (neuer Satz) oder ein gewöhnlicher
      // Satzanfang. Sonst ist es ein Satz über die Ansagen („Im Fach Regie Video zwei reinschneiden lernt man früh.“)
      else if (m.mitten) {
        const schluss = b >= n || W[b].k !== W[a].k || /[,.;:!?…]$/.test(W[b - 1].raw) || W[b].gap >= 0.25 || /^\p{Lu}/u.test(W[b].raw) || SATZANFANG.has(T[b]);
        stufe = schluss && sicher && !v.offen.length && fremdWoerter === 0 && !v.claude && !erzaehlt && v.aktionen.every(x => KERN_TYP.has(x.typ) && !x.name) ? 'ja' : 'nein';
      }
      // Schwach abgesetzt („Regie, Film und Fernsehen sind zwei Welten.“): Wer erzählt und nicht ganz verstanden wird, bleibt im Video
      else if (m.art === 'regie' && sicher && !stark && erzaehlt && (v.offen.length || fremdWoerter > 0)) stufe = komma ? 'vielleicht' : 'nein';
      else if (m.art === 'regie') stufe = sicher && fremdWoerter <= 4 ? 'ja' : stark && fremdWoerter <= 3 && bef ? 'ja' : doppel && fremdWoerter <= 4 ? 'vielleicht' : (punkt || komma) && fremdWoerter <= 4 && (bef || kernWort) ? 'vielleicht' : 'nein';
      else if (m.art === 'satz') stufe = sicher && fremdWoerter <= 2 ? 'ja' : stark && fremdWoerter <= 3 && !erzaehlt ? 'vielleicht' : 'nein';
      // Klingt nur wie „Regie“ („Egi, Bild 2.“): allein mit einer ganz verstandenen Ansage aus dem Kern mit mindestens zwei
      // Wörtern. „zurück“ allein nur, solange eine Einblendung läuft.
      else if (m.art === 'aehnlich') {
        // v.bis: Die Ansage endet an ihrem Tätigkeitswort oder an der Nummer, danach geht ein gewöhnlicher Satz weiter. Die
        // Spracherkennung setzt dort oft nur ein Komma („Predi, Bild 2 und das ist mein Kater …“).
        const kern = sicher && !v.offen.length && fremdWoerter === 0 && !v.claude && !erzaehlt && v.aktionen.every(x => ['raus', 'rein', 'video', 'zurueck'].includes(x.typ));
        const laenge = v.bis != null ? v.bis : raw.filter(zaehlt).length;
        // nur nach der Stelle erkannt (weit): nicht vor der kurzen Form ohne Tätigkeitswort („Bild zwei“)
        const kurzform = v.aktionen[0] && v.aktionen[0].typ === 'video' && !fuge(raw.filter(zaehlt).map(tok).slice(0, laenge)).some(t => V_EIN.has(t) || V_REIN.has(t));
        stufe = kern && !(m.weit && kurzform) && (laenge >= 2 || (v.aktionen[0].typ === 'zurueck' && laeuftIn(W[a].k))) ? 'ja' : 'nein';
      }
      // „Kamera: näher ran“: nur ganz sicher. „Schnitt. Nochmal …“ bleibt die alte Marke für einen Neuanfang (Versprecher-Suche)
      // Wer dabei von sich erzählt („Schnitt. Ich war zu dunkel angezogen.“), gibt keine Anweisung
      else stufe = sicher && stark && !erzaehlt && !v.offen.length && fremdWoerter <= 1 && v.aktionen.every(x => x.typ !== 'nochnicht' && !(m.ziel === 'schnitt' && x.typ === 'raus')) ? 'ja' : 'nein';
      if (stufe === 'nein') { i = a + 1; continue; }
      const said = W.slice(a, b).map(w => w.raw).join(' ');
      let status = stufe === 'vielleicht' ? 'vielleicht' : !v.aktionen.length ? 'unklar' : v.aktionen.every(x => x.typ === 'nochnicht') ? 'nochnicht' : v.offen.length ? 'teil' : 'ok';
      if (keine.has(key)) status = 'keine';
      else if (status === 'vielleicht' && ja.has(key)) status = v.aktionen.length ? 'ok' : 'unklar';
      else if (aus.has(key) && status !== 'vielleicht') status = 'aus';
      const e = { key, k: W[a].k, asset: W[a].asset, a, b: b - 1, ids: W.slice(a, b).map(w => w.w.i), said, ziel: m.ziel, art: m.art, aktionen: v.aktionen, offen: v.offen, claude: !!v.claude, status, stufe, nr: liste.length };
      liste.push(e);
      if (status !== 'vielleicht' && status !== 'keine') for (let q = a; q < b; q++) tot[q] = { kind: 'ansage', why: 'Regieansage', key };
      i = b;
    }
    // Sätze ohne „Regie“ gelten nur in einem Video, in dem auch wirklich Regie geführt wird (mindestens eine Ansage mit
    // Auslöser). Sonst könnte ein normaler Satz bei jemandem etwas herausschneiden, der von den Ansagen nie gehört hat.
    if (!o.freiImmer && !liste.some(e => e.art !== 'frei' && e.status !== 'keine' && e.status !== 'vielleicht')) {
      const weg = new Set(liste.filter(e => e.art === 'frei').map(e => e.key));
      if (weg.size) { for (let q = 0; q < n; q++) if (tot[q] && weg.has(tot[q].key)) tot[q] = null; for (let q = liste.length - 1; q >= 0; q--) if (liste[q].art === 'frei') liste.splice(q, 1); liste.forEach((e, q) => { e.nr = q; }); }
    }
    // Wirkung auf Nachbarsätze: „das eben raus“, „das bleibt drin“, Einstieg, „nur diesen Satz“
    const belegt = q => tot[q] && tot[q].kind === 'ansage';
    const davor = (a, anzahl) => {
      let y = a - 1; while (y >= 0 && belegt(y)) y--;
      if (y < 0 || W[y].k !== W[a].k) return null;
      // Satzgrenze: Satzzeichen oder eine lange Pause
      let x = y, saetze = 1;
      while (x - 1 >= 0 && W[x - 1].k === W[y].k && !belegt(x - 1) && y - x < 60 * anzahl) {
        if (satzEnde(W[x - 1].raw) || W[x].gap >= 0.7) { if (saetze >= anzahl) break; saetze++; }
        x--;
      }
      return [x, y];
    };
    const danach = b => {
      let x = b + 1; while (x < n && belegt(x)) x++;
      if (x >= n || W[x].k !== W[b].k) return null;
      let y = x; while (y + 1 < n && W[y + 1].k === W[x].k && !belegt(y + 1) && !satzEnde(W[y].raw) && W[y + 1].gap < 0.7 && y - x < 40) y++;
      return [x, y];
    };
    for (const e of liste) {
      if (!['ok', 'teil'].includes(e.status)) continue;
      // Am Anfang gesagt (davor höchstens drei Wörter, etwa „Okay, läuft“): gilt für das ganze Video
      let vorher = 0; for (let q = 0; q < e.a; q++) if (!belegt(q)) vorher++;
      e.amAnfang = vorher <= 3;
      for (const x of e.aktionen) {
        if (x.typ === 'raus' && x.sek) {
          // Nach der Uhr: alles, was in den Sekunden vor der Ansage gesprochen wurde (ein Wort zählt mit seiner Mitte)
          const ab = W[e.a].s - x.sek; let q = e.a - 1; while (q >= 0 && W[q].k === W[e.a].k && (W[q].s + W[q].e) / 2 >= ab) q--;
          if (q + 1 <= e.a - 1) { x.bereich = [q + 1, e.a - 1]; x.sekIst = +(W[e.a].s - W[q + 1].s).toFixed(1); for (let r = q + 1; r < e.a; r++) if (!tot[r]) tot[r] = { kind: 'auftrag', why: 'Auf deine Ansage: „' + kurz(e.said) + '“', key: e.key }; }
        } else if (x.typ === 'raus' && (x.ab || x.bis)) { /* Bereiche: weiter unten, paarweise */ }
        else if (x.typ === 'raus') { const r = davor(e.a, x.n || 1); if (r) { x.bereich = r; x.sekSatz = +Math.max(0, W[r[1]].e - W[r[0]].s).toFixed(1); for (let q = r[0]; q <= r[1]; q++) if (!tot[q]) tot[q] = { kind: 'auftrag', why: 'Auf deine Ansage: „' + kurz(e.said) + '“', key: e.key }; } }
        if (x.typ === 'bleibt' || x.typ === 'einstieg') { const r = davor(e.a, 1); if (r) { x.bereich = r; if (x.typ === 'bleibt') for (let q = r[0]; q <= r[1]; q++) schutz.add(q); } }
        if (x.umfang === 'satz' || x.betonen) { const r = danach(e.b); if (r) x.satz = r; }
      }
    }
    // „ab hier raus“ … „ab hier wieder“: alles dazwischen fliegt raus. Ohne „wieder“ bis zum Ende dieser Aufnahme.
    // „alles bis hier raus“ schließt einen offenen Bereich oder nimmt alles vom Anfang der Aufnahme bis hierher.
    const raus = (von, bis, e) => { let nn = 0; for (let q = von; q <= bis; q++) if (q >= 0 && q < n) { if (!tot[q]) tot[q] = { kind: 'auftrag', why: 'Auf deine Ansage: „' + kurz(e.said) + '“', key: e.key }; nn++; } return nn; };
    let offenAb = null;
    const zu = (bis, mit) => { const { e, x } = offenAb; if (raus(e.b + 1, bis, e)) x.bereich = [e.b + 1, bis]; x.bisAnsage = mit; offenAb = null; };
    for (const e of liste) {
      if (!['ok', 'teil'].includes(e.status)) continue;
      for (const x of e.aktionen) {
        if (x.typ === 'rein' || (x.typ === 'raus' && x.bis)) {
          if (offenAb) { zu(e.a - 1, true); x.schliesst = true; }
          else if (x.typ === 'raus') { let q = e.a; while (q - 1 >= 0 && W[q - 1].k === W[e.a].k) q--; if (raus(q, e.a - 1, e)) x.bereich = [q, e.a - 1]; }
        } else if (x.typ === 'raus' && x.ab) { if (offenAb) zu(e.a - 1, true); offenAb = { e, x }; }
      }
    }
    if (offenAb) { let q = offenAb.e.b; while (q + 1 < n && W[q + 1].k === offenAb.e.k) q++; zu(q, false); }
    return { liste, tot, schutz };
  }
  // Klingt wie eine Anweisung: Befehlsform oder typische Wörter einer Ansage
  // (ohne „hier“, „ab“, „noch“, „dazu“, „etwas“: die stehen in jedem zweiten normalen Satz)
  const BEFEHL = new Set(['mach', 'mache', 'machen', 'bitte', 'gib', 'setz', 'setze', 'lass', 'zeig', 'zeige', 'nimm', 'mehr', 'weniger', 'rein', 'raus', 'weg', 'einfügen', 'füge', 'bau', 'baue', 'leg', 'lege', 'schneid', 'schneide', 'dreh', 'drehe', 'stell', 'stelle', 'blende', 'schreib', 'schreibe']);
  // So geht ein normaler Satz weiter („…, weil die Sonne weg ist“, „…, so sieht man es besser“)
  const WEITER = new Set(['weil', 'denn', 'damit', 'dass', 'sodass', 'obwohl', 'wenn', 'während', 'nachdem', 'bevor', 'man', 'ihr', 'euch', 'du', 'dir', 'dich', 'er', 'sie', 'sieht', 'zeigt', 'erklärt', 'kommt', 'geht', 'gehts']);
  const AUSSAGE = new Set(['ich', 'wir', 'mein', 'meine', 'meinen', 'meiner', 'unser', 'unsere', 'ist', 'sind', 'bin', 'war', 'waren', 'hat', 'habe', 'haben', 'hatte', 'hatten', 'wird', 'werden', 'wurde', 'heißt', 'heisst', 'gibt']);
  const befehl = raw => raw.some(r => BEFEHL.has(tok(r)));
  const kurz = s => { s = String(s).replace(/\s+/g, ' ').trim(); return s.length > 60 ? s.slice(0, 58).replace(/\s\S*$/, '') + ' …' : s; };

  /* ---------- Beschreiben (für die Liste „Deine Ansagen“) ---------- */
  const STUFE = ['etwas ', '', 'viel '];
  const LOOKNAME = { kino: 'Kino', film: 'Film', nacht: 'Nacht', retro: 'Retro', gold: 'Gold', nord: 'Nord', pastell: 'Pastell', matt: 'Matt', klar: 'Klar', kraft: 'Kräftig', sw: 'Schwarzweiß', swweich: 'Schwarzweiß weich' };
  const TRANSNAME = { ueber: 'Überblendung', blende: 'Schwarzblende', wisch: 'Wischer', zoom: 'Zoom-Übergang', blitz: 'Blitz', licht: 'Lichtleck', schieben: 'Schieben', keiner: 'Harter Schnitt' };
  const dauerText = sek => (sek >= 60 && sek % 30 === 0 ? (sek === 60 ? 'eine Minute' : sek === 90 ? 'anderthalb Minuten' : (sek / 60 + ' Minuten').replace('.', ',')) : sek === 1 ? 'eine Sekunde' : String(Math.round(sek * 10) / 10).replace('.', ',') + ' Sekunden');
  function beschreiben(x) {
    const st = STUFE[(x.staerke || 2) - 1];
    switch (x.typ) {
      case 'look':
        if (x.farbe) return 'Wieder in Farbe';
        if (x.reset) return 'Farbe wieder normal';
        if (x.look) return x.look === 'sw' || x.look === 'swweich' ? LOOKNAME[x.look] : 'Look ' + (LOOKNAME[x.look] || x.look);
        return Object.entries(x.d || {}).map(([k, v]) => ({ con: v > 0 ? st + 'mehr Kontrast' : st + 'weniger Kontrast', exp: v > 0 ? st + 'heller' : st + 'dunkler', temp: v > 0 ? st + 'wärmer' : st + 'kälter', sat: v > 0 ? st + 'kräftigere Farben' : st + 'blassere Farben' }[k])).join(', ').replace(/^./, c => c.toUpperCase());
      case 'zoom': return x.betonen ? 'Betont: kurz näher ran' : x.z <= 1 ? 'Wieder weiter weg' : x.umfang === 'satz' ? 'Kurz näher ran' : x.z >= 1.45 ? 'Ganz nah ran' : (x.z < 1.2 ? 'Etwas näher ran' : 'Näher ran');
      case 'raus':
        if (x.sek) return x.anfang ? `Alles davor herausgeschnitten (${dauerText(x.sekIst)})` : `Die ${dauerText(x.sek)} davor herausgeschnitten`;
        if (x.ab) return x.bisAnsage ? 'Ab hier herausgeschnitten, bis du „wieder“ sagst' : 'Ab hier bis zum Ende dieser Aufnahme herausgeschnitten';
        if (x.bis) return x.schliesst ? 'Bis hierher herausgeschnitten' : 'Alles davor herausgeschnitten';
        // mit der Länge: Hat die Spracherkennung einen Punkt verschluckt, ist „der Satz davor“ länger als gemeint
        return (x.n > 1 ? `Die ${x.n} Sätze davor herausgeschnitten` : 'Den Satz davor herausgeschnitten') + (x.sekSatz >= 1 ? ` (${dauerText(Math.round(x.sekSatz))}${x.sekSatz > LANG_SATZ * (x.n || 1) ? ', ungewöhnlich lang: bitte ansehen' : ''})` : '');
      case 'rein': return 'Ab hier wieder im Video';
      case 'video': {
        const art = x.zielArt || x.was, nr = x.nrIst ? ' ' + x.nrIst : x.nr ? ' ' + x.nr : '', name = x.name ? `„${kurz(x.name)}“` : '';
        const was = art ? (art === 'foto' ? 'Bild' : 'Video') + nr + (name ? ` (${name})` : '') : name || 'Einblendung';
        if (x.fehlt) return was + ': dafür ist ' + (x.was === 'foto' ? 'kein weiteres Bild' : x.was === 'video' ? 'kein weiteres Video ohne Sprache' : 'weder ein Video ohne Sprache noch ein Bild') + ' geladen';
        const dauer = x.dauer ? dauerText(x.dauer) : '';
        if (art === 'foto') return `${was} ${x.gross || x.art === 'rein' ? 'bildfüllend ' : x.form === 'ecke' ? 'klein in der Ecke ' : x.form === 'karte' ? 'in der Mitte ' : ''}eingeblendet${x.bisZurueck ? ` (bis „zurück“${dauer ? ', ' + dauer : ''})` : dauer ? ` (${dauer})` : ''}`;
        return x.art === 'rein' ? `${was} hier eingefügt, mit eigenem Ton${dauer ? ` (${dauer})` : ''}` : `${was} ${x.form === 'ecke' ? 'klein in der Ecke ' : x.form === 'karte' ? 'in der Mitte ' : ''}eingeblendet, deine Stimme läuft weiter${x.bisZurueck ? ` (bis „zurück“${dauer ? ', ' + dauer : ''})` : dauer ? ` (${dauer})` : ''}`;
      }
      case 'zurueck': return 'Einblendung endet hier';
      case 'bleibt': return 'Den Satz davor drin gelassen';
      case 'einstieg': return 'Den Satz davor als Einstieg nach vorne';
      case 'uebergang': return (TRANSNAME[x.art] || 'Übergang') + ' an diesem Schnitt';
      case 'text': return `Text „${kurz(x.text)}“`;
      case 'titel': return `Titel „${kurz(x.text)}“`;
      case 'abspann': return `Schlusstext „${kurz(x.text)}“`;
      case 'untertitel': return x.an === false ? 'Untertitel aus' : x.an ? 'Untertitel an' : x.groesse > 0 ? 'Untertitel größer' : 'Untertitel kleiner';
      case 'musik': return x.an ? 'Musik dazu' : x.mal === 0 ? 'Musik aus' : x.mal > 1 ? 'Musik lauter' : 'Musik leiser';
      case 'stil': return 'Stil ' + ({ kino: 'Kino', tiktok: 'TikTok', podcast: 'Podcast', doku: 'Doku' }[x.stil] || x.stil);
      case 'menge': return x.menge === 'mehr' ? 'Knapper geschnitten' : 'Lockerer geschnitten';
      case 'bild': return `Bild „${x.name}“`;
      case 'nochnicht': return x.was + ' (kommt noch)';
      default: return 'Anweisung';
    }
  }
  const UMFANG = { ab: 'ab hier', alles: 'im ganzen Video', satz: 'für den nächsten Satz' };

  /* ---------- Claude: freie Sätze deuten (festes Schema, jede Antwort wird geprüft) ---------- */
  const TYPEN = ['look', 'zoom', 'raus', 'bleibt', 'einstieg', 'uebergang', 'text', 'titel', 'abspann', 'untertitel', 'musik', 'stil', 'menge', 'nochnicht'];
  function claudeFrage(offen) {
    return [
      'Beim Filmen hat jemand Regieanweisungen gesprochen. Die Schnitt-App hat sie mitgeschrieben, aber nicht sicher verstanden.',
      'Übersetze jede Anweisung in Aktionen aus dieser festen Liste. Erfinde nichts. Passt nichts, gib eine leere Liste zurück.',
      'Aktionen (JSON):',
      '{"typ":"look","d":{"con":1|-1,"exp":1|-1,"temp":1|-1,"sat":1|-1}}  Kontrast, Helligkeit, Wärme, Farbstärke (nur die genannten Schlüssel)',
      '{"typ":"look","look":"kino|film|nacht|retro|gold|nord|pastell|matt|klar|kraft|sw|swweich"}  {"typ":"look","reset":true}  {"typ":"look","farbe":true} (Schwarzweiß beenden)',
      '{"typ":"zoom","z":1|1.15|1.3|1.5}  Bildausschnitt: 1 = normal, größer = näher ran',
      '{"typ":"raus","n":1..5}  die n Sätze vor der Ansage herausschneiden   {"typ":"bleibt"}  den Satz davor nicht kürzen   {"typ":"einstieg"}  den Satz davor als Einstieg nach vorne',
      '{"typ":"uebergang","art":"ueber|blende|wisch|zoom|blitz|licht|schieben|keiner"}  an genau dieser Stelle',
      '{"typ":"text","text":"…"}  {"typ":"titel","text":"…"}  {"typ":"abspann","text":"…"}  Text im Bild, wörtlich aus der Anweisung',
      '{"typ":"untertitel","an":true|false} oder {"typ":"untertitel","groesse":1|-1}   {"typ":"musik","mal":0|0.55|1.6} oder {"typ":"musik","an":true}',
      '{"typ":"stil","stil":"kino|tiktok|podcast|doku"}   {"typ":"menge","menge":"mehr|weniger"} (wie stark gekürzt wird)',
      '{"typ":"nochnicht","was":"…"}  verstanden, aber die App kann es nicht (zum Beispiel Zeitlupe)',
      'Zu jeder Aktion außer raus, bleibt, einstieg, uebergang, text, titel, abspann darfst du "umfang":"ab"|"alles"|"satz" und "staerke":1|2|3 angeben.',
      'Antworte nur mit JSON: {"ansagen":[{"nr":0,"aktionen":[…]}]}',
      '',
      'Anweisungen:',
      ...offen.map(x => `${x.nr}: „${x.text}“`)
    ].join('\n');
  }
  const z01 = v => v === 1 || v === -1;
  function pruefen(a) {
    if (!a || typeof a !== 'object' || !TYPEN.includes(a.typ)) return null;
    const out = { typ: a.typ, staerke: [1, 2, 3].includes(a.staerke) ? a.staerke : 2, umfang: ['ab', 'alles', 'satz'].includes(a.umfang) ? a.umfang : null };
    const txt = v => typeof v === 'string' && v.trim() ? v.trim().slice(0, 200) : null;
    switch (a.typ) {
      case 'look':
        if (a.reset === true) out.reset = true; else if (a.farbe === true) out.farbe = true;
        else if (typeof a.look === 'string' && LOOKNAME[a.look]) out.look = a.look;
        else if (a.d && typeof a.d === 'object') { const d = {}; for (const k of ['con', 'exp', 'temp', 'sat']) if (z01(a.d[k])) d[k] = a.d[k]; if (!Object.keys(d).length) return null; out.d = d; }
        else return null;
        return out;
      case 'zoom': if (![1, 1.15, 1.3, 1.5].includes(a.z)) return null; out.z = a.z; return out;
      case 'raus': out.n = Number.isInteger(a.n) && a.n >= 1 && a.n <= 5 ? a.n : 1; out.umfang = null; return out;
      case 'bleibt': case 'einstieg': out.umfang = null; return out;
      case 'uebergang': if (!TRANSNAME[a.art]) return null; out.art = a.art; out.umfang = null; return out;
      case 'text': case 'titel': case 'abspann': if (!txt(a.text)) return null; out.text = txt(a.text); out.umfang = null; return out;
      case 'untertitel': if (typeof a.an === 'boolean') out.an = a.an; else if (z01(a.groesse)) out.groesse = a.groesse; else return null; out.umfang = 'alles'; return out;
      case 'musik': if (a.an === true) out.an = true; else if ([0, 0.55, 1.6].includes(a.mal)) out.mal = a.mal; else return null; out.umfang = 'alles'; return out;
      case 'stil': if (!['kino', 'tiktok', 'podcast', 'doku'].includes(a.stil)) return null; out.stil = a.stil; out.umfang = 'alles'; return out;
      case 'menge': if (!['mehr', 'weniger'].includes(a.menge)) return null; out.menge = a.menge; out.umfang = 'alles'; return out;
      case 'nochnicht': out.was = txt(a.was) || 'diese Anweisung'; out.umfang = null; return out;
      default: return null;
    }
  }
  function claudeAntwort(j, nrs) {
    const out = {}; if (!j || !Array.isArray(j.ansagen)) return out;
    for (const x of j.ansagen) { if (!x || !nrs.includes(x.nr) || !Array.isArray(x.aktionen)) continue; out[x.nr] = x.aktionen.slice(0, 6).map(pruefen).filter(Boolean); }
    return out;
  }

  /* ---------- Regie-Karte: was man beim Filmen sagen kann ---------- */
  const LANG_SATZ = 15;    // ab so vielen Sekunden gilt ein herausgeschnittener Satz als auffällig lang
  // Die Regie-Karte zeigt den Kern (kern: true): Schneiden und Einblenden. Die übrigen Ansagen gelten weiter, werden aber
  // nicht beworben und nicht ausgebaut (Entscheidung vom 13. Dezember 2026, docs/ABNAHME.md).
  const KARTE = [
    { gruppe: 'Kamera', icon: 'kamera', bsp: ['Regie: näher ran', 'Regie: ganz nah', 'Regie: weiter weg', 'Regie: Zoom hier'] },
    { gruppe: 'Farbe', icon: 'farbe', bsp: ['Regie: mehr Kontrast', 'Regie: etwas wärmer', 'Regie: ab hier Schwarzweiß', 'Regie: Look Kino'] },
    { kern: true, gruppe: 'Schneiden', icon: 'schere', bsp: ['Regie: das eben raus', 'Regie: die letzten 20 Sekunden raus', 'Regie: ab hier raus', 'Regie: ab hier wieder'] },
    { kern: true, gruppe: 'Videos und Bilder dazu', icon: 'kamera', bsp: ['Regie: Bild zwei', 'Regie: nächstes Bild', 'Regie: Bild zwei zehn Sekunden', 'Regie: nächstes Video einblenden', 'Regie: zurück', 'Regie: Video zwei reinschneiden'],
      hinweis: ['Bild eins ist das Bild, das du zuerst aufgenommen hast. Die Nummern stehen in Schritt 2. Es kommt genau dort, wo du es ansagst, und bleibt etwa vier Sekunden oder bis „Regie: zurück“. Mit „groß“ füllt es alles aus, mit „klein“ steht es oben rechts in der Ecke.',
        'Bei Videos zählen die, in denen du nicht sprichst. Einblenden: Deine Stimme läuft weiter. Reinschneiden: Das Video kommt mit eigenem Ton dazwischen.'] },
    { gruppe: 'Text', icon: 'text', bsp: ['Regie: Text: Drei Tipps', 'Regie: Titel: Mein Morgen', 'Regie: Untertitel größer'] },
    { gruppe: 'Ton und Stil', icon: 'musik', bsp: ['Regie: Musik leiser', 'Regie: Stil TikTok', 'Regie: knapper schneiden'] }
  ];

  const R = { tok, gleich, lev, ausloeser, verstehen, finden, beschreiben, zahlVon, spanne, sonder, frei, UMFANG, claudeFrage, claudeAntwort, pruefen, KARTE, LOOKNAME, TRANSNAME };

  /* =====================================================================================================
     Auf der Seite: Umsetzen am Ende der Automatik, Zonen beim Zeichnen
     ===================================================================================================== */
  if (typeof window !== 'undefined' && root === window) {
    // Stufen „etwas“, normal, „viel“, an der Farbe der App gemessen (tools/smoke/regie.mjs): Kontrast (Streuung der Helligkeit)
    // +5 %, +10 %, +18 %; Helligkeit +5, +10, +16 von 255; Wärme auf Grau (Rot minus Blau) +5, +11, +16; Farbe +10 %, +20 %, +33 %
    const DELTA = { con: [0.32, 0.52, 0.78], exp: [0.17, 0.33, 0.5], temp: [0.15, 0.3, 0.45] };
    // aus/keine/ja: Schalter je Ansage · claude: Deutungen · zonen, cuts: Wirkung beim Zeichnen · liste: für „Deine Ansagen“
    // texte, einstieg, titel, abspann, caps: was der letzte Lauf gesetzt hat (der nächste Lauf nimmt es zuerst wieder weg)
    // vor: was vor den Ansagen galt (Titel, Schlusstext, Untertitel an und Größe, Musik), damit der nächste Lauf genau das zurückholt
    // clips: Einblendungen (anderes Video als Bild, die Stimme läuft weiter) · rein: eingefügte Stücke (eigener Ton) ·
    // teile: Aufnahmen, die dafür geteilt wurden · park: Zusatzvideos, die deshalb nicht mehr zusätzlich in der Reihe stehen
    const leer = () => ({ aus: [], keine: [], ja: [], claude: {}, zonen: [], cuts: [], liste: [], texte: [], einstieg: [], titel: '', abspann: '', caps: 1, vor: null, clips: [], rein: [], teile: [], park: [] });
    R.leer = leer;
    R.von = P => Object.assign(leer(), P && P.regie && typeof P.regie === 'object' ? P.regie : {});
    // Vor jedem Lauf der Automatik: was die Ansagen beim letzten Mal gesetzt haben, wieder weg (sonst doppelt)
    R.vorbereiten = P => {
      const q = R.von(P);
      if (q.einstieg.length) P.takes = P.takes.filter(k => !q.einstieg.includes(k.id));
      if (q.texte.length) P.texts = P.texts.filter(t => !q.texte.includes(t.id));
      // Nur zurück, wenn seither niemand von Hand etwas anderes eingestellt hat
      const v = q.vor || {};
      if (q.titel && P.title.text === q.titel) P.title = { ...P.title, ...(v.titel || { on: false, text: '' }) };
      if (q.abspann && P.cta.text === q.abspann) P.cta = { ...P.cta, ...(v.abspann || { on: false, text: '' }) };
      if (v.capsAn && P.captions.on === v.capsAn.nach) P.captions.on = v.capsAn.vor;
      if (v.capsGr && P.captions.size === v.capsGr.nach) P.captions.size = v.capsGr.vor;
      if (v.musikWeg && !P.music && P.assets[v.musikWeg.asset]) P.music = v.musikWeg;
      else if (v.musikVol && P.music && P.music.vol === v.musikVol.nach) P.music.vol = v.musikVol.vor;
      // Videos per Ansage: eingefügte Stücke weg, geteilte Aufnahmen wieder zusammen, geparkte Zusatzvideos zurück an ihren Platz
      if (q.rein.length) P.takes = P.takes.filter(k => !q.rein.includes(k.id));
      for (const [a, b] of q.teile.slice().reverse()) {
        const ka = P.takes.find(k => k.id === a), kb = P.takes.find(k => k.id === b);
        if (!ka || !kb || ka.asset !== kb.asset || Math.abs(ka.b0 - kb.a0) > 0.01) continue;
        ka.b0 = kb.b0; ka.kept = [...ka.kept, ...kb.kept];
        for (const o of P.images) if (o.take === b) o.take = a;
        for (const o of P.texts) if (o.take === b) o.take = a;
        P.takes = P.takes.filter(k => k !== kb);
      }
      for (const p of q.park) {
        const m = P.assets[p.asset]; if (!m || !(m.dur > 0) || P.takes.some(k => k.asset === p.asset)) continue;
        // so, wie sie vorher in der Reihe stand (Ausschnitt, Bildlage, Lautstärke)
        const a0 = Math.max(0, Math.min(m.dur - 0.1, p.a0 || 0)), b0 = Math.max(a0 + 0.1, Math.min(m.dur, p.b0 || m.dur));
        P.takes.splice(Math.max(0, Math.min(p.i, P.takes.length)), 0, { id: root.SP.uid('t'), asset: p.asset, a0, b0, kept: [[a0, b0]], frame: p.frame || { mode: 'auto', x: 0.5, y: 0.5, zoom: 1 }, vol: typeof p.vol === 'number' ? p.vol : 1 });
      }
      P.regie = Object.assign(q, { zonen: [], cuts: [], liste: [], texte: [], einstieg: [], titel: '', abspann: '', caps: 1, vor: null, clips: [], rein: [], teile: [], park: [] });
      cache = null; clipCache = null;
    };

    // Zonen je Video, nach Reihenfolge der Ansagen; neu gebaut, sobald sich das Projekt ändert
    let cache = null, clipCache = null, hooked = false;
    const haken = SP => { if (!hooked && SP.on) { hooked = true; SP.on('change', () => { cache = null; clipCache = null; }); } };
    const zonenVon = (SP, asset) => {
      haken(SP);
      if (!cache) { cache = new Map(); for (const z of (SP.P.regie && SP.P.regie.zonen) || []) { if (!cache.has(z.asset)) cache.set(z.asset, []); cache.get(z.asset).push(z); } for (const l of cache.values()) l.sort((x, y) => x.ord - y.ord); }
      return cache.get(asset) || null;
    };
    R.zurueck = () => { cache = null; clipCache = null; };

    /* ---------- Weitere Videos und Fotos ---------- */
    // Zusatz: Videos, in denen (fast) nicht gesprochen wird, und Fotos, in der Reihenfolge der Aufnahme.
    // „Video zwei“ zählt nur die Videos, „Foto zwei“ nur die Fotos; ohne Nummer kommt das Nächste, das noch nicht dran war.
    R.zusatz = SP => {
      const P = SP.P, q = R.von(P), out = [];
      const reihe = [...new Set([...P.takes.filter(t => !q.rein.includes(t.id) && !q.einstieg.includes(t.id)).map(t => t.asset), ...q.park.map(p => p.asset), ...q.clips.map(c => c.asset)])];
      const zeit = (A, dur) => (A && A.file && A.file.lastModified > 0 ? A.file.lastModified - dur * 1000 : 0);
      reihe.forEach((id, ord) => {
        const m = P.assets[id], A = SP.A.get(id); if (!m || m.kind !== 'video' || (P.multi && id === P.multi.base)) return;
        const W = P.words[id] || [], dur = (A && A.dur) || m.dur || 0, gesprochen = W.reduce((a, w) => a + Math.max(0, w.e - w.s), 0);
        if (dur < 0.5 || (W.length >= 8 && gesprochen / dur >= 0.12)) return;          // darin wird gesprochen: ein Hauptvideo
        out.push({ asset: id, art: 'video', dur, zeit: zeit(A, dur), ord });
      });
      Object.keys(P.assets).forEach((id, i) => { const m = P.assets[id], A = SP.A.get(id); if (m && m.kind === 'image' && A && id !== (P.brand && P.brand.logo)) out.push({ asset: id, art: 'foto', dur: 0, zeit: zeit(A, 0), ord: 1000 + i }); });
      const mitZeit = out.every(v => v.zeit > 0);
      return out.sort((a, b) => (mitZeit && a.zeit !== b.zeit ? a.zeit - b.zeit : a.ord - b.ord));
    };
    R.zusatzVideos = SP => R.zusatz(SP).filter(v => v.art === 'video');
    // So zählt die Regie deine Bilder („Bild eins“, „Bild zwei“): für die Reihe mit den Nummern in Schritt 2
    R.bildNummern = SP => R.zusatz(SP).filter(v => v.art === 'foto').map((v, i) => ({ asset: v.asset, nr: i + 1, name: SP.P.assets[v.asset].name, bitmap: (SP.A.get(v.asset) || {}).bitmap || null }));
    // Welche Ansage bekommt welches Video oder Foto? Einmal je Lauf entschieden (die Automatik setzt Fotos früher ein als Videos)
    const ziele = (SP, F) => {
      if (F.ziele) return F.ziele;
      const Z = R.zusatz(SP), dran = new Set(), P = SP.P, klein = t => String(t || '').toLocaleLowerCase('de-DE');
      for (const e of F.liste) {
        if (!['ok', 'teil'].includes(e.status)) continue;
        for (const x of e.aktionen) {
          if (x.typ !== 'video') continue;
          const kand = Z.filter(v => !x.was || v.art === x.was), frei = kand.filter(v => !dran.has(v.asset));
          const wort = klein(x.name).split(/[^\p{L}\d]+/u).filter(w => w.length >= 3);
          // 1. die Nummer, 2. der Name steht im Dateinamen („Kater“ und kater.mp4), 3. das Nächste, das noch nicht dran war
          const heisst = v => wort.some(w => klein(P.assets[v.asset].name).includes(w));
          const z = x.nr ? kand[x.nr - 1] : frei.find(heisst) || kand.find(heisst) || frei[0];
          if (!z) { x.fehlt = true; continue; }
          dran.add(z.asset); x.ziel = z; x.zielArt = z.art; x.nrIst = Z.filter(v => v.art === z.art).indexOf(z) + 1;
        }
      }
      return (F.ziele = Z);
    };
    // Für den Schritt „Bilder einsetzen“ der Automatik: die Fotos, die per Ansage kommen, mit ihrer Stelle (das erste Wort danach).
    // Dauer: etwa 4 Sekunden, mit „zehn Sekunden“ länger, mit „Regie: zurück“ bis dorthin. „Groß“ oder „reinschneiden“: bildfüllend.
    const bilder = (SP, W, F) => {
      ziele(SP, F);
      const L = SP.tlWords().filter(x => !x.hide), out = [], an = ['ok', 'teil'];
      const nach = e => { const w = W[e.b]; return L.findIndex(q => q.seg.take.id === e.k && q.seg.asset === w.asset && q.w.s >= w.e - 0.001); };
      F.liste.forEach((e, ei) => {
        if (!an.includes(e.status)) return;
        for (const x of e.aktionen) {
          if (x.typ !== 'video' || x.zielArt !== 'foto') continue;
          // das erste Wort derselben Aufnahme, das nach der Ansage zu hören ist (die Ansage selbst ist herausgeschnitten)
          const i = nach(e); if (i < 0) continue;
          let dur = x.sek || 4;
          // „Regie: zurück“ vor der nächsten Einblendung in derselben Aufnahme beendet das Foto dort
          for (let q = ei + 1; q < F.liste.length; q++) {
            const f = F.liste[q]; if (f.k !== e.k) break; if (!an.includes(f.status)) continue;
            if (f.aktionen.some(y => y.typ === 'video')) break;
            const z = f.aktionen.find(y => y.typ === 'zurueck'); if (!z) continue;
            const j = nach(f), bis = j >= 0 ? L[j].t0 : SP.tl.dur;
            // wie bei Videos: Mit einer angesagten Dauer zählt „zurück“ nur, wenn es vor ihrem Ende kommt
            if (bis - L[i].t0 >= 1 && (!x.sek || bis - L[i].t0 < x.sek)) { dur = bis - L[i].t0 + 0.1; x.bisZurueck = true; z.fuerFoto = x; }
            break;
          }
          x.wort = L[i].w.i; out.push({ id: x.ziel.asset, word: i, dur: Math.min(30, dur), max: 30, layout: x.gross || x.art === 'rein' ? 'voll' : x.form || undefined, wieder: true });
        }
      });
      // Das nächste angesagte Bild beendet das vorige (wie bei Einblendungen): Sonst fände das zweite keinen Platz
      out.sort((p, q) => p.word - q.word);
      for (let q = 0; q + 1 < out.length; q++) out[q].dur = Math.min(out[q].dur, Math.max(1.3, L[out[q + 1].word].t0 - L[out[q].word].t0 - 0.4));
      return out;
    };
    // Einblendungen auf der Zeitleiste: [{ t0, t1, seg }], neu gebaut, sobald sich das Projekt ändert
    const einblendungen = SP => {
      haken(SP);
      if (clipCache) return clipCache;
      clipCache = [];
      for (const c of (SP.P.regie && SP.P.regie.clips) || []) {
        const A = SP.A.get(c.asset); if (!A || A.kind !== 'video' || !(A.dur > 0.3)) continue;
        const p0 = SP.tlAt(c.take, c.s); if (!p0 || !p0.seg) continue;
        // Ist der Satz an dieser Stelle herausgenommen, entfällt die Einblendung mit ihm (wie ein Bild, SP.itemTime): Sonst läge sie über dem nächsten
        // Läuft sie aber bis „zurück“ oder eine Zahl von Sekunden, beginnt sie eben mit dem nächsten Satz, der noch da ist
        if (!p0.in && p0.seg.a - c.s > 0.6 && p0.seg.a > (typeof c.s1 === 'number' ? c.s1 : c.s + (c.dur > 4 ? c.dur : 0)) - 0.5) continue;
        let t1 = p0.t + (c.dur || 4);
        if (typeof c.s1 === 'number') { const p1 = SP.tlAt(c.take, c.s1); if (p1 && p1.seg) t1 = p1.t; }       // bis „zurück“
        // Sie endet spätestens, wo diese Aufnahme auf der Zeitleiste endet: nie über ein eingefügtes Video oder die nächste Aufnahme hinweg
        let ende = p0.seg.t1; for (let i = SP.tl.segs.indexOf(p0.seg) + 1; i < SP.tl.segs.length && SP.tl.segs[i].take.id === c.take; i++) ende = SP.tl.segs[i].t1;
        t1 = Math.min(t1, ende, p0.t + A.dur - 0.05, SP.tl.dur); if (t1 - p0.t < 0.3) continue;
        clipCache.push({ t0: p0.t, t1, key: c.key, s: c.s, seg: { asset: c.asset, a: 0, b: A.dur, t0: p0.t, einblendung: true, take: { id: 'ein-' + c.asset, asset: c.asset, a0: 0, b0: A.dur, kept: [[0, A.dur]], frame: (((SP.P.regie.park || []).find(p => p.asset === c.asset) || {}).frame) || { mode: 'auto', x: 0.5, y: 0.5, zoom: 1 }, vol: 0 } } });
      }
      // Beginnt eine, während eine andere noch läuft, endet die frühere dort
      clipCache.sort((x, y) => x.t0 - y.t0);
      for (let i = 0; i + 1 < clipCache.length; i++) if (clipCache[i].t1 > clipCache[i + 1].t0) clipCache[i].t1 = clipCache[i + 1].t0;
      clipCache = clipCache.filter(c => c.t1 - c.t0 >= 0.3);
      return clipCache;
    };
    R.einblendungen = einblendungen;
    // Welches andere Video ist an dieser Stelle der Zeitleiste zu sehen? { seg, s } (wie ein Abschnitt, für getImg) oder null
    R.einblendung = (SP, P, g, t) => {
      const C = P.regie && P.regie.clips; if (!C || !C.length || P.multi) return null;
      for (const c of einblendungen(SP)) if (t >= c.t0 && t < c.t1) return { seg: c.seg, s: Math.max(0, Math.min(c.seg.b - 0.04, t - c.t0)) };
      return null;
    };
    // Was an dieser Stelle gilt: { d: {con, exp, temp, sat, vib}, look: undefined | '' (Grundlook) | Name, zoom }
    R.an = (SP, asset, s) => {
      const L = zonenVon(SP, asset); if (!L) return null;
      let d = null, look, zoom, any = false;
      for (const z of L) {
        if (s < z.a || s >= z.b) continue; any = true;
        if (z.reset) { d = null; look = undefined; }
        if (z.d) { d = d || {}; for (const k in z.d) d[k] = (d[k] || 0) + z.d[k]; }
        if (z.look !== undefined) look = z.look;
        if (z.zoom !== undefined) zoom = z.zoom;
      }
      // Mehrere Ansagen addieren sich („mehr Kontrast“, später „noch mehr“), aber nie über den Bereich der Regler hinaus
      if (d) for (const k in d) d[k] = Math.min(1, Math.max(-1, d[k]));
      return any ? { d, look, zoom } : null;
    };
    R.zoom = (SP, asset, s) => { const z = R.an(SP, asset, s); return z && z.zoom ? z.zoom : 1; };
    R.uebergang = (SP, g) => {
      if (!g) return undefined;
      // Mitten in einer Einblendung und an ihrem Ende wird hart geschnitten: Im Übergang käme sonst kurz das Hauptvideo durch
      const K = SP.P.regie && SP.P.regie.clips;
      if (K && K.length && !SP.P.multi) for (const c of einblendungen(SP)) if (g.t0 > c.t0 + 0.02 && g.t0 < c.t1 + 0.05) return 'keiner';
      const C = SP.P.regie && SP.P.regie.cuts; if (!C || !C.length) return undefined;
      for (const c of C) if (c.asset === g.asset && amSchnitt(g, c)) return c.art;
      return undefined;
    };
    // Der Abschnitt, der nach der Ansage beginnt: ab der Mitte der Ansage (dort ist sicher geschnitten) bis kurz nach ihrem Ende.
    // So trifft es auch, wenn die Endkontrolle den Schnitt noch um ein paar Bilder verschiebt
    const amSchnitt = (g, c) => g.a >= (typeof c.von === 'number' ? c.von : c.s - 0.08) - 1e-6 && g.a <= c.s + (typeof c.von === 'number' ? 0.25 : 0.08);

    // Projekt-Datei prüfen (aus SP.cleanProject heraus): nur bekannte Felder, Zahlen in Grenzen
    R.clean = (q, Rp) => {
      if (!q || typeof q !== 'object') return undefined;
      const keys = l => (Array.isArray(l) ? l : []).filter(k => typeof k === 'string' && k.length < 120).slice(0, 400);
      const num = (v, a, b, d) => (typeof v === 'number' && isFinite(v) ? Math.min(b, Math.max(a, v)) : d);
      const out = leer(); out.aus = keys(q.aus); out.keine = keys(q.keine); out.ja = keys(q.ja);
      if (q.claude && typeof q.claude === 'object') for (const [k, v] of Object.entries(q.claude).slice(0, 200)) if (v && Array.isArray(v.aktionen)) out.claude[k] = { aktionen: v.aktionen.slice(0, 6).map(pruefen).filter(Boolean) };
      for (const z of (Array.isArray(q.zonen) ? q.zonen : []).slice(0, 2000)) {
        if (!z || !Rp.assets[z.asset]) continue;
        const o = { asset: z.asset, a: num(z.a, 0, 86400, 0), b: num(z.b, 0, 86400, 0), ord: num(z.ord, -1e6, 1e6, 0), key: typeof z.key === 'string' ? z.key.slice(0, 120) : '' };
        if (o.b <= o.a) continue;
        if (z.reset === true) o.reset = true;
        if (z.d && typeof z.d === 'object') { const d = {}; for (const k of ['con', 'exp', 'temp', 'sat', 'vib']) if (typeof z.d[k] === 'number' && isFinite(z.d[k])) d[k] = num(z.d[k], -1, 1, 0); if (Object.keys(d).length) o.d = d; }
        if (z.look === '' || (typeof z.look === 'string' && LOOKNAME[z.look])) o.look = z.look;
        if (typeof z.zoom === 'number') o.zoom = num(z.zoom, 1, 2, 1);
        out.zonen.push(o);
      }
      for (const c of (Array.isArray(q.cuts) ? q.cuts : []).slice(0, 500)) if (c && Rp.assets[c.asset] && TRANSNAME[c.art]) out.cuts.push({ asset: c.asset, s: num(c.s, 0, 86400, 0), ...(typeof c.von === 'number' && isFinite(c.von) ? { von: num(c.von, 0, 86400, 0) } : {}), art: c.art, key: typeof c.key === 'string' ? c.key.slice(0, 120) : '' });
      const ids = (l, have) => keys(l).filter(id => have.some(o => o.id === id));
      out.texte = ids(q.texte, Rp.texts || []); out.einstieg = ids(q.einstieg, Rp.takes || []);
      out.titel = typeof q.titel === 'string' ? q.titel.slice(0, 200) : ''; out.abspann = typeof q.abspann === 'string' ? q.abspann.slice(0, 200) : '';
      const hat = id => (Rp.takes || []).some(o => o.id === id), video = id => typeof id === 'string' && Rp.assets[id] && Rp.assets[id].kind === 'video';
      for (const c of (Array.isArray(q.clips) ? q.clips : []).slice(0, 100)) if (c && video(c.asset) && typeof c.take === 'string' && hat(c.take)) out.clips.push({ asset: c.asset, take: c.take, s: num(c.s, 0, 86400, 0), dur: num(c.dur, 0.3, 600, 4), ...(typeof c.s1 === 'number' && isFinite(c.s1) ? { s1: num(c.s1, 0, 86400, 0) } : {}), key: typeof c.key === 'string' ? c.key.slice(0, 120) : '' });
      out.rein = ids(q.rein, Rp.takes || []);
      for (const p of (Array.isArray(q.teile) ? q.teile : []).slice(0, 100)) if (Array.isArray(p) && p.length === 2 && hat(p[0]) && hat(p[1])) out.teile.push([p[0], p[1]]);
      for (const p of (Array.isArray(q.park) ? q.park : []).slice(0, 50)) if (p && video(p.asset)) {
        const o = { asset: p.asset, i: Math.round(num(p.i, 0, 500, 0)), a0: num(p.a0, 0, 86400, 0), b0: num(p.b0, 0, 86400, 0), vol: num(p.vol, 0, 4, 1) };
        if (p.frame && typeof p.frame === 'object' && ['auto', 'fill', 'blur', 'fit'].includes(p.frame.mode)) o.frame = { mode: p.frame.mode, x: num(p.frame.x, 0, 1, 0.5), y: num(p.frame.y, 0, 1, 0.5), zoom: num(p.frame.zoom, 1, 4, 1) };
        out.park.push(o);
      }
      out.caps = num(q.caps, 0.5, 2, 1);
      if (q.vor && typeof q.vor === 'object') {
        const v = q.vor, o = {}, str = x => (typeof x === 'string' ? x.slice(0, 200) : ''), paar = (x, f) => (x && typeof x === 'object' && f(x.vor) && f(x.nach) ? { vor: x.vor, nach: x.nach } : null);
        const zahl = x => typeof x === 'number' && isFinite(x) && x >= 0 && x <= 400, bool = x => typeof x === 'boolean';
        if (v.titel && typeof v.titel === 'object') o.titel = { on: v.titel.on === true, text: str(v.titel.text) };
        if (v.abspann && typeof v.abspann === 'object') o.abspann = { on: v.abspann.on === true, text: str(v.abspann.text) };
        if (paar(v.capsAn, bool)) o.capsAn = paar(v.capsAn, bool);
        if (paar(v.capsGr, zahl)) o.capsGr = paar(v.capsGr, zahl);
        if (paar(v.musikVol, zahl)) o.musikVol = paar(v.musikVol, zahl);
        // Die weggenommene Musik: nur einfache Werte, und nur wenn es die Datei noch gibt
        if (v.musikWeg && typeof v.musikWeg === 'object' && typeof v.musikWeg.asset === 'string' && Rp.assets[v.musikWeg.asset]) { const m = {}; for (const [k, x] of Object.entries(v.musikWeg).slice(0, 24)) if (typeof x === 'boolean' || (typeof x === 'number' && isFinite(x)) || (typeof x === 'string' && x.length < 120)) m[k] = x; o.musikWeg = m; }
        if (Object.keys(o).length) out.vor = o;
      }
      for (const e of (Array.isArray(q.liste) ? q.liste : []).slice(0, 200)) {
        if (!e || typeof e.key !== 'string') continue;
        out.liste.push({ key: e.key.slice(0, 120), said: String(e.said || '').slice(0, 400), status: ['ok', 'teil', 'unklar', 'vielleicht', 'nochnicht', 'aus', 'keine'].includes(e.status) ? e.status : 'unklar', stufe: e.stufe === 'vielleicht' ? 'vielleicht' : 'ja', t: num(e.t, 0, 86400, 0), was: (Array.isArray(e.was) ? e.was : []).filter(x => typeof x === 'string').map(x => x.slice(0, 200)).slice(0, 8), offen: (Array.isArray(e.offen) ? e.offen : []).filter(x => typeof x === 'string').map(x => x.slice(0, 200)).slice(0, 8), claude: !!e.claude, ...(typeof e.nimmt === 'string' && e.nimmt ? { nimmt: e.nimmt.slice(0, 200) } : {}), ...(typeof e.asset === 'string' && Rp.assets[e.asset] && typeof e.von === 'number' && typeof e.bis === 'number' ? { asset: e.asset, von: num(e.von, 0, 86400, 0), bis: num(e.bis, 0, 86400, 0) } : {}) });
      }
      return out;
    };

    /* ---------- In der Automatik: vor dem Schneiden ---------- */
    // Aufruf aus speech() der Automatik, Schritt 2. W wie SP.slipWords(). Liefert, was die Automatik braucht.
    R.automatik = async (SP, W, opt, res, X) => {
      if (SP.P.multi) return null;
      // Ausgeschaltet (einfacher Weg, Schalter „Auf Ansagen hören“ auf der Regie-Karte; M2): nichts deuten, nichts
      // schneiden. Die Liste vom letzten Lauf wird leer, sonst zählte „Deine Ansagen“ weiter.
      if (opt && opt.regie === false) { if (R.liste(SP.P).length) SP.live(P => { P.regie = Object.assign(R.von(P), { liste: [] }); }); res.ansagenOk = 0; return null; }
      const P = SP.P, q = R.von(P), sets = { aus: new Set(q.aus), keine: new Set(q.keine), ja: new Set(q.ja), claude: q.claude, namen: R.zusatz(SP).map(v => String(P.assets[v.asset].name || '').replace(/\.[^.]+$/, '').toLocaleLowerCase('de-DE')) };
      let F = finden(W, sets);
      // Was die Grammatik nicht verstanden hat, deutet Claude (nur mit eingeschaltetem „Claude führt Regie“); gemerkt im Projekt
      const offen = F.liste.filter(e => ['unklar', 'teil'].includes(e.status) && !q.claude[e.key] && (e.offen.length || !e.aktionen.length));
      if (offen.length && opt.claude && SP.suggest && SP.suggest.fn && !SP.suggest.off) {
        try {
          const list = offen.slice(0, 20).map((e, nr) => ({ nr, text: W.slice(e.a, e.b + 1).map(w => w.raw).join(' ') }));
          const j = await Promise.race([SP.suggest.fn.json(claudeFrage(list), { signal: X && X.run && X.run.ctl.signal, cache: false }), new Promise(ok => setTimeout(() => ok(null), 60000))]);
          // Keine brauchbare Antwort (Zeit abgelaufen, kein JSON): nicht merken, der nächste Lauf fragt wieder
          if (!j || !Array.isArray(j.ansagen)) throw new Error('keine Antwort');
          const got = claudeAntwort(j, list.map(x => x.nr));
          const neu = {}; for (const x of list) neu[offen[x.nr].key] = { aktionen: got[x.nr] || [] };
          SP.live(Q => { Q.regie = Object.assign(R.von(Q), { claude: { ...q.claude, ...neu } }); });
          F = finden(W, { ...sets, claude: { ...q.claude, ...neu } });
        } catch (e) { res.notes.push('Claude konnte die Ansagen gerade nicht deuten. Sie stehen wörtlich in der Liste.'); }
      }
      // Stil und Tempo gelten für die ganze Automatik: vor dem Schneiden
      let stil = null, menge = null, musikAn = false;
      for (const e of F.liste) if (['ok', 'teil'].includes(e.status)) for (const x of e.aktionen) { if (x.typ === 'stil') stil = x.stil; if (x.typ === 'menge') menge = x.menge; if (x.typ === 'musik' && x.an) musikAn = true; }
      if (musikAn) opt.music = true;
      const st = stil || menge ? (SP.styleFor ? SP.styleFor({ ...opt, style: stil || opt.style, menge: menge || opt.menge }) : null) || X.STYLES[stil || opt.style] : null;
      if (st) res.style = st.label;
      res.ansagen = F.liste.length; res.regieStand = R.stand(SP.P);
      if (X && X.run && F.liste.length) X.run.text = F.liste.length === 1 ? 'Eine Ansage gefunden' : F.liste.length + ' Ansagen gefunden';
      return {
        F, st,
        pre: F.tot,
        // „das bleibt drin“: die Versprecher-Suche darf den Satz davor nicht kürzen
        schuetzen: dead => { for (const i of F.schutz) if (dead[i] && dead[i].kind !== 'ansage') dead[i] = null; },
        bilder: () => bilder(SP, W, F),
        umsetzen: () => umsetzen(SP, W, F, res)
      };
    };

    /* ---------- Am Ende der Automatik: umsetzen ---------- */
    function umsetzen(SP, W, F, res) {
      const P = SP.P, liste = F.liste;
      // Wo geht es nach der Ansage weiter? Beginn des ersten behaltenen Stücks danach (Quellzeit), sonst die nächste Aufnahme
      const nachAnsage = e => {
        const k = SP.take(e.k); if (!k) return null;
        const ende = W[e.b].e - 0.05, r = k.kept.find(([x, y]) => y > ende + 0.02);
        return r ? { k, s: Math.max(r[0], Math.min(r[1], ende)) } : null;
      };
      const tlZeit = (k, s) => { for (const g of SP.tl.segs) if (g.take === k && s >= g.a - 0.01 && s < g.b) return g.t0 + Math.max(0, s - g.a); return null; };
      const takes = P.takes, zonen = [], cuts = [], texte = [];
      let titel = null, abspann = null, capsAn = null, capsGr = 0, musik = 1, musikAus = false, einstieg = null, fotos = 0;
      // Weitere Videos: die Liste der Zusatzvideos, welche schon dran waren, und die Einblendung, die gerade läuft (für „zurück“)
      ziele(SP, F);
      const genommen = new Set(), clips = [], clipInfo = [], einfuegen = [], zeitSchnitte = [], fotoIds = new Set(), fotoInfo = []; let laeuft = null;
      liste.forEach((e, ord) => {
        e.was = []; e.t = null;
        if (!['ok', 'teil'].includes(e.status)) return;
        const hier = nachAnsage(e), k = hier ? hier.k : SP.take(e.k), ki = takes.indexOf(k);
        // Nach der letzten Ansage einer Aufnahme geht es am Anfang der nächsten weiter (Zoom, Text und Übergang genauso wie Farbe)
        const nk = !hier && ki >= 0 ? takes[ki + 1] : null, pos = hier || (nk ? { k: nk, s: nk.kept.length ? nk.kept[0][0] : nk.a0 } : null);
        e.pos = pos;
        if (pos) e.t = tlZeit(pos.k, pos.s);
        const bisEnde = (k0, s0, extra) => { const out = []; if (k0) out.push({ asset: k0.asset, a: s0, b: k0.b0 + 0.001, ...extra }); for (let i = takes.indexOf(k0) + 1; i < takes.length; i++) out.push({ asset: takes[i].asset, a: takes[i].a0, b: takes[i].b0 + 0.001, ...extra }); return out; };
        const ueberall = extra => takes.map(t => ({ asset: t.asset, a: t.a0, b: t.b0 + 0.001, ...extra }));
        const satzBis = x => (x.satz ? W[x.satz[1]].e + 0.15 : pos ? pos.s + 2.5 : 0);
        // Die Wirkung beginnt in der Mitte der Ansage: Die ist herausgeschnitten, also gilt sie sicher ab dem ersten Bild danach
        const mitte = +((W[e.a].s + W[e.b].e) / 2).toFixed(3), ab = pos && pos.k.id === e.k ? Math.min(pos.s, Math.max(mitte, pos.k.a0)) : pos ? pos.k.a0 : 0;
        for (const x of e.aktionen) {
          const um = x.umfang || (e.amAnfang ? 'alles' : 'ab');
          // Liefert, ob es eine Stelle dafür gab (nach der letzten Ansage am Ende des Videos kommt nichts mehr)
          const zone = extra => {
            const z = { key: e.key, ord, ...extra }, n0 = zonen.length;
            if (um === 'alles') zonen.push(...ueberall(z));
            else if (um === 'satz') { if (pos) zonen.push({ asset: pos.k.asset, a: ab, b: satzBis(x), ...z }); }
            else if (pos) zonen.push(...bisEnde(pos.k, ab, z));
            return zonen.length > n0;
          };
          let ok = true;
          switch (x.typ) {
            case 'look': {
              if (x.reset) ok = zone({ reset: true, look: undefined });
              else if (x.farbe) ok = zone({ look: '' });
              else if (x.look) ok = zone({ look: x.look });
              else { const d = {}, i = (x.staerke || 2) - 1; for (const [kk, v] of Object.entries(x.d || {})) { if (kk === 'sat') { if (v > 0) { d.vib = [0.16, 0.3, 0.45][i]; d.sat = [0.05, 0.1, 0.18][i]; } else d.sat = -[0.15, 0.3, 0.5][i]; } else d[kk] = v * DELTA[kk][i]; } ok = zone({ d }); }
              break;
            }
            case 'zoom': ok = zone({ zoom: x.z }); break;
            case 'uebergang': if (pos && e.t > 0.05) cuts.push({ asset: pos.k.asset, s: pos.s, von: ab, art: x.art, key: e.key, e, i: e.was.length }); else ok = false; break;
            case 'text': case 'titel': case 'abspann': {
              if (x.typ === 'titel') titel = x.text;
              else if (x.typ === 'abspann') abspann = x.text;
              else if (pos) texte.push({ take: pos.k.id, s: +pos.s.toFixed(3), text: x.text, key: e.key });
              else ok = false;
              break;
            }
            case 'untertitel': if (x.an !== undefined) capsAn = x.an; else capsGr += x.groesse; break;
            // Ohne Musik im Projekt gibt es nichts lauter, leiser oder aus zu machen: ehrlich „ging hier nicht“
            case 'musik': if (!P.music) ok = false; else if (x.an) { /* läuft schon */ } else if (x.mal === 0) musikAus = true; else musik *= x.mal; break;
            case 'einstieg': if (x.bereich) einstieg = { e, x }; else ok = false; break;
            case 'raus': {
              if (!x.sek) { if (!x.bereich) ok = false; break; }
              // Nach der Uhr: nicht nur die Wörter, auch die Stille in dieser Zeit. Nie in ein Wort hinein, das bleibt
              const kk = SP.take(e.k), s1 = W[e.a].s; if (!kk) { ok = false; break; }
              const davor = W[(x.bereich ? x.bereich[0] : e.a) - 1], grenze = davor && davor.k === e.k ? davor.e + 0.1 : kk.a0;
              const s0 = Math.max(kk.a0, s1 - x.sek, grenze);
              if (s1 - s0 > 0.05) zeitSchnitte.push({ k: e.k, a: +s0.toFixed(3), b: +s1.toFixed(3) });
              else if (!x.bereich) { ok = false; break; }
              x.sekIst = +Math.max(0, s1 - s0).toFixed(1); x.anfang = s1 - x.sek < kk.a0 - 0.5;
              break;
            }
            case 'rein': ok = !!x.schliesst; break;
            case 'video': {
              const z = x.ziel;
              if (!z) { ok = false; break; }                       // nichts Passendes geladen (steht so in der Liste)
              if (z.art === 'foto') {
                // Das Foto hat der Schritt „Bilder einsetzen“ an diese Stelle gesetzt (R.automatik: bilder)
                const o = x.wort === undefined ? null : P.images.find(o => o.auto && o.asset === z.asset && o.take === e.k && o.word === x.wort);
                if (o) { x.dauer = +o.dur.toFixed(1); x.gesetzt = true; fotos++; fotoIds.add(o.id); fotoInfo.push({ id: o.id, x, e, i: e.was.length }); } else ok = false;
                break;
              }
              if (!pos || z.asset === pos.k.asset) { ok = false; break; }
              genommen.add(z.asset);
              if (x.art === 'rein') { const d = +Math.min(z.dur, x.sek || z.dur).toFixed(3); einfuegen.push({ asset: z.asset, take: pos.k.id, hauptAsset: pos.k.asset, s: +pos.s.toFixed(3), dur: d, key: e.key }); x.dauer = +d.toFixed(1); laeuft = null; }
              else {
                const c = { asset: z.asset, take: pos.k.id, s: +pos.s.toFixed(3), dur: +Math.min(z.dur, x.sek || 4).toFixed(3), key: e.key };
                clips.push(c); x.dauer = +c.dur.toFixed(1); laeuft = { c, x, max: z.dur }; clipInfo.push({ c, x, e, i: e.was.length });
              }
              break;
            }
            case 'zurueck':
              if (x.fuerFoto) { ok = !!x.fuerFoto.gesetzt; break; }          // beendet ein Foto: schon beim Einsetzen berücksichtigt (bilder)
              // beendet die laufende Einblendung an dieser Stelle (sie läuft höchstens so lange, wie das Zusatzvideo dauert)
              if (laeuft && pos && pos.k.id === laeuft.c.take && pos.s > laeuft.c.s + 0.3 && (!laeuft.x.sek || pos.s < laeuft.c.s + laeuft.c.dur)) { laeuft.c.s1 = +pos.s.toFixed(3); laeuft.c.dur = +Math.min(600, laeuft.max).toFixed(3); laeuft.x.bisZurueck = true; laeuft = null; }
              else ok = false;
              break;
            case 'bleibt': if (!x.bereich) ok = false; break;
            case 'stil': case 'menge': break;
            case 'nochnicht': ok = false; break;
            default: ok = false;
          }
          const txt = beschreiben(x) + (ok && ['look', 'zoom'].includes(x.typ) && !x.betonen && x.umfang !== 'satz' ? ' ' + UMFANG[um] : '');
          e.was.push(ok || x.typ === 'nochnicht' ? txt : txt + ' (ging hier nicht)');
        }
      });
      // Ein angesagtes Video sieht aus wie die Stelle, an der es steht, nicht wie sein alter Platz in der Reihe: Die Einblendung
      // nimmt beim Zeichnen die Farbe der Stelle im Hauptvideo (SP.gradeFor: zvon), das eingefügte Video bekommt sie hier.
      if (genommen.size) {
        const bleibt = zonen.filter(z => !genommen.has(z.asset)), dazu = [];
        for (const f of einfuegen) {
          const k = takes.find(t => t.id === f.take); if (!k) continue;
          for (const z of bleibt) { if (z.asset !== f.hauptAsset || f.s < z.a || f.s >= z.b || z.b < k.b0) continue; const { zoom, ...farbe } = z; if (farbe.d || farbe.look !== undefined || farbe.reset) dazu.push({ ...farbe, asset: f.asset, a: 0, b: +(f.dur + 0.001).toFixed(3) }); }
        }
        zonen.length = 0; zonen.push(...bleibt, ...dazu);
      }
      const cuts0 = cuts.map(({ e, i, ...c }) => c);
      SP.live(Q => {
        const q = Object.assign(R.von(Q), { zonen, cuts: cuts0, texte: [], einstieg: [], titel: '', abspann: '', caps: 1, vor: null }), vor = {};
        for (const t of texte) {
          const len = t.text.length, dur = Math.min(5, Math.max(2.2, 1.6 + len * 0.06)), id = SP.uid('x');
          Q.texts.push({ id, take: t.take, s: t.s, dur: +dur.toFixed(2), text: t.text, style: 'tafel', y: 0.24, size: len > 28 ? 56 : 70, auto: true });
          q.texte.push(id);
        }
        if (titel) { vor.titel = { on: !!Q.title.on, text: String(Q.title.text || '') }; Q.title = { ...Q.title, on: true, text: titel.slice(0, 200), dur: Math.min(3.6, Math.max(1.8, 1.4 + titel.length * 0.05)) }; q.titel = Q.title.text; }
        if (abspann) { vor.abspann = { on: !!Q.cta.on, text: String(Q.cta.text || '') }; Q.cta = { ...Q.cta, on: true, text: abspann.slice(0, 200) }; q.abspann = Q.cta.text; }
        if (capsAn !== null && Q.captions.on !== capsAn) { vor.capsAn = { vor: !!Q.captions.on, nach: capsAn }; Q.captions.on = capsAn; }
        if (capsGr) { q.caps = +(1 + 0.2 * Math.sign(capsGr) * Math.min(2, Math.abs(capsGr))).toFixed(2); const g0 = Q.captions.size; Q.captions.size = Math.round(Math.min(160, Math.max(30, g0 * q.caps))); vor.capsGr = { vor: g0, nach: Q.captions.size }; }
        if (Q.music) { if (musikAus) { vor.musikWeg = JSON.parse(JSON.stringify(Q.music)); Q.music = null; } else if (musik !== 1) { const v0 = Q.music.vol; Q.music.vol = +Math.min(2, Math.max(0, v0 * musik)).toFixed(3); vor.musikVol = { vor: v0, nach: Q.music.vol }; } }
        if (Object.keys(vor).length) q.vor = vor;
        for (const z of zeitSchnitte) { const k = Q.takes.find(t => t.id === z.k); if (k) k.kept = SP.iv.sub(k.kept, z.a, z.b); }
        if (einstieg) {
          const { e, x } = einstieg, k = Q.takes.find(t => t.id === e.k), a = W[x.bereich[0]], b = W[x.bereich[1]];
          if (k) { const s = Math.max(k.a0, a.s - 0.07), en = Math.min(k.b0, b.e + 0.12), kept = SP.iv.clip(k.kept, s, en); if (kept.length) { const id = SP.uid('t'); Q.takes.unshift({ ...JSON.parse(JSON.stringify(k)), id, a0: kept[0][0], b0: kept[kept.length - 1][1], kept }); q.einstieg.push(id); res.hook = W.slice(x.bereich[0], x.bereich[1] + 1).map(w => w.raw).join(' '); } }
        }
        // Weitere Videos. Was per Ansage kommt, steht nicht mehr zusätzlich in der Reihe (sonst liefe es zweimal).
        // (erst alle Plätze merken, dann herausnehmen: sonst verschieben sich die Plätze der späteren)
        const lage = {};
        Q.takes.forEach((t, i) => { if (genommen.has(t.asset) && !q.park.some(p => p.asset === t.asset)) { lage[t.asset] = { frame: JSON.parse(JSON.stringify(t.frame || { mode: 'auto', x: 0.5, y: 0.5, zoom: 1 })), vol: typeof t.vol === 'number' ? t.vol : 1 }; q.park.push({ asset: t.asset, i, a0: t.a0, b0: t.b0, ...lage[t.asset] }); } });
        Q.takes = Q.takes.filter(t => !genommen.has(t.asset));
        q.clips = clips.filter(c => Q.assets[c.asset] && Q.takes.some(t => t.id === c.take));
        // „reinschneiden“: die Aufnahme an der Stelle teilen und das Zusatzvideo dazwischensetzen
        for (const f of einfuegen) {
          if (!Q.assets[f.asset]) continue;
          const k = Q.takes.find(t => t.asset === f.hauptAsset && !q.einstieg.includes(t.id) && (t.id === f.take || q.teile.some(p => p[1] === t.id)) && f.s >= t.a0 - 0.001 && f.s <= t.b0 + 0.001); if (!k) continue;
          const i = Q.takes.indexOf(k), x = Math.max(k.a0, Math.min(k.b0, f.s)), von = lage[f.asset] || q.park.find(p => p.asset === f.asset) || {}, neu = { id: SP.uid('t'), asset: f.asset, a0: 0, b0: f.dur, kept: [[0, f.dur]], frame: JSON.parse(JSON.stringify(von.frame || { mode: 'auto', x: 0.5, y: 0.5, zoom: 1 })), vol: typeof von.vol === 'number' ? von.vol : 1 };
          const links = SP.iv.clip(k.kept, k.a0, x), rechts = SP.iv.clip(k.kept, x, k.b0);
          if (!links.length) Q.takes.splice(i, 0, neu);
          else if (!rechts.length) Q.takes.splice(i + 1, 0, neu);
          else {
            const zwei = { ...JSON.parse(JSON.stringify(k)), id: SP.uid('t'), a0: x, kept: rechts };
            k.b0 = x; k.kept = links; Q.takes.splice(i + 1, 0, neu, zwei);
            for (const o of Q.images) if (o.take === k.id && o.s >= x) o.take = zwei.id;
            for (const o of Q.texts) if (o.take === k.id && o.s >= x) o.take = zwei.id;
            for (const c of q.clips) if (c.take === k.id && c.s >= x) c.take = zwei.id;
            q.teile.push([k.id, zwei.id]);
          }
          q.rein.push(neu.id);
        }
        Q.regie = q;
      });
      R.zurueck();
      // Ehrlich bleiben: Kommt der Übergang an diesem Schnitt nicht an (zwei Blitze in einer Sekunde lässt die App nicht zu,
      // oder dort ist gar kein Schnitt), steht das in der Liste
      if (!SP.transPlan) for (const c of cuts) {
        const g = SP.tl.segs.find(g => g.asset === c.asset && amSchnitt(g, c)), ist = g ? SP.transOf(g) : undefined;
        if (!g || (c.art === 'keiner' ? ist && ist !== 'keiner' : ist !== c.art)) c.e.was[c.i] += ' (ging hier nicht)';
      }
      // Wie lange jede Einblendung wirklich zu sehen ist (sie endet mit ihrem Video, mit der Aufnahme oder an der nächsten Einblendung)
      if (clipInfo.length) { const EB = einblendungen(SP); for (const ci of clipInfo) { const h = EB.find(c => c.key === ci.c.key && c.seg.asset === ci.c.asset && Math.abs(c.s - ci.c.s) < 0.01); ci.x.dauer = h ? +(h.t1 - h.t0).toFixed(1) : 0; ci.e.was[ci.i] = beschreiben(ci.x) + (h ? '' : ' (ging hier nicht)'); } }
      for (const fi of fotoInfo) { const o = SP.P.images.find(o => o.id === fi.id), r = o && SP.itemTime(o); fi.x.dauer = r ? +(r.t1 - r.t0).toFixed(1) : 0; fi.e.was[fi.i] = beschreiben(fi.x) + (r ? '' : ' (ging hier nicht)'); }
      // Fotos, die die Automatik verteilt hat, liegen nicht auf einem Video, das du angesagt hast: dahinter, wenn dort Platz ist, sonst entfallen sie
      const belegt = [...einblendungen(SP).map(c => [c.t0, c.t1]), ...SP.tl.segs.filter(g => (SP.P.regie.rein || []).includes(g.take.id)).map(g => [g.t0, g.t1])];
      let ohnePlatz = 0;
      if (belegt.length && SP.P.images.some(o => o.auto && !fotoIds.has(o.id))) SP.live(Q => {
        const trifft = (a, b, L) => L.some(([x, y]) => a < y && b > x);
        for (const o of Q.images.filter(o => o.auto && !fotoIds.has(o.id))) {
          const r = SP.itemTime(o); if (!r || !trifft(r.t0, r.t1, belegt)) continue;
          const d = r.t1 - r.t0, b0 = belegt.find(([x, y]) => r.t0 < y && r.t1 > x); let t = r.t0;
          for (let n = 0; n < 8; n++) { const b = belegt.find(([x, y]) => t < y && t + d > x); if (!b) break; t = b[1] + 0.15; }
          const andere = Q.images.filter(q => q !== o).map(SP.itemTime).filter(Boolean).map(z => [z.t0 - 0.35, z.t1 + 0.35]);
          const geht = (t, d) => (t >= 0.5 && d >= 1.3 && t + d < SP.tl.dur - 0.3 && !trifft(t, t + d, belegt) && !trifft(t, t + d, andere) ? { t, d } : null);
          // dahinter; sonst davor, notfalls etwas kürzer
          const d2 = Math.min(d, b0[0] - 0.75), z = geht(t, d) || geht(b0[0] - 0.15 - d2, d2), p = z ? SP.srcAt(z.t) : null;
          if (p) { o.take = p.seg.take.id; o.s = +p.s.toFixed(3); o.dur = +z.d.toFixed(2); delete o.word; o.lead = 0; }
          else { Q.images = Q.images.filter(q => q !== o); ohnePlatz++; }
        }
      });
      if (ohnePlatz) { if (res.images) res.images = Math.max(0, res.images - ohnePlatz); (res.notes || (res.notes = [])).push(ohnePlatz === 1 ? 'Ein Bild fand neben deinen Einblendungen keinen Platz.' : ohnePlatz + ' Bilder fanden neben deinen Einblendungen keinen Platz.'); }
      // Zeitpunkte neu bestimmen (Einstieg, eingefügte Videos und Schnitte nach der Uhr verschieben alles dahinter)
      if (einstieg || einfuegen.length || genommen.size || zeitSchnitte.length) for (const e of liste) {
        if (e.t === null || !e.pos) continue;
        // Die Aufnahme kann inzwischen geteilt sein: das Stück desselben Videos, das diese Stelle enthält
        const g = SP.tl.segs.find(g => g.asset === e.pos.k.asset && !(SP.P.regie.einstieg || []).includes(g.take.id) && e.pos.s >= g.a - 0.01 && e.pos.s < g.b);
        e.t = g ? g.t0 + Math.max(0, e.pos.s - g.a) : e.t;
      }
      res.videos = { ein: clips.length, rein: einfuegen.length, fotos, zusatz: F.ziele.length };
      // Wo die Ansage in der Aufnahme steht (Quellzeit): Die Rückfrage im einfachen Weg spielt genau diese Stelle vor (docs/ABNAHME.md, RF2)
      const ort = e => { const x = W[e.a], y = W[e.b]; return x && y && typeof x.s === 'number' && typeof y.e === 'number' ? { asset: e.asset, von: +Math.max(0, x.s).toFixed(2), bis: +Math.max(x.s, y.e).toFixed(2) } : {}; };
      // Was eine noch unsichere Ansage beim „Rausschneiden“ mitnähme, im vierten Fall: „nimmt auch … mit“
      const mitRaus = x => (x.sek ? (x.anfang ? 'alles davor' : `die ${dauerText(x.sek)} davor`) : x.ab ? 'alles danach' : x.bis ? 'alles davor' : x.n > 1 ? `die ${x.n} Sätze davor` : 'den Satz davor');
      // Ging nichts von dem, was verstanden wurde („Bild 12“, das es nicht gibt), ist die Ansage nicht umgesetzt: Dann fragt die Regie nach (RF1)
      for (const e of liste) if (e.status === 'ok' && (e.was || []).length && e.was.every(t => / \(ging hier nicht\)$/.test(t)) && !e.aktionen.every(x => x.typ === 'rein' || (x.typ === 'zurueck' && !/\d|weg|raus|aus/.test(e.said)))) e.status = 'nochnicht';      // „zurück“, wenn nichts mehr läuft: Der Wunsch ist schon erfüllt
      const out = liste.map(e => ({ key: e.key, said: e.said, status: e.status, stufe: e.stufe, ...(e.status === 'vielleicht' && e.aktionen.some(x => x.typ === 'raus') ? { nimmt: mitRaus(e.aktionen.find(x => x.typ === 'raus')) } : {}), t: e.t === null ? 0 : +e.t.toFixed(2), was: e.status === 'ok' || e.status === 'teil' || e.status === 'nochnicht' ? (e.was && e.was.length ? e.was : e.aktionen.map(beschreiben)) : [], offen: e.offen, claude: e.claude, ...ort(e) }));
      SP.live(Q => { Q.regie = Object.assign(R.von(Q), { liste: out }); });
      res.ansagenListe = out;
      res.ansagenOk = out.filter(e => e.status === 'ok' || e.status === 'teil').length;
      return out;
    }

    // Eine Ansage umschalten: 'aus' (nicht umsetzen), 'keine' (war keine Ansage: Wörter zurück), 'ja' (doch umsetzen), 'an'
    R.schalten = (SP, key, wie) => SP.edit('Ansage ' + (wie === 'an' ? 'an' : wie === 'aus' ? 'aus' : wie === 'keine' ? 'zurückgeholt' : 'umgesetzt'), P => {
      const q = R.von(P), weg = l => l.filter(k => k !== key);
      q.aus = weg(q.aus); q.keine = weg(q.keine); q.ja = weg(q.ja);
      if (wie === 'aus') q.aus.push(key); else if (wie === 'keine') q.keine.push(key); else if (wie === 'ja') q.ja.push(key);
      P.regie = q;
    });
    // Schalter: was gerade eingestellt ist (gilt ab dem nächsten Lauf) und welcher Knopf dazu passt
    R.STATUS = { ok: 'Umgesetzt', teil: 'Teilweise umgesetzt', unklar: 'Nicht verstanden', vielleicht: 'Vielleicht eine Ansage?', nochnicht: 'Geht noch nicht', aus: 'Ausgeschaltet', keine: 'War keine Ansage' };
    R.wahl = (P, e) => {
      const q = R.von(P), jetzt = q.aus.includes(e.key) ? 'aus' : q.keine.includes(e.key) ? 'keine' : q.ja.includes(e.key) ? 'ja' : null;
      const vielleicht = e.stufe === 'vielleicht';
      const anders = jetzt === 'aus' ? e.status !== 'aus' : jetzt === 'keine' ? e.status !== 'keine' : jetzt === 'ja' ? e.status === 'vielleicht'
        : e.status === 'aus' || e.status === 'keine' || (vielleicht && e.status !== 'vielleicht');
      let knopf;
      if (jetzt === 'aus') knopf = { label: 'Wieder an', wie: 'an' };
      else if (jetzt === 'keine') knopf = { label: 'Doch eine Ansage', wie: 'an' };
      else if (jetzt === 'ja') knopf = { label: 'Doch nicht', wie: 'an' };
      else if (vielleicht) knopf = { label: 'Ist eine Ansage', wie: 'ja' };   // nicht verstanden: wird herausgeschnitten und wörtlich gelistet
      else if (['ok', 'teil', 'aus'].includes(e.status)) knopf = { label: 'Ausschalten', wie: 'aus' };
      else knopf = { label: 'War keine Ansage', wie: 'keine' };
      const hinweis = !anders ? '' : jetzt === 'aus' ? 'Wird beim nächsten Rechnen ausgeschaltet.' : jetzt === 'keine' ? 'Die Wörter kommen beim nächsten Rechnen zurück ins Video.'
        : jetzt === 'ja' ? 'Wird beim nächsten Rechnen herausgeschnitten.' : e.status === 'keine' ? 'Wird beim nächsten Rechnen wieder herausgeschnitten.'
          : vielleicht ? 'Bleibt beim nächsten Rechnen im Video.' : 'Wird beim nächsten Rechnen wieder umgesetzt.';
      return { jetzt, anders, knopf, hinweis };
    };
    R.liste = P => (R.von(P).liste || []);
    R.zahlen = P => { const L = R.liste(P); return { n: L.length, ok: L.filter(e => e.status === 'ok' || e.status === 'teil').length, offen: L.filter(e => ['unklar', 'vielleicht', 'nochnicht'].includes(e.status)).length }; };
    // Rückfragen (docs/ABNAHME.md, RF1 bis RF7): was die App nicht sicher verstanden hat und noch niemand entschieden hat.
    // vielleicht: steht noch im Video. unklar: ist herausgeschnitten, umgesetzt ist nichts. teil: ein Stück blieb unverstanden.
    // nochnicht: verstanden, aber die App kann es nicht. gesehen: Schlüssel der Ansagen, die schon beantwortet sind
    R.FRAGLICH = ['vielleicht', 'unklar', 'teil', 'nochnicht'];
    R.fragen = (P, gesehen) => { const q = R.von(P), weg = new Set(gesehen || []); return R.liste(P).filter(e => R.FRAGLICH.includes(e.status) && !weg.has(e.key) && !q.aus.includes(e.key) && !q.keine.includes(e.key) && !q.ja.includes(e.key)); };
    R.geaendert = (P, stand) => JSON.stringify((({ aus, keine, ja }) => ({ aus, keine, ja }))(R.von(P))) !== stand;
    R.stand = P => JSON.stringify((({ aus, keine, ja }) => ({ aus, keine, ja }))(R.von(P)));

    // Profi-Werkzeuge, Reiter Automatik: Abschnitt „Deine Ansagen“
    R.panel = (SP, U, h, r) => {
      const L = R.liste(SP.P); if (!L.length) return [];
      const X = SP.auto, neu = r && r.regieStand !== undefined && R.geaendert(SP.P, r.regieStand);
      const rows = L.map(e => {
        const w = R.wahl(SP.P, e), cls = w.anders ? 'info' : e.status === 'ok' ? 'ok' : ['unklar', 'nochnicht'].includes(e.status) ? 'warn' : 'info';
        return h('div', { class: 'bef ' + cls },
          h('div', null,
            h('span', { class: 'gr' }, R.STATUS[e.status] || 'Ansage', e.claude ? ' · von Claude gedeutet' : '', e.t ? ' · ' + SP.time(e.t, 1) : ''),
            h('div', null, '„' + kurz(e.said) + '“'),
            ...(e.was || []).map(t => h('div', { class: 'hint' }, t)),
            ...(e.status === 'teil' ? e.offen || [] : []).map(t => h('div', { class: 'hint' }, 'Nicht verstanden: „' + kurz(t) + '“')),
            e.status === 'unklar' ? h('div', { class: 'hint' }, 'Tipp: Wörter von der Regie-Karte nehmen.') : null,
            w.hinweis ? h('div', { class: 'hint' }, w.hinweis) : null),
          U.btn(w.knopf.label, () => { R.schalten(SP, e.key, w.knopf.wie); SP.renderPanel(); }, { cls: 'leicht' }));
      });
      const z = R.zahlen(SP.P);
      return [U.sec('Deine Ansagen',
        h('p', { class: 'hint' }, `${z.ok} von ${z.n} umgesetzt. Die Ansagen selbst sind aus Bild, Ton und Untertiteln herausgeschnitten.`),
        h('div', { class: 'list' }, rows),
        neu ? U.btn('Neu rechnen mit deinen Änderungen', () => X.start({}), { cls: 'primary voll', icon: 'auto' }) : null)];
    };
  }

  if (typeof module === 'object' && module.exports) module.exports = R; else root.SP_REGIE = R;
})(typeof window !== 'undefined' ? window : globalThis);
