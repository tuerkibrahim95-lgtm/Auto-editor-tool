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
| Untertitel und Schnitt | Drei Vergleichsaufnahmen in `tools/quality/referenz`, gesprochen von espeak-ng (`tools/quality/make_speech.py`): A (77 Wörter, Stimme de, 175 Wörter/min), B (59 Wörter, de+f3, 195) und C (61 Wörter, de+m3, 150), jeweils anderer Text. Den Beginn jedes Worts meldet der Synthesizer selbst; nach einer Pause gilt der erste hörbare Ton. Ende eines Worts: der letzte hörbare Ton, wenn bis zum nächsten Wort Stille folgt (ab 20 ms), sonst der Beginn des nächsten. Die Seite schreibt mit der echten Spracherkennung mit (Whisper für den Text, Vosk für die Wortgrenzen), `tools/quality/measure_captions.py` vergleicht Wörter, Zeiten, Untertitel-Datei, Karten im Bild und Schnitte. Eingestellt wird nur an A; B und C dienen als Gegenprobe gegen Zuschneiden auf eine Aufnahme |
| Werkbank | `node tools/smoke/wortzeiten.mjs a b c`: dieselbe Messung ohne den ganzen Smoke-Test, die Erkennung je Aufnahme nur einmal (Ergebnis zwischengespeichert), danach in Sekunden. `SP_TEXT=1`: der richtige Text, eingefügt wie in der App (statt Erkennung). `SP_OHNE_VOSK=1`: nur die Schätzung, zum Vergleich |
| Echte Sprache | Du liest den Text unten am Handy ein, lässt mitschreiben und sicherst die Untertitel (.srt). `python3 tools/quality/measure_captions.py tools/quality/referenz/sprache-woerter.json - aufnahme.srt` misst daraus Trefferquote, Standzeit und Lesetempo. Wann genau jedes Wort beginnt, weiß bei einer echten Aufnahme niemand, darum hier keine Zeiten |
| Bei jedem Push | Derselbe Messlauf in Chrome, das Mitschreiben aller drei Vergleichsaufnahmen und ihr Text eingefügt, danach dieselbe Auswertung (`.github/workflows/android.yml`). Die Messdateien des letzten Laufs liegen im Zweig `messdateien` |

`measure.py` nutzt nur ffprobe und ffmpeg (Lautheit über den Filter `ebur128`), nichts vom Schnittplatz. Gegenprobe des
Werkzeugs: Das Muster gegen sich selbst gemessen besteht alles (Versatz 0,1 ms, Farbe 1 von 255). Eine absichtlich
verdorbene Datei (Ton 50 ms verschoben, ein Bild entfernt, falsche Farbkennzeichnung) fällt in genau diesen drei Punkten durch.

`measure_captions.py` ordnet die erkannten Wörter dem bekannten Text über die Editierdistanz zu (ersetzt, fehlt, zu viel;
Groß- und Kleinschreibung und Satzzeichen zählen nicht) und misst Zeiten nur an Wörtern, die in beiden gleich sind.
Gegenprobe: An erfundenen Daten mit eingebauten Fehlern (ein Wort fehlt, eins falsch, eins zu viel, ein Ausreißer von
150 ms, eine Zeile der Datei eine Sekunde verrutscht) findet es genau diese. Die Vergleichsaufnahmen prüfen sich beim
Erzeugen selbst: Wortfolge gleich dem Text, nach jeder Pause setzt der Ton −4 bis 47 ms nach dem gemeldeten Beginn ein
(davor der Übergang im Synthesizer, danach der stille Verschluss bei K, P, T), der Ton im MP4 liegt auf 0,00 ms wie die
Ausgabe des Synthesizers. Sie sind eingefroren, damit Messungen über Wochen vergleichbar bleiben: hier und auf GitHub
kommen dieselben Zahlen heraus. Am 9. Dezember 2026 wurden ihre Wortzeiten korrigiert (siehe „Behoben“), der Ton blieb gleich.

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

