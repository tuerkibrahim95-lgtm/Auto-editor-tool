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
| Untertitel | Vergleichsaufnahme `tools/quality/referenz/sprache.mp4`: 77 deutsche Wörter in 28 s, gesprochen von espeak-ng (`tools/quality/make_speech.py`). Den Beginn jedes Worts meldet der Synthesizer selbst, nach einer Pause gilt der erste hörbare Ton. Die Seite schreibt mit der echten Spracherkennung mit, `tools/quality/measure_captions.py` vergleicht Wörter, Zeiten, Zeilen und die .srt-Datei |
| Echte Sprache | Du liest den Text unten am Handy ein, lässt mitschreiben und sicherst die Untertitel (.srt). `python3 tools/quality/measure_captions.py tools/quality/referenz/sprache-woerter.json - aufnahme.srt` misst daraus Trefferquote, Standzeit und Lesetempo. Wann genau jedes Wort beginnt, weiß bei einer echten Aufnahme niemand, darum hier keine Zeiten |
| Bei jedem Push | Derselbe Messlauf in Chrome und das Mitschreiben der Vergleichsaufnahme, danach dieselbe Auswertung (`.github/workflows/android.yml`). Die Messdateien des letzten Laufs liegen im Zweig `messdateien` |

`measure.py` nutzt nur ffprobe und ffmpeg (Lautheit über den Filter `ebur128`), nichts vom Schnittplatz. Gegenprobe des
Werkzeugs: Das Muster gegen sich selbst gemessen besteht alles (Versatz 0,1 ms, Farbe 1 von 255). Eine absichtlich
verdorbene Datei (Ton 50 ms verschoben, ein Bild entfernt, falsche Farbkennzeichnung) fällt in genau diesen drei Punkten durch.

`measure_captions.py` ordnet die erkannten Wörter dem bekannten Text über die Editierdistanz zu (ersetzt, fehlt, zu viel;
Groß- und Kleinschreibung und Satzzeichen zählen nicht) und misst Zeiten nur an Wörtern, die in beiden gleich sind.
Gegenprobe: An erfundenen Daten mit eingebauten Fehlern (ein Wort fehlt, eins falsch, eins zu viel, ein Ausreißer von
150 ms, eine Zeile der Datei eine Sekunde verrutscht) findet es genau diese. Die Vergleichsaufnahme prüft sich beim
Erzeugen selbst: Wortfolge gleich dem Text, nach jeder Pause setzt der Ton 10 bis 94 ms nach dem gemeldeten Beginn ein
(der stille Verschluss bei K, P, T), der Ton im MP4 liegt auf 0,00 ms wie die Ausgabe des Synthesizers. Sie ist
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

| Nr. | Kriterium | Grenze | Herkunft |
| --- | --- | --- | --- |
| U1 | Einsatz der Wörter (die Seite hebt das gesprochene Wort hervor) | 90 % höchstens 2 Bilder (67 ms) neben dem Ton, keins über 200 ms | E, Maßstab wie U2 |
| U2 | Einsatz der Zeilen | 90 % höchstens 2 Bilder (67 ms) neben dem ersten Wort, keine über 200 ms | N: Netflix verlangt den Einsatz auf 1 bis 2 Bilder genau. 90 % und 200 ms sind E |
| U3 | Standzeit einer Zeile | mindestens 5/6 s, höchstens 7 s | N: Netflix |
| U4 | Lesetempo | höchstens 17 Zeichen je Sekunde | N: Netflix |
| U5 | Trefferquote der Erkennung | wird an deiner Aufnahme festgelegt (siehe „Text zum Einlesen“) | E |
| U6 | Untertitel-Datei gleich dem Bild | Zeiten auf 1 ms und Text gleich | E |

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

Gemessen am 4. und 9. Dezember 2026 an der Fassung 1.0.5 der Seite, Chrome 158.0.8127.88. Die Fassung steht in jedem Protokoll.

