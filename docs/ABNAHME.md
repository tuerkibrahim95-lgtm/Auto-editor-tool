# Abnahme: Woran „fertig“ gemessen wird

Der Anspruch ist Kino-Niveau. Die Liefervorgaben eines Kinofilms (ProRes, 5.1-Ton, Dialog auf −27 LKFS) passen aber nicht
auf ein Reel: Instagram will H.264 hochkant und spielt Ton um −14 LUFS ab. Übertragbar ist die Arbeitsweise: feste Grenzen
mit Zahlen, gemessen von einem Werkzeug, das nicht zur App gehört, auf dem Gerät, auf dem es zählt. Diese Datei hält die
Grenzen fest, sagt, woher sie kommen, wie gemessen wird, und was der letzte Stand ist.

Ein Kriterium gilt erst als erfüllt, wenn es **am Handy** gemessen ist. Der Lauf in Chrome (bei jedem Push) fängt
Rückschritte ab, ersetzt das Handy aber nicht: anderer Encoder, anderer Ton-Codec, andere Farbumrechnung.

## So wird gemessen

| Was | Womit |
| --- | --- |
| Prüfmuster | `web/app/muster.mp4` (erzeugt mit `tools/quality/make_pattern.py`): 8 s, 1080 × 1920, 30 Bilder/s. Zwölf Farbfelder, ein Bildzähler aus hellen und dunklen Blöcken, zu jeder vollen Sekunde ein Blitz im Bild und ein Piepton |
| Am Handy | Zahnrad → **Messlauf**. Die App rechnet das Muster (ohne Bewegung, ohne Untertitel, Full HD, Qualität „Hoch“) und sichert `schnittplatz-messung-<Datum>-<Uhrzeit>.mp4` in Filme/Schnittplatz. Das offene Projekt wird vorher gespeichert und bleibt unter „Projekte“ |
| Auswertung | `python3 tools/quality/measure.py schnittplatz-messung-….mp4 --muster --quelle web/app/muster.mp4 --ohne-ton` |
| Lautheit | `python3 tools/quality/measure.py export.mp4` an einem Export mit Sprache (das Muster hat nur Pieptöne) |
| Untertitel und Schnitt | Drei Vergleichsaufnahmen in `tools/quality/referenz`, gesprochen von espeak-ng (`tools/quality/make_speech.py`): A (77 Wörter, Stimme de, 175 Wörter/min), B (59 Wörter, de+f3, 195) und C (61 Wörter, de+m3, 150), jeweils anderer Text. Beginn und Ende jedes Worts meldet der Synthesizer selbst; nach einer Pause gilt der erste hörbare Ton. Die Seite schreibt mit der echten Spracherkennung mit, `tools/quality/measure_captions.py` vergleicht Wörter, Zeiten, Untertitel-Datei, Karten im Bild und Schnitte. Eingestellt wird nur an A; B und C dienen als Gegenprobe gegen Zuschneiden auf eine Aufnahme |
| Werkbank | `node tools/smoke/wortzeiten.mjs a b c`: dieselbe Messung ohne den ganzen Smoke-Test, die Erkennung je Aufnahme nur einmal (Ergebnis zwischengespeichert), danach in Sekunden |
| Echte Sprache | Du liest den Text unten am Handy ein, lässt mitschreiben und sicherst die Untertitel (.srt). `python3 tools/quality/measure_captions.py tools/quality/referenz/sprache-woerter.json - aufnahme.srt` misst daraus Trefferquote, Standzeit und Lesetempo. Wann genau jedes Wort beginnt, weiß bei einer echten Aufnahme niemand, darum hier keine Zeiten |
| Bei jedem Push | Derselbe Messlauf in Chrome, das Mitschreiben aller drei Vergleichsaufnahmen, danach dieselbe Auswertung (`.github/workflows/android.yml`). Die Messdateien des letzten Laufs liegen im Zweig `messdateien` |

`measure.py` nutzt nur ffprobe und ffmpeg (Lautheit über den Filter `ebur128`), nichts vom Schnittplatz. Gegenprobe des
Werkzeugs: Das Muster gegen sich selbst gemessen besteht alles (Versatz 0,1 ms, Farbe 1 von 255). Eine absichtlich
verdorbene Datei (Ton 50 ms verschoben, ein Bild entfernt, falsche Farbkennzeichnung) fällt in genau diesen drei Punkten durch.