Stil „pop“ (3 Wörter je Karte), Wortgrenzen von Vosk. Auf GitHub und hier dieselben Zahlen. In Klammern der Stand nur
mit der Schätzung, gemessen an denselben (korrigierten) Vergleichsaufnahmen.

| Nr. | A (de, 175) | B (de+f3, 195) | C (de+m3, 150) | |
| --- | --- | --- | --- | --- |
| U1 | 100 %, 90 % bis 25 ms, größte 51 ms (71 %, größte 468 ms) | 100 %, 29 ms, größte 47 ms (63 %, 238 ms) | 100 %, 29 ms, größte 43 ms (78 %, 254 ms) | bestanden. Mitte −3, −5 und −1 ms |
| U2 | 100 %, größte 17 ms | 100 %, größte 9 ms | 100 %, größte 15 ms | bestanden |
| U3 | 1,99 bis 4,77 s | 1,61 bis 3,44 s | 2,84 bis 5,11 s | bestanden |
| U4 | bis 18,5; 3 so schnell wie gesprochen | bis 21,1; 7 so schnell wie gesprochen | bis 16,4 | bestanden. Die Aufnahmen selbst: A 16,5 Zeichen/s, B ist schneller |
| U5 | 5,2 % | 13,6 % | 4,9 % | Angabe; A gegen Rückschritt geschützt. Synthetische Sprache sagt wenig über echte |
| U6 | 8 Untertitel, ohne Fehler | 7, ohne Fehler | 6, ohne Fehler | bestanden |
| U7 | 31 Karten, keine Waise | 23, keine | 22, keine | bestanden |
| W1 | 93 %, 90 % bis 26 ms, größte 51 ms (46 %, größte 380 ms) | 90 %, 43 ms, größte 58 ms (32 %, 211 ms) | 98 %, 24 ms, größte 32 ms (57 %, 244 ms) | bestanden. B knapp, siehe „Bekannte Abweichungen“ |

Eingefügter Text statt Erkennung (`SP_TEXT=1`, der richtige Text): alle Kriterien bestanden, U1 an allen drei
Aufnahmen 100 %, W1 93, 93 und 97 % (nur mit der Schätzung 47, 33 und 47 %).

Im Lauf bei jedem Push gelten alle Kriterien streng, für alle drei Aufnahmen. Dort steht auch, wie viele Wörter Vosk
gehört hat (A: 76 von 77) und wie lange es dauerte.

### Zweiter Rechner (dieselbe Fassung von Chrome, Intel Xeon mit AVX-512, ohne Grafikkarte)

Alles wie oben, nur B2 **verfehlt**: 9 von 255, Blau kommt als 0, 0, 182 statt 0, 0, 191 heraus. Siehe unten.

### Handy

Offen, das sind die Tests. Die App lief noch auf keinem Gerät unter Messung. Gebraucht werden: die Datei aus dem Messlauf,
ein Export einer echten Aufnahme mit Sprache, ein Bild des Selbsttests, die .srt-Datei zum „Text zum Einlesen“ und wie
lange das Mitschreiben dauerte (Whisper und Wortgrenzen).

## Wortgrenzen: Whisper schreibt, Vosk hört (U1, W1)

Die Spracherkennung (Whisper) liefert Text in Abschnitten, mit Zeitmarken nur an deren Grenzen, oft grob (bei A alle 14
auf ganzen Sekunden). Wann jedes Wort beginnt und endet, hat die Seite bisher geschätzt: Wörter nach ihrer Dauer über die
Sprechabschnitte verteilt, Grenzen auf Täler im Pegel. Weiter als bis 71 % (U1) und 46 % (W1) an A kam das nicht;
jede weitere Stellschraube verbesserte eine Aufnahme und verschlechterte eine andere.

So ist es jetzt, in der App:

1. Nach Whisper gibt die Seite dessen Speicher frei und lädt Vosk: Kaldi als WebAssembly (vosk-browser) mit dem kleinen
   deutschen Modell vosk-model-small-de-0.15 von Alpha Cephei, beides Apache 2.0, im Asset Pack und per SHA-256 geprüft.