| Nr. | Ergebnis | |
| --- | --- | --- |
| D1 bis D6, D8 | bestanden | 1080 × 1920, 30,000 Bilder/s ohne Abweichung, BT.709, Schlüsselbild alle 2,00 s |
| D7 | nicht messbar | Chrome unter Linux kann kein AAC schreiben, die Seite weicht auf Opus aus. Am Handy muss AAC stehen |
| T1, T2 | bestanden | −14,0 LUFS, Spitze −4,8 dBTP (Export des Beispiels) |
| S1 | bestanden, mit Beobachtung | Ton 12,5 ms nach dem Bild, gleichbleibend. Siehe unten |
| S2 | bestanden | 0,0 ms |
| B1 | bestanden | 240 Bilder, keins doppelt, keins fehlt |
| B2 | bestanden | 1 von 255 |
| B3 | bestanden | SSIM 0,9999 |

### Untertitel (Vergleichsaufnahme, Chrome)

Gemessen am 9. Dezember 2026, Stil „pop“ mit 3 Wörtern je Zeile (Vorgabe der Seite). Auf GitHub und hier dieselben Zahlen.

| Nr. | Ergebnis | |
| --- | --- | --- |
| U1 | **Lücke** | 42 % von 73 Wörtern höchstens 67 ms daneben, 90 % höchstens 269 ms, größte 638 ms. Im Mittel 54 ms zu spät |
| U2 | **Lücke** | 43 % von 28 Zeilen höchstens 67 ms daneben, 90 % höchstens 269 ms, größte 638 ms |
| U3 | Lücke (Stil) | 0,19 bis 1,34 s, 7 von 29 Zeilen kürzer als 5/6 s |
| U4 | Lücke (Stil) | bis 26 Zeichen/s, 9 von 29 Zeilen über 17. Die Aufnahme selbst hat 16,5 Zeichen/s |
| U5 | Angabe | 5,2 % Wortfehler: 4 von 77 Wörtern falsch („schneiden“ → „scheiden“, „keine“ → „kein“, „Längen“ → „Rängen“, „Schärfe“ → „Schiffe“). Synthetische Sprache, sagt wenig über eine echte Aufnahme |
| U6 | bestanden | 29 von 29 Zeilen gleich |

Im Lauf bei jedem Push stehen U1 bis U4 als bekannte Lücken: sichtbar im Protokoll, aber kein Fehler des Laufs.

### Zweiter Rechner (dieselbe Fassung von Chrome, Intel Xeon mit AVX-512, ohne Grafikkarte)

Alles wie oben, nur B2 **verfehlt**: 9 von 255, Blau kommt als 0, 0, 182 statt 0, 0, 191 heraus. Siehe unten.

### Handy

Offen. Die App lief noch auf keinem Gerät unter Messung. Gebraucht werden: die Datei aus dem Messlauf, ein Export einer
echten Aufnahme mit Sprache, ein Bild des Selbsttests.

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

### U1, U2: Wörter liegen daneben, zum Satzende hin zu spät

Woher die Zeiten kommen: Die Spracherkennung liefert Text in Abschnitten. Wann jedes Wort beginnt, legt die Seite selbst
fest: Sie zählt Silben, verteilt die Wörter über die Sprechabschnitte und zieht Grenzen auf Täler im Pegel. Eine
akustische Erkennung der Wortgrenzen gibt es nicht. Die Einzelwerte zeigen zwei Fehler:

- **Satzanfänge kommen zu früh**, im Mittel 55 ms: 9 von 10 zwischen 30 und 85 ms zu früh, der zehnte („Probier“) ist
  durch den zweiten Fehler verschoben. Die Sprechabschnitte sind fürs Schneiden gepolstert:
  Der Beginn wandert über eine Schwelle zurück und bekommt 30 ms dazu, das Ende 50 ms. Für Schnitte ist das gewollt, damit
  kein Wortanfang fehlt. Die Wortzuordnung nimmt aber dieselben Abschnitte.