`measure_captions.py` ordnet die erkannten Wörter dem bekannten Text über die Editierdistanz zu (ersetzt, fehlt, zu viel;
Groß- und Kleinschreibung und Satzzeichen zählen nicht) und misst Zeiten nur an Wörtern, die in beiden gleich sind.
Gegenprobe: An erfundenen Daten mit eingebauten Fehlern (ein Wort fehlt, eins falsch, eins zu viel, ein Ausreißer von
150 ms, eine Zeile der Datei eine Sekunde verrutscht) findet es genau diese. Die Vergleichsaufnahmen prüfen sich beim
Erzeugen selbst: Wortfolge gleich dem Text, nach jeder Pause setzt der Ton 2 bis 94 ms nach dem gemeldeten Beginn ein
(der stille Verschluss bei K, P, T), der Ton im MP4 liegt auf 0,00 ms wie die Ausgabe des Synthesizers. Sie sind
eingefroren, damit Messungen über Wochen vergleichbar bleiben: hier und auf GitHub kommen dieselben Zahlen heraus.

## Kriterien

Herkunft: **N** = Norm oder Vorgabe der Plattform, **E** = eigene Festlegung (strenger als die Norm oder dort nicht geregelt).

### Datei

| Nr. | Kriterium | Grenze | Herkunft |
| --- | --- | --- | --- |
| D1 | Behälter | MP4, Verzeichnis am Anfang (startet sofort) | N: Instagram nimmt MP4; Verzeichnis vorn ist E |
| D2 | Bild-Kodierung | H.264, 4:2:0, 8 Bit | N: gängige Vorgabe für Reels |
| D3 | Bildgröße | 1080 × 1920 | N: Instagram verlangt mindestens 720 Pixel, Seitenverhältnis bis 9:16. Volle Größe ist E |
| D4 | Bildrate | 30 Bilder/s, jedes Bild auf 1 ms genau an seinem Platz | N: mindestens 30 Bilder/s. Gleichmäßigkeit ist E |
| D5 | Farbkennzeichnung | BT.709, begrenzter Bereich, im Behälter und im Bildstrom | E: ohne Kennzeichnung raten Abspieler |
| D6 | Schlüsselbilder | höchstens alle 2 s | E |
| D7 | Ton-Kodierung | AAC-LC, 48 kHz, Stereo, ab 128 kbit/s | N: AAC ist die gängige Vorgabe. Datenrate ist E |
| D8 | Länge Bild und Ton | Unterschied höchstens 50 ms | E |

### Ton

| Nr. | Kriterium | Grenze | Herkunft |
| --- | --- | --- | --- |
| T1 | Lautheit (gesamt, ITU-R BS.1770) | −14 LUFS ± 1 | N: üblicher Zielwert für Instagram und andere Plattformen |
| T2 | Spitze (True Peak) | höchstens −1 dBTP | N: üblicher Wert, damit nach dem Neukodieren nichts übersteuert |

### Ton zu Bild

| Nr. | Kriterium | Grenze | Herkunft |
| --- | --- | --- | --- |
| S1 | Versatz | höchstens ein halbes Bild (16,7 ms) | E. Zum Vergleich: EBU R 37 erlaubt Ton 40 ms früher bis 60 ms später, ITU-R BT.1359 nennt 45 und 125 ms als Schwelle des Bemerkens |
| S2 | Auseinanderlaufen über die Länge | höchstens 5 ms | E |

### Bild

| Nr. | Kriterium | Grenze | Herkunft |
| --- | --- | --- | --- |
| B1 | Bildfolge | jedes Bild genau einmal: keins doppelt, keins fehlt | E |
| B2 | Farbtreue | je Farbfeld höchstens 4 von 255 Abweichung in Rot, Grün, Blau | E |
| B3 | Bildtreue zur Quelle | SSIM mindestens 0,97 (Helligkeit) | E |

### Untertitel

Zwei Dinge: die **Untertitel-Datei** (.srt, für Plattformen, die eigene Untertitel zeigen) folgt klassischen Regeln nach
Netflix, unabhängig vom Stil. Die **Karten im Bild** folgen dem gewählten Stil (1 bis 9 Wörter je Karte), im Takt der Rede.