2. Je Fenster hört Vosk denselben Ton wie Whisper, mit dessen Text als Grammatik (ein Sprachmodell nur aus diesen Wörtern,
   in dieser Folge). Zahlen werden ausgeschrieben („2024“ → „zweitausendvierundzwanzig“), zusammengesetzte Wörter, die das
   Modell nicht kennt, in bekannte Teile zerlegt („losgeflogen“ → „los geflogen“), alles Übrige steht als [unk].
3. Die gehörten Wörter werden den geschriebenen über die Editierdistanz zugeordnet. Wörter, die Vosk nicht findet, legt
   die Schätzung zwischen ihre gehörten Nachbarn; deren Kanten gelten dann auch für sie.
4. Vosk rechnet in Schritten von 30 ms und setzt Grenzen im Mittel 20 ms zu spät, an allen drei Stimmen gleich (+20, +21,
   +20 ms im Fluss der Rede). Das wird abgezogen. An echten Pausen (ab 120 ms Stille) rückt die Kante auf den Beginn oder
   das Ende des Tons, so wie die Seite ihn misst; kürzere Stille ist meist der Verschluss vor „d“, „t“, „b“.
5. Schnitt: An einer gehörten Grenze ohne Pause schneidet die Seite an der leisesten Stelle höchstens 15 ms neben der
   Grenze (ein halber Schritt von Vosk), statt im Umkreis von 50 ms. Liegt eine Pause dazwischen, kommt der Schnitt wie
   bisher hinein. Jedes Wort merkt sich, welche seiner Grenzen gehört sind, auch im gespeicherten Projekt.
6. Eingefügter Text oder eine Textdatei: erst geschätzt wie bisher, dann hört Vosk im Hintergrund nach („Wortgrenzen
   nachgehört.“). Die Zeiten kommen nur an, wenn bis dahin niemand die Wörter geändert hat. Untertitel-Dateien (.srt)
   bringen ihre Zeiten selbst mit und bleiben, wie sie sind.

Was es kostet: Die Test-APK wird 75 MB größer (338 statt 264 MB; Modell 67 MB, Vosk 4 MB). Am Rechner lädt Vosk in
1,6 s und hört dann eine Sekunde Sprache in etwa 0,1 s; im Speicher belegt es 115 MB, Whisper ist dann schon beendet. Wie
lange es am Handy dauert, zeigt der Test. Fällt Vosk aus (zu wenig Speicher, fehlendes Modell), bleibt es bei der Schätzung, und der
Hinweis nach dem Mitschreiben sagt es („Die Wortgrenzen sind nur geschätzt.“); den Fehler nennt `SP.asr.last.grenzen`.
Ob Vosk am Gerät läuft, zeigt der Selbsttest (Zahnrad → Selbsttest, Punkt „Wortgrenzen (Vosk)“): Er lädt das Modell und
hört eine Sekunde.

Grenzen: Das Modell kann nur Deutsch. Andere Sprachen behalten die Schätzung, bis ihr Modell dazukommt (Englisch 40 MB,
Türkisch 35 MB). Liedtexte („Liedtext mitschreiben“) auch: Gesang ist ungemessen, dafür gibt es keine Vergleichsaufnahme.

## Bekannte Abweichungen

### W1 an Aufnahme B: knapp, wegen zweier Verschlüsse

B besteht W1 mit genau 90 %. Vier der fünf Schnitte über 30 ms liegen an zwei Grenzen, vor „das“ und vor „bis“. Dort
summt zwischen den Wörtern rund 110 ms lang der Verschluss des „d“ und des „b“, um −40 dB, genau an der Schwelle für
„hörbar“. Vosk und die Seite hören darin eine kurze Stille und schneiden in deren Mitte; die Vergleichsaufnahme rechnet
das Summen dem Wort davor zu, weil der Synthesizer „das“ erst am Knall beginnen lässt. Beides ist vertretbar, zu hören
ist der Unterschied nicht. Der fünfte Schnitt folgt einem Hörfehler von Whisper („nicht“ statt „nichts“). Mit dem
richtigen Text (eingefügt) besteht B mit 93 %.