- **Wörter rutschen über eine Satzpause.** Der größte Ausreißer: „…auf dein Handy geht. Probier es…“. „geht“ landet im
  Abschnitt nach der Pause (638 ms zu spät). Die Wörter davor werden auf den Abschnitt gedehnt (bis 334 ms zu spät), die
  danach verschoben (bis 292 ms). Im Satz „…in wenigen Minuten ein starkes Kurzvideo machst“ läuft die Verteilung nach
  Silben bis 436 ms auseinander.

Ausgeschlossen: Der Import verschiebt den Ton nicht (gegen die WAV-Datei auf 0 ms gemessen), und die Vergleichsaufnahme
liegt im MP4 richtig.

### U3, U4: Netflix-Regeln gegen den Stil „pop“

Die Netflix-Regeln gelten für klassische Untertitel: ganze Sätze, zwei Zeilen, gekürzt zum Lesen. Der Stil „pop“ zeigt
3 Wörter im Takt der Sprache. Kurze Zeilen sind dort Absicht, und das Lesetempo folgt dem Sprecher (die Aufnahme selbst
hat 16,5 Zeichen/s, einzelne Zeilen bis 26). Ein klarer Fehler ist aber eine Zeile, die nur 0,19 s steht: Ein einzelnes
Wort am Satzende blitzt auf. Offen ist, welcher Maßstab für Reels gelten soll. Das ist eine Stilfrage.

### Behoben: Zeitstempel der Untertitel-Datei

Die .srt-Datei rundete Sekunden und Millisekunden getrennt. Eine Zeit knapp vor einer vollen Sekunde (Gleitkomma, etwa
12,9996 s) wurde so zu 00:00:12,000, die Zeile stand eine Sekunde zu früh in der Datei. Jetzt aus ganzen Millisekunden
gerechnet (Anpassung in `tools/prepare_assets.py`), mit eigenem Test.

### S1: 12,5 ms Versatz auf dem Ausweichweg Opus

Der Versatz ist gleichbleibend und liegt in der Grenze. Er setzt sich zusammen aus 6,5 ms Vorlauf des Opus-Encoders, den
die Datei nicht über eine Schnittliste ausgleicht, und 6 ms, deren Herkunft offen ist. Für AAC misst die Seite den Vorlauf
des Encoders auf dem Gerät und gleicht ihn aus. Ob die 6 ms auch mit AAC bleiben, zeigt der Messlauf am Handy.

## Text zum Einlesen (U5)

Für die Trefferquote an echter Sprache: Lies diesen Text am Handy vor, so wie du ein Reel aufnimmst (Handy vor dir, normal
schnell, ohne Musik). Dann in der App „Automatisch mitschreiben“ tippen und im Export unter „Untertitel-Datei“ auf
„SRT sichern“ (landet in Downloads/Schnittplatz). Die .srt-Datei genügt zum Messen. Es ist derselbe Text wie in der
Vergleichsaufnahme.

> Hallo und herzlich willkommen zurück. Heute zeige ich dir, wie du aus einem langen Video in wenigen Minuten ein starkes Kurzvideo machst. Zuerst schneiden wir alle Pausen heraus, damit es keine Längen gibt. Danach kommen die Untertitel, Wort für Wort, genau im Takt der Sprache. Klingt einfach? Ist es auch. Am Ende prüfen wir Ton, Farbe und Schärfe, bevor das Video auf dein Handy geht. Probier es gleich selbst aus und sag mir, wie es geklappt hat!

## Reihenfolge

1. Messlauf am Handy, Lautheit an einer echten Aufnahme, Selbsttest. Ohne diese Zahlen ist alles Weitere geraten.
2. Wortzeiten (U1, U2): Sprechabschnitte für die Wortzuordnung ohne Polster, keine Wörter über Satzpausen. Ziel: U1 und
   U2 an der Vergleichsaufnahme bestanden, Schnitte unverändert.
3. Deine Aufnahme des Texts oben: daran die Grenze für die Trefferquote (U5) festlegen.
4. Lücken aus der Handy-Messung, die größte zuerst.
5. Stilfrage U3, U4 entscheiden.