| Nr. | Kriterium | Grenze | Herkunft |
| --- | --- | --- | --- |
| U1 | Einsatz der Wörter (Karten im Bild heben das gesprochene Wort hervor) | 90 % höchstens 2 Bilder (67 ms) neben dem Ton, keins über 200 ms | E, Maßstab wie U2 |
| U2 | Einsatz der Untertitel in der Datei | 90 % höchstens 2 Bilder (67 ms) neben dem ersten Wort, keiner über 200 ms | N: Netflix, Einsatz auf 1 bis 2 Bilder genau. 90 % und 200 ms sind E |
| U3 | Standzeit eines Untertitels (Datei) | mindestens 5/6 s, höchstens 7 s | N: Netflix |
| U4 | Lesetempo (Datei) | höchstens 17 Zeichen je Sekunde, Leer- und Satzzeichen mitgezählt. Spricht der Sprecher selbst schneller, muss der Untertitel die längste erlaubte Standzeit ausschöpfen (bis 12 Bilder nach dem Ton, höchstens bis 2 Bilder vor dem nächsten) | N: Netflix Deutsch, 17 Zeichen/s; Nachlauf bis 12 Bilder. Netflix erreicht die 17 durch Kürzen, wörtliche Untertitel kürzen nicht |
| U5 | Trefferquote der Erkennung | an echter Sprache (deine Aufnahme, „Text zum Einlesen“) höchstens 13 % Wortfehler. An Aufnahme A im Lauf bei jedem Push höchstens 8 % (Schutz gegen Rückschritt, gemessen 5,2 %) | N: Whisper-Paper, whisper-small auf Common Voice 9 Deutsch 13,0 %. Die App soll nicht schlechter erkennen als das Modell |
| U6 | Untertitel-Datei richtig geschrieben | Zeiten auf 1 ms wie berechnet, dieselben Wörter wie im Bild, höchstens 2 Zeilen zu 42 Zeichen, mindestens 2 Bilder Abstand | N: Netflix (42 Zeichen, 2 Zeilen, 2 Bilder). Zeiten und Wörter sind E |
| U7 | Karten im Bild ohne verwaiste Wörter | ein Wort steht nur dann allein, wenn es allein eine Phrase ist | E: typografische Regel (keine Waisen); sonst blitzt ein Wort am Satzende kurz auf |

### Schnitt

| Nr. | Kriterium | Grenze | Herkunft |
| --- | --- | --- | --- |
| W1 | Schnitt an der Wortgrenze: Ein Wort wird herausgeschnitten wie beim Löschen im Text. Die linke Kante muss zwischen dem Ende des Vorgängers und dem Beginn des Worts liegen, die rechte zwischen dem Ende des Worts und dem Beginn des Nachfolgers | 90 % der Schnitte höchstens 30 ms außerhalb, keiner über 80 ms | E: 30 ms ist etwa ein Plosiv. Mehr hört man als abgeschnittenen Anlaut oder als Rest des gelöschten Worts |

### Am Handy

| Nr. | Kriterium | Grenze | Herkunft |
| --- | --- | --- | --- |
| H1 | Selbsttest (Zahnrad → Selbsttest) | alle Punkte bestanden | E |
| H2 | Messlauf | D1 bis D8, S1, S2, B1 bis B3 bestanden, Ton als AAC | E |
| H3 | Lautheit an einer echten Aufnahme mit Sprache | T1, T2 bestanden | E |
| H4 | Tempo des Exports | Messlauf (8 s Video) in höchstens 16 s | E |
| H5 | Standfestigkeit | ein Reel von 60 s dreimal hintereinander ohne Absturz und ohne schwarze Bilder | E |

## Stand

### Chrome ohne Grafikkarte auf GitHub (Lauf bei jedem Push)

Gemessen am 9. Dezember 2026, Seite 1.0.5 mit den Anpassungen dieses Stands, Chrome 158.0.8127.88. Die Fassung steht in
jedem Protokoll.