### Versatz von Vosk: an synthetischer Sprache eingemessen

Die 20 ms, um die Vosk Grenzen zu spät setzt, sind an den drei Stimmen von espeak-ng gemessen. An echter Sprache lässt
sich das nicht nachmessen, weil dort niemand weiß, wann genau jedes Wort beginnt. Spielraum bleibt: U1 erlaubt 67 ms,
gemessen sind 90 % bis 29 ms.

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
| Messfehler in den Vergleichsaufnahmen (U1, W1) | `make_speech.py` rechnete die Lautstärke in Abschnitten von 110 Abtastwerten, zählte sie aber als 5 ms statt 4,9887 ms. Beginn nach einer Pause und Ende vor einer Pause lagen dadurch um 0,23 % der Zeit zu spät, gegen Ende von A rund 55 ms, und 6 Wörter nach einer Pause galten als „im Fluss“. Gefunden, weil Vosk und die Lautstärke der Seite übereinstimmend früher lagen, mit einem Fehler, der mit der Zeit wuchs | richtig gerechnet, alle Wortzeiten mit `--zeiten` aus dem eingefrorenen Ton neu bestimmt, der Ton blieb gleich. Der Ton darf bis 10 ms vor der gemeldeten Stelle einsetzen (Übergang im Synthesizer) |
| Ende eines Worts vor kurzer Stille (W1) | Stille unter 120 ms (Verschluss vor „d“ oder „t“, kurze Pause am Komma) zählte nicht: Das Ende lag am Beginn des nächsten Worts, ein Schnitt mitten in diese Stille galt als bis zu 125 ms daneben | Ende am letzten hörbaren Ton, wenn mindestens 20 ms Stille folgen |
| Wortzeiten (U1, W1) | geschätzt: Abschnitte mit Polster, Dauer nur aus Silben, keine Dehnung am Phrasenende. Diese Schätzung ist verbessert und bleibt für andere Sprachen | Vosk hört die Grenzen (siehe „Wortgrenzen“): U1 an allen drei Aufnahmen 100 %, W1 90 bis 98 % |
| Schnitt an der Wortgrenze (W1) | die leiseste Stelle im Umkreis von 50 ms, oft im Verschluss des nächsten Lauts | an gehörten Grenzen höchstens 15 ms daneben |

## Text zum Einlesen (U5)

Für die Trefferquote an echter Sprache (Grenze 13 % Wortfehler): Lies diesen Text am Handy vor, so wie du ein Reel aufnimmst (Handy vor dir, normal
schnell, ohne Musik). Dann in der App „Automatisch mitschreiben“ tippen und im Export unter „Untertitel-Datei“ auf
„SRT sichern“ (landet in Downloads/Schnittplatz). Die .srt-Datei genügt zum Messen. Es ist derselbe Text wie in der
Vergleichsaufnahme A. Messen: `python3 tools/quality/measure_captions.py tools/quality/referenz/sprache-woerter.json - aufnahme.srt --wer-max 13`.

> Hallo und herzlich willkommen zurück. Heute zeige ich dir, wie du aus einem langen Video in wenigen Minuten ein starkes Kurzvideo machst. Zuerst schneiden wir alle Pausen heraus, damit es keine Längen gibt. Danach kommen die Untertitel, Wort für Wort, genau im Takt der Sprache. Klingt einfach? Ist es auch. Am Ende prüfen wir Ton, Farbe und Schärfe, bevor das Video auf dein Handy geht. Probier es gleich selbst aus und sag mir, wie es geklappt hat!

## Reihenfolge

1. Zusammenführen in `main` (deine Freigabe). Dann baut GitHub die APK mit Vosk.
2. Tests am Handy: Messlauf, Selbsttest, Lautheit an einer echten Aufnahme, „Text zum Einlesen“ samt Dauer des
   Mitschreibens, Tempo und Standfestigkeit (H1 bis H5, U5).
3. Lücken aus den Tests, die größte zuerst.
