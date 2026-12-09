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
| Bei jedem Push | Derselbe Messlauf in Chrome, danach dieselbe Auswertung (`.github/workflows/android.yml`) |

`measure.py` nutzt nur ffprobe und ffmpeg (Lautheit über den Filter `ebur128`), nichts vom Schnittplatz. Gegenprobe des
Werkzeugs: Das Muster gegen sich selbst gemessen besteht alles (Versatz 0,1 ms, Farbe 1 von 255). Eine absichtlich
verdorbene Datei (Ton 50 ms verschoben, ein Bild entfernt, falsche Farbkennzeichnung) fällt in genau diesen drei Punkten durch.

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

### Untertitel (Messung fehlt noch)

| Nr. | Kriterium | Grenze | Herkunft |
| --- | --- | --- | --- |
| U1 | Einsatz eines Worts gegen den Ton | höchstens 2 Bilder (67 ms) | N: Netflix verlangt den Einsatz auf 1 bis 2 Bilder genau |
| U2 | Standzeit einer Zeile | mindestens 5/6 s, höchstens 7 s | N: Netflix |
| U3 | Lesetempo | höchstens 17 Zeichen je Sekunde | N: Netflix |
| U4 | Trefferquote der Erkennung | noch festzulegen, an einer deutschen Vergleichsaufnahme mit bekanntem Text | E |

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
| U1 bis U4 | offen | Messung fehlt |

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

### S1: 12,5 ms Versatz auf dem Ausweichweg Opus

Der Versatz ist gleichbleibend und liegt in der Grenze. Er setzt sich zusammen aus 6,5 ms Vorlauf des Opus-Encoders, den
die Datei nicht über eine Schnittliste ausgleicht, und 6 ms, deren Herkunft offen ist. Für AAC misst die Seite den Vorlauf
des Encoders auf dem Gerät und gleicht ihn aus. Ob die 6 ms auch mit AAC bleiben, zeigt der Messlauf am Handy.

## Reihenfolge

1. Messlauf am Handy, Lautheit an einer echten Aufnahme, Selbsttest. Ohne diese Zahlen ist alles Weitere geraten.
2. Lücken aus der Handy-Messung, die größte zuerst.
3. Messung für die Untertitel (U1 bis U4): Vergleichsaufnahme mit bekanntem Text und bekannten Wortzeiten.