| Nr. | Ergebnis | |
| --- | --- | --- |
| D1 bis D6, D8 | bestanden | 1080 × 1920, 30,000 Bilder/s ohne Abweichung, BT.709, Schlüsselbild alle 2,00 s. Bild und Ton gleich lang (15,033 s) |
| D7 | nicht messbar | Chrome unter Linux kann kein AAC schreiben, die Seite weicht auf Opus aus. Am Handy muss AAC stehen |
| T1, T2 | bestanden | −14,0 LUFS, Spitze −4,8 dBTP (Export des Beispiels) |
| S1 | bestanden | 0,0 ms (vorher 12,5 ms, siehe „Behoben“) |
| S2 | bestanden | 0,0 ms |
| B1 | bestanden | 240 Bilder, keins doppelt, keins fehlt |
| B2 | bestanden | 1 von 255 |
| B3 | bestanden | SSIM 0,9999 |

### Untertitel und Schnitt (Vergleichsaufnahmen, Chrome)

Stil „pop“ (3 Wörter je Karte). Auf GitHub und hier dieselben Zahlen. In Klammern der Stand vor dieser Runde.

| Nr. | A (de, 175) | B (de+f3, 195) | C (de+m3, 150) | |
| --- | --- | --- | --- | --- |
| U1 | 71 % (42 %), größte 453 ms (638) | 63 % (40 %), größte 238 ms (495) | 78 % (41 %), größte 254 ms (501) | **Lücke**: Ziel 90 %, keins über 200 ms. Mitte jetzt −6 bis −13 ms (vorher bis +54) |
| U2 | 100 %, größte 65 ms | 100 %, größte 45 ms | 100 %, größte 65 ms | bestanden |
| U3 | 1,99 bis 4,77 s | 1,61 bis 3,44 s | 2,84 bis 5,11 s | bestanden (vorher 7 von 29 Zeilen unter 5/6 s, kürzeste 0,19 s) |
| U4 | bis 18,7; 2 so schnell wie gesprochen | bis 21,1; 7 so schnell wie gesprochen | bis 16,4 | bestanden. Die Aufnahmen selbst: A 16,5 Zeichen/s, B ist schneller |
| U5 | 5,2 % | 13,6 % | 4,9 % | Angabe; A gegen Rückschritt geschützt. Synthetische Sprache sagt wenig über echte |
| U6 | 8 Untertitel, ohne Fehler | 7, ohne Fehler | 6, ohne Fehler | bestanden |
| U7 | 31 Karten, keine Waise | 23, keine | 22, keine | bestanden |
| W1 | 41 % (14 %), 90 % bis 195 ms (343) | 24 % (10 %), 90 % bis 174 ms (410) | 57 % (21 %), 90 % bis 195 ms (306) | **Lücke**: Ziel 90 % höchstens 30 ms |

Im Lauf bei jedem Push stehen U1 und W1 als bekannte Lücken: sichtbar im Protokoll, aber kein Fehler des Laufs. Alles
andere gilt dort streng, für alle drei Aufnahmen.

### Zweiter Rechner (dieselbe Fassung von Chrome, Intel Xeon mit AVX-512, ohne Grafikkarte)

Alles wie oben, nur B2 **verfehlt**: 9 von 255, Blau kommt als 0, 0, 182 statt 0, 0, 191 heraus. Siehe unten.

### Handy

Offen, das sind die Tests. Die App lief noch auf keinem Gerät unter Messung. Gebraucht werden: die Datei aus dem Messlauf,
ein Export einer echten Aufnahme mit Sprache, ein Bild des Selbsttests und die .srt-Datei zum „Text zum Einlesen“.

## Offene Entscheidung: Wortgrenzen hören statt schätzen (U1, W1)

Woher die Zeiten kommen: Die Spracherkennung (Whisper) liefert Text in Abschnitten, mit Zeitmarken nur an deren Grenzen,
oft grob (bei A alle 14 auf ganzen Sekunden, bei B und C teils feiner). Wann jedes Wort beginnt und endet, schätzt die Seite: Sie
verteilt die Wörter nach ihrer Dauer über die Sprechabschnitte und zieht Grenzen auf Täler im Pegel. Eine akustische
Erkennung der Wortgrenzen gibt es nicht.

Was diese Runde an der Schätzung verbessert hat, an allen drei Aufnahmen in dieselbe Richtung:

- Sprechabschnitte ohne das Polster fürs Schneiden: Satzanfänge kamen im Mittel 55 ms zu früh, Pausen wirkten 80 ms
  kürzer, und Wörter rutschten über Satzpausen („…auf dein Handy geht. Probier…“: „geht“ 638 ms zu spät).
- Dauer eines Worts aus Lauten und Silben statt nur aus Silben („starkes“ dauert länger als „Video“).
- Dehnung vor Satzzeichen und vor Pausen, wie in jeder Sprache am Ende einer Phrase.

Warum das nicht bis zum Ziel reicht: Weitere Stellschrauben (Gewicht von Kommas an Abschnittsgrenzen, Schwelle für
Silbenkerne, Gewicht der Kerne) verbessern A und verschlechtern B oder umgekehrt. Das ist Zuschneiden, kein Fortschritt.
Die Silbenkerne im Pegel liegen je Abschnitt im Mittel um etwa eine Silbe neben der wahren Zahl, auch im Vokalband.

Wie es Profis machen: Klassische Aligner (Kaldi, Montreal Forced Aligner) treffen Wortgrenzen im Mittel auf 19 bis 25 ms;
Whispers eigene Wortzeiten (Cross-Attention) liegen in Vergleichen deutlich weiter daneben, im besten Fall rund 41 ms.

**Vorschlag: Vosk.** Kaldi-basiert, läuft auf Android, Lizenz Apache 2.0. Das kleine deutsche Modell
(vosk-model-small-de-0.15) hat 45 MB und braucht zur Laufzeit etwa 300 MB Speicher. Es würde den Text von Whisper auf den
Ton legen (Erkennung auf genau diese Wörter beschränkt) und die Wortgrenzen liefern; Whisper bleibt für den Text. Andere
Sprachen behalten die Schätzung, bis ihr Modell dazukommt (Englisch 40 MB, Türkisch 35 MB).

Kosten: die App wird um rund 50 MB je Sprache größer, eine neue Komponente kommt dazu. Gewinn: Untertitel und vor allem
Schnitte an Wortgrenzen (Wort löschen, Füllwörter entfernen) auf dem Niveau eines Schnittprogramms. Ohne Vosk bleiben U1
und W1 auf dem Stand oben. Das entscheidest du.

## Bekannte Abweichungen

### B2: Blau hängt am Rechenweg des Browsers

Auf dem zweiten Rechner wurde ein Bild des Musters durch jede Stufe verfolgt:

| Stufe | Blaues Feld | |
| --- | --- | --- |
| Quelle | Rot/Grün/Blau 0, 0, 191 | |
| Von Chrome dekodiert (Rohwerte) | Y 28, U 212, V 120 | richtig |
| Von Chrome auf die Zeichenfläche gerechnet | 0, 0, 182 | **falsch** |
| Von der Seite für den Encoder gerechnet | Y 27, U 208, V 121 | richtig für 0, 0, 182 |

Chrome rechnet dort beim Zeichnen eines dekodierten Bildes den Blau-Anteil mit dem Faktor 2,0 statt 2,112 (BT.709). Das
passt auf alle zwölf Felder und trifft nur Farben mit viel oder wenig Blau, Grau bleibt genau. Es sieht nach einer
Festkomma-Grenze der Umrechnung auf dem Prozessor aus. Die eigene Umrechnung der Seite (Rot/Grün/Blau nach YUV) ist auf
den Zähler genau, auf der Grafikkarte wie auf dem Prozessor. Auf GitHub rechnet dieselbe Fassung von Chrome genau (1 von
255). Der Unterschied liegt also am Prozessor: Chrome wählt je nach dessen Befehlssatz einen anderen Rechenweg.

Was das heißt: Der Fehler sitzt im Browser, nicht im Schnittplatz, und er hängt am Prozessor. Handys haben ARM-Prozessoren
mit wieder anderem Rechenweg, meist dekodiert dort die Hardware. Ob das Handy betroffen ist, zeigt nur der Messlauf. Die Seite
merkt den Fehler selbst: Ihre Dateiprüfung meldet dann „Bild weicht von der Vorlage ab“.

Der Lauf bei jedem Push prüft mit der strengen Grenze 4. Auf einem Rechner wie dem zweiten lässt sich die Grenze für
einen Lauf lockern (`--farbe-max 10`), damit die übrigen Punkte sichtbar bleiben.

Falls das Handy betroffen ist: Die Seite rechnet dekodierte Bilder dann selbst um (Rohwerte lesen, eigene Matrix), statt
es dem Browser zu überlassen. Das kostet Tempo und wird nur gebaut, wenn die Messung es verlangt.

## Behoben in dieser Runde

| Was | Ursache | Wirkung |
| --- | --- | --- |
| Ton 6 ms nach dem Bild (S1) | Der Kompressor der Stimme (Studio-Ton) schaut 6 ms voraus. Bei mehreren Spuren glich die Seite das aus, bei einer Stimme nicht. Gefunden, weil die Pieptöne schon in der Mischung (`SP.mixdown`) 6,0 ms zu spät lagen; trifft auch das Handy | Musik und Geräusche warten gleich lange, die Mischung zieht die Zeit ab. Bei mehreren Spuren bleibt die Rechnung für die Spuren gleich; die eingestreuten Geräusche warten dort jetzt ebenfalls (vorher kamen sie um die Zeit zu früh). Pieptöne in der Mischung bei −0,21 ms, in der Quelle bei −0,2 ms (vorher +5,8 ms) |
| Opus-Datei mehrdeutig (S1, Ausweichweg unter Linux) | Vorlauf des Encoders (312 Abtastwerte) nur in `dOps`, ohne Schnittliste. Je nach Spieler beginnt die Rede bei 0 oder 6,5 ms | Vorlauf auch in der Schnittliste, wie es die Einbettung in MP4 vorsieht. ffmpeg und `measure.py` lesen jetzt gleich; Bild und Ton gleich lang |
| Zeitstempel der Untertitel-Datei (U6) | Sekunden und Millisekunden getrennt gerundet: 12,9996 s wurde 00:00:12,000, eine Sekunde zu früh | aus ganzen Millisekunden gerechnet, mit eigenem Test |
| Untertitel-Datei hing am Bildstil (U2 bis U4) | Die .srt war eine Kopie der Karten: im Stil „pop“ 3 Wörter je Zeile, im Stil „Ein Wort“ ein Wort je Zeile | eigene klassische Untertitel nach Netflix: ein Satz je Untertitel, kurze Sätze zusammen, lange am Komma geteilt, 2 Zeilen zu 42 Zeichen, 5/6 bis 7 s, 2 Bilder Abstand, Nachlauf 12 Bilder |
| Einzelne Wörter blitzten auf (U7) | Karten stur nach Höchstzahl gefüllt: 4 Wörter wurden 3 + 1, das letzte stand 0,19 s | Phrasen gleichmäßig verteilt (2 + 2), Höchstzahl je Stil unverändert |
| Wortzeiten (U1, W1) | gepolsterte Abschnitte, Dauer nur aus Silben, keine Dehnung am Phrasenende | siehe oben, „Offene Entscheidung“ |

## Text zum Einlesen (U5)

Für die Trefferquote an echter Sprache (Grenze 13 % Wortfehler): Lies diesen Text am Handy vor, so wie du ein Reel aufnimmst (Handy vor dir, normal
schnell, ohne Musik). Dann in der App „Automatisch mitschreiben“ tippen und im Export unter „Untertitel-Datei“ auf
„SRT sichern“ (landet in Downloads/Schnittplatz). Die .srt-Datei genügt zum Messen. Es ist derselbe Text wie in der
Vergleichsaufnahme A. Messen: `python3 tools/quality/measure_captions.py tools/quality/referenz/sprache-woerter.json - aufnahme.srt --wer-max 13`.

> Hallo und herzlich willkommen zurück. Heute zeige ich dir, wie du aus einem langen Video in wenigen Minuten ein starkes Kurzvideo machst. Zuerst schneiden wir alle Pausen heraus, damit es keine Längen gibt. Danach kommen die Untertitel, Wort für Wort, genau im Takt der Sprache. Klingt einfach? Ist es auch. Am Ende prüfen wir Ton, Farbe und Schärfe, bevor das Video auf dein Handy geht. Probier es gleich selbst aus und sag mir, wie es geklappt hat!

## Reihenfolge

1. Entscheidung zu den Wortgrenzen (Vosk oder Stand lassen).
2. Tests am Handy: Messlauf, Selbsttest, Lautheit an einer echten Aufnahme, „Text zum Einlesen“, Tempo und
   Standfestigkeit (H1 bis H5, U5).
3. Lücken aus den Tests, die größte zuerst.
