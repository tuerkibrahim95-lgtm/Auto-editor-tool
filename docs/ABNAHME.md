# Abnahme: Woran „fertig“ gemessen wird

Der Anspruch ist Kino-Niveau. Die Liefervorgaben eines Kinofilms (ProRes, 5.1-Ton, Dialog auf −27 LKFS) passen aber nicht
auf ein Reel: Instagram will H.264 hochkant und spielt Ton um −14 LUFS ab. Übertragbar ist die Arbeitsweise: feste Grenzen
mit Zahlen, gemessen von einem Werkzeug, das nicht zur App gehört, auf dem Gerät, auf dem es zählt. Diese Datei hält die
Grenzen fest, sagt, woher sie kommen, wie gemessen wird, und was der letzte Stand ist.

Ein Kriterium gilt erst als erfüllt, wenn es **am Handy** gemessen ist. Der Lauf in Chrome auf GitHub fängt
Rückschritte ab, ersetzt das Handy aber nicht: anderer Encoder, anderer Ton-Codec, andere Farbumrechnung.

## So wird gemessen

| Was | Womit |
| --- | --- |
| Prüfmuster | `web/app/muster.mp4` (erzeugt mit `tools/quality/make_pattern.py`): 8 s, 1080 × 1920, 30 Bilder/s. Zwölf Farbfelder, ein Bildzähler aus hellen und dunklen Blöcken, zu jeder vollen Sekunde ein Blitz im Bild und ein Piepton |
| Übergangsmuster | `web/app/uebergang.mp4` (erzeugt mit `tools/quality/make_transitions.py`, Aufbau und Erwartung in `tools/quality/transitions.py`): 28 s, Szenen in Türkis und Bernstein, gleich hell, jede mit eigenem Bildzähler und Dauerton (440 und 660 Hz). Der Messlauf lädt es zweimal (zwei Aufnahmen) und schneidet nach dem Plan `web/app/uebergang.json`: jede Art einmal mit Abstand, dann Blitz, Schwarzblende und Lichtleck je mehrmals alle 0,3 s, dann Überblenden alle 0,2 bis 0,4 s, zuletzt ein Übergang zur zweiten Aufnahme, bei dem der ersten nach 3 Bildern das Material ausgeht. 24 Abschnitte, 15,9 s |
| Am Handy | Zahnrad → **Messlauf**. Die App rechnet beide Muster (ohne Bewegung, ohne Untertitel, Full HD, Qualität „Hoch“) und sichert `schnittplatz-messung-<Datum>-<Uhrzeit>.mp4` und `schnittplatz-uebergaenge-<Datum>-<Uhrzeit>.mp4` in Filme/Schnittplatz. Das offene Projekt wird vorher gespeichert und bleibt unter „Projekte“ |
| Auswertung | `python3 tools/quality/measure.py schnittplatz-messung-….mp4 --muster --quelle web/app/muster.mp4 --ohne-ton` und `python3 tools/quality/measure_transitions.py schnittplatz-uebergaenge-….mp4` |
| Lautheit | `python3 tools/quality/measure.py export.mp4` an einem Export mit Sprache (das Muster hat nur Pieptöne) |
| Untertitel und Schnitt | Drei Vergleichsaufnahmen in `tools/quality/referenz`, gesprochen von espeak-ng (`tools/quality/make_speech.py`): A (77 Wörter, Stimme de, 175 Wörter/min), B (59 Wörter, de+f3, 195) und C (61 Wörter, de+m3, 150), jeweils anderer Text. Den Beginn jedes Worts meldet der Synthesizer selbst; nach einer Pause gilt der erste hörbare Ton. Ende eines Worts: der letzte hörbare Ton, wenn bis zum nächsten Wort Stille folgt (ab 20 ms), sonst der Beginn des nächsten. Die Seite schreibt mit der echten Spracherkennung mit (Whisper für den Text, Vosk für die Wortgrenzen), `tools/quality/measure_captions.py` vergleicht Wörter, Zeiten, Untertitel-Datei, Karten im Bild und Schnitte. Eingestellt wird nur an A; B und C dienen als Gegenprobe gegen Zuschneiden auf eine Aufnahme |
| Werkbank Messlauf | `node tools/smoke/messlauf.mjs`: der Messlauf der App in Chrome, ohne den ganzen Smoke-Test, danach die Übergänge gemessen. `SP_VARIANTE=datei.js` lässt eigenen Code vorher in der Seite laufen (so entstanden die Gegenproben der App unten) |
| Werkbank | `node tools/smoke/wortzeiten.mjs a b c`: dieselbe Messung ohne den ganzen Smoke-Test, die Erkennung je Aufnahme nur einmal (Ergebnis zwischengespeichert), danach in Sekunden. `SP_TEXT=1`: der richtige Text, eingefügt wie in der App (statt Erkennung). `SP_OHNE_VOSK=1`: nur die Schätzung, zum Vergleich |
| Echte Sprache | Du liest den Text unten am Handy ein, lässt mitschreiben und sicherst die Untertitel (.srt). `python3 tools/quality/measure_captions.py tools/quality/referenz/sprache-woerter.json - aufnahme.srt` misst daraus Trefferquote, Standzeit und Lesetempo. Wann genau jedes Wort beginnt, weiß bei einer echten Aufnahme niemand, darum hier keine Zeiten |
| Bedienung | `node tools/smoke/bedienung.mjs`: die Seite der App in Chrome mit Handy-Maßen (412 × 915, Touch), frisch wie beim ersten Öffnen. Spielt den einfachen Weg mit Vergleichsaufnahme A durch und zählt die Taps (E1), zählt je Bildschirm Bedienelemente und gelbe Knöpfe (E2), sucht Fachwörter (E3), öffnet jeden Bereich der Profi-Werkzeuge und prüft die Erklärungen (E4, E5), misst jede Tippfläche (E6) und geht die Rückwege (E7). Was als Fachwort zählt, steht im Skript und unten bei E3 |
| Regie per Ansage (Text) | `node tools/smoke/regie-korpus.mjs`: Finden und Verstehen in Node, ohne Browser. 122 Ansagen aus `tools/smoke/regie-korpus.json`, jede mit zwei von zwölf Auslösern („Regie:“, „Regie.“, „Regie“ mit Pause, „Jetzt für die Kamera:“, „Notiz für den Schnitt:“, die Whisper-Schreibweise „Reggie:“ …), zwischen zwei normalen Sätzen mit Pausen. 100 Fallen, jede mit einem Auslöserwort („Das entsteht im Schnitt.“, „Die Kamera war teuer.“, „Regie führte …“). Dazu zwei Kontrollen mit anders gesagten Ansagen und neuen Fallen (die erste: 55 Ansagen, acht weitere Auslöser, 40 Fallen; die zweite in `tools/smoke/regie-kontrolle2.json`: 62 Ansagen, zwölf Auslöser, 40 Fallen, geschrieben vor der Revisionsrunde vom 10. Dezember 2026) und eine Stichprobe, an der nie eingestellt wird (`tools/smoke/regie-stichprobe.json`, 31 Ansagen, 20 Fallen, nur Angabe). Fest geprüft: 23 Sätze zu Richtung und Verneinung („zu warm“, „Kontrast raus“, „kein Schwarzweiß“), die Schalter am Text (nur die geschaltete Ansage ändert sich), und dass von einer Antwort von Claude nur Aktionen aus der festen Liste durchkommen, Text nur wörtlich aus der Ansage. Dazu die Sätze der Review-Runde (`tools/smoke/regie-review.json`): 63 Ansagen, bei denen ein falscher Griff schadet (erlaubt sind genau die genannten Aktionen, außerhalb der Ansage wird nichts geschnitten), 23 Fallen und 8 Sätze, in denen nach der Ansage ohne Pause weitergeredet wird |
| Regie per Ansage (App) | `node tools/smoke/regie.mjs`: die Seite der App in Chrome mit Handy-Maßen, einfacher Modus. Vergleichsaufnahmen A und B hintereinander, Bild ein buntes Testbild. In der echten Mitschrift sind neun Sätze durch Ansagen ersetzt (der Ton sagt dort weiter den alten Satz: Gemessen wird, was die App mit der Mitschrift macht). Prüft die Liste, das Schneiden, die Wirkung am Bild (je Ansage mit und ohne ihre Wirkung gezeichnet, 0,2 s vor und nach der Stelle), Schwarzweiß im fertigen Video, die Schalter über den einfachen Modus und den Abschnitt in den Profi-Werkzeugen. Danach zwei Aufnahmen (A und C) ohne Mitschreiben und ohne Video: Wirkung über die Grenze der Aufnahme, Ansage am Ende einer Aufnahme, Einstieg, zweiter Lauf |
| Hintergrund und Laden | `node tools/smoke/hintergrund.mjs`: die Seite der App in Chrome mit Handy-Maßen. Der einfache Weg mit Vergleichsaufnahme A einmal sichtbar und einmal verdeckt. „Verdeckt“ ist nachgestellt, wie Chrome es mit verdeckten Seiten hält: kein Bildtakt, Zeitgeber frühestens zur nächsten vollen Sekunde, `visibilityState` „hidden“. Verglichen werden Schnitte, Wörter, Untertitel, Zahl der Bilder, Länge und Dauer. Die App-Brücke ist eine Attrappe und schreibt mit, was der App gemeldet wird. Zum Laden: ein Video von zwei Minuten (Bild und Ton im Sekundentakt abwechselnd wie vom Handy), gezählt wird, was aus der Datei gelesen wird. Für den Platz: fünf kleine Videos nacheinander, danach die Kopien im Speicher der Seite gezählt. `SP_NUR=laden`, `l3` oder `speicher` misst nur einen Teil |
| Laden von Hand | `node tools/smoke/ladezeit.mjs video.mp4`: die Schritte des Ladens einzeln (Datei lesen, Ton lesen, Ton auswerten, Vorschaubilder) und die gelesene Menge. `SP_BREMSE=4` bremst den Prozessor auf ein Viertel. Nicht im Bau |
| Belichtung und Kontrast | `node tools/smoke/belichtung.mjs`: die Seite der App in Chrome mit Handy-Maßen. Zeichnet einen Sprecher vor einer Wand (richtig belichtet, dann wie von einer Kamera verdorben) und Bilder, die bleiben sollen; misst jedes wie die App (24 Vorschaubilder) und zeichnet es mit dem Grader der App, ohne Look und mit den Looks der vier Stile. Gegenprobe im selben Lauf ohne `web/app/belichtung.js`. Dazu der Regler „Bildbearbeitung“ bei 0, 25, 50, 75 und 100 % am selben Bild mit dem Stil Hollywood; im einfachen Modus misst `tools/smoke/bedienung.mjs` die Vorschau des Reglers. Kontaktbogen in `tools/smoke/out/belichtung.jpg`, Werte in `belichtung.json` (B4 bis B17) |
| Gesang stimmen | `node tools/smoke/gesang.mjs`: ohne Browser. Der Rechen-Arbeiter für Stimme und Musik aus der gebauten Seite rechnet wie `SP.prepareVoice` (Tonhöhe, Tonart und Stimmung, Ziel je 10 ms, Tonhöhenwandler) an künstlichem Gesang mit bekannter Wahrheit (`tools/smoke/gesang-synth.mjs`): zehn Lieder (Pop mit Frauenstimme, tiefe Männerstimme in Moll, Töne außerhalb der Tonart, schnelle Läufe, Zimmer mit Hall und Rauschen, Sopran, Bass, Liedtext mit Konsonanten, Hauch und rauen Enden, gesprochene Sätze zwischen gesungenen Zeilen, Musik im Mikrofon), jede Note absichtlich verstimmt, dazu Vibrato, Anschleifen, Legato, Konsonanten und Atmer, und eine Aufnahme von drei Minuten. Die Tonhöhe des Ergebnisses misst der Test selbst (Autokorrelation bei 48 kHz mit Parabel, rund 1 Cent genau). Bei Musik im Mikrofon misst er die Stimme allein: Der Tonhöhenwandler sucht seine Marken im Gemisch und verschiebt dieselben Stellen der Stimme ohne Musik. Gegenprobe im selben Lauf mit dem Arbeiter aus `web/schnittplatz.html`. Dazu die stufenlose Stärke (jede Stufe von 0 bis 100 %) und der Ausschnitt für das sofortige Hören, über dieselben Nachrichten, die die Seite dem Arbeiter schickt. Werte in `tools/smoke/out/gesang.json` (I1 bis I18) |
| Gesang hören | `node tools/smoke/gesang-hoeren.mjs`: die Seite der App in Chrome mit Handy-Maßen bekommt ein gesungenes Video (den Messgesang, die Wahrheit ist bekannt) und ein Sprechvideo und geht den einfachen Weg: die Zeile unter dem fertigen Video, der Bildschirm „Gesang stimmen“ mit Vorschau, Umschalter und Regler, „Übernehmen“ und „Zurück“. Der Test holt die Tonstücke der Vorschau und den Ton des fertigen Videos aus der Seite und misst sie selbst (`tools/smoke/gesang-mass.mjs`); die Regeln der Bedienung (E2, E3, E6) gelten auch hier (`tools/smoke/bedien-mass.mjs`). Seit dem 23. Dezember 2026 geht auch ein echtes gesungenes Video den Weg (eine Stimme aus `tools/quality/referenz/gesang`), und der Regler wird gezogen, ohne loszulassen. Werte in `tools/smoke/out/gesang-hoeren.json` (I19 bis I29, I36, I37) |
| Gesang, echte Stimmen | `node tools/smoke/gesang-echt.mjs`: ohne Browser, mit demselben Rechen-Arbeiter wie „Gesang stimmen“, an echten Aufnahmen statt am Messgesang: drei Stimmen aus der Sammlung vocadito (`tools/quality/referenz/gesang`, CC BY 4.0; zu einer gibt es die Noten, wie zwei Musiker sie gehört haben) und echte Sprache (`tools/quality/referenz/sprache-echt`, CC BY 4.0) neben den vier Vergleichsaufnahmen mit künstlicher Stimme. Gelesen werden sie mit ffmpeg. Varianten, wie ein Handy sie liefert (Rauschen, Telefonklang, Hall, langsamer), rechnet der Test selbst, mit festem Zufall. Werte in `tools/smoke/out/gesang-echt.json` (I30 bis I35) |
| Ungewöhnliche Videos | `node tools/smoke/eingaben.mjs`: die Seite der App in Chrome mit Handy-Maßen bekommt Videos, wie Handys und Messenger sie liefern (ffmpeg macht sie im Lauf): gedreht (Drehung nur im Kopf der Datei), quer, 60 Bilder/s, wechselnde Bildrate, Ton mono mit 44,1 kHz, Bildschirmaufnahme 1080 × 2400, 4K hochkant, 0,8 s kurz, ohne Ton, abgeschnitten (die ersten 60 KB), eine Tondatei mit der Endung .mp4, HEVC und Gesang. Jedes geht den einfachen Weg (Auswählen, Los geht’s, fertig); geprüft werden Größe, Drehung, Länge und Ton, das fertige Video, die Endkontrolle und die Meldungen. Werte in `tools/smoke/out/eingaben.json` (J1 bis J8) |
| Jetzt filmen | `tools/geraet/emulator.sh` und `node tools/geraet/filmen.mjs app.apk`: die App auf einem Android-Emulator (Android 15, 4 GB, Kameras mit Testbild), bedient mit echten Berührungen (`adb shell input tap`). Die Kamera-App des Geräts nimmt auf. Nachgesehen wird in der Web-Ansicht der App (nur die Debug-Fassung erlaubt das), in der Galerie (MediaStore) und in der Rechteliste des Systems. Für K3 beendet der Test den Prozess der App, während die Kamera offen ist. Auf GitHub: `.github/workflows/geraet.yml`, Ergebnis und Bildschirmfotos im Zweig `geraet` |
| Auf GitHub | Derselbe Messlauf in Chrome, das Mitschreiben aller drei Vergleichsaufnahmen und ihr Text eingefügt, danach dieselbe Auswertung samt Gegenprobe der Übergänge (`.github/workflows/android.yml`; wann er läuft: README, „Öffentliches oder privates Repo“). Die Messdateien des letzten Laufs liegen im Zweig `messdateien` |

`measure.py` nutzt nur ffprobe und ffmpeg (Lautheit über den Filter `ebur128`), nichts vom Schnittplatz. Gegenprobe des
Werkzeugs: Das Muster gegen sich selbst gemessen besteht alles (Versatz 0,1 ms, Farbe 1 von 255). Eine absichtlich
verdorbene Datei (Ton 50 ms verschoben, ein Bild entfernt, falsche Farbkennzeichnung) fällt in genau diesen drei Punkten durch.

`measure_transitions.py` liest die Zähler (welches Quellbild wo steht), die Farbe der Flächen (wie weit ein Übergang
ist), die Abweichung jedes Bilds von seinem Quellbild, die Leuchtdichte und den Rotanteil je Block von 40 × 40 Pixeln und
den Ton über 4 kHz. Was wo zu erwarten ist, rechnet `transitions.py` aus dem Plan und den Regeln oben (Fenster, Abstand
der Blitze, Griff), nichts davon kommt aus der App. Bezug für „sauber“ sind die ruhigen Bilder derselben Datei, so zählt
eine Farbabweichung des Geräts (B2) nicht doppelt. Gegenprobe (`tools/quality/gegenprobe_transitions.py`, bei jedem
Push): ein guter Messlauf, neu kodiert und auf je eine Weise verdorben (ein Bild doppelt, zwei Bilder im Überblenden
vertauscht, Blitz ein Bild zu spät, Rest nach der Schwarzblende, Lücke beim Schieben, vier weiße Bilder in einer
Sekunde, ein Knacken am Schnitt). Jede Fassung verfehlt genau das passende Kriterium, die unveränderte keins. Dazu zwei
Fassungen der App selbst: ohne den Abstand der Blitze verfehlt sie Ü6 (4 Blitze in einer Sekunde), ohne Griff nur Ü3.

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
| D9 | Ein Gerät, dessen H.264-Kodierer die Web-Ansicht nicht nutzen kann | die App nimmt das Video dann in Echtzeit auf: vom ersten Moment an ein Bild, nie Schwarz, Bild und Ton höchstens 120 ms auseinander, auch nach jedem Schnitt; lässt sich die Datei danach nicht öffnen, war in keinem Blick (ab zwei) oder in weniger als 80 % der Blicke (ab vier; gesehen wird zweimal je Sekunde des Clips, gezählt werden hier nur Blicke mit einem Vorschaubild in höchstens 0,7 s Abstand) ein Bild der Aufnahme zu sehen, oder ist die aufgenommene Datei an fast allen Stellen schwarz, an denen der Clip etwas Helles zeigt (hellster Punkt, nicht der mittlere), sagt die App das und bleibt in Schritt 2, statt einen leeren oder schwarzen Clip zu zeigen. Schwarz heißt: kein Punkt heller als 8 von 255, obwohl die Vorschaubilder desselben Videos kurz davor und danach hell sind (ohne Vorschaubilder: kein Punkt heller als 2); ein dunkles Video und eine dunkle Strecke darin zählen nicht; sind in allen Blicken (ab vier) auch die gelesenen Bilder schwarz, gilt der Clip als schwarz, selbst wenn die Vorschaubilder es sind. Ist die App dabei nicht vorn, hält die Aufnahme an und läuft danach weiter; Bildschirm und Benachrichtigung sagen das. Bricht die Aufnahme ab, kommt sofort eine eigene Meldung. „Regie: Video zwei einblenden“ zeigt auch hier das zweite Video | E |
| D10 | Die fertige Datei wird nachgesehen: Länge, Bilder und Ton. Fehlt davon etwas oder geht sie nicht auf, sagt es der Bildschirm | „Mit dieser Datei stimmt etwas nicht. Sieh sie dir ganz an oder rechne sie noch einmal.“ mit „Noch einmal rechnen“; der Clip bleibt da und lässt sich sichern. Kommt nur der Decoder beim Nachsehen nicht mit, ist das kein Mangel der Datei | E, gefunden beim Gegenlesen am 1. Januar 2027 |

### Ton

| Nr. | Kriterium | Grenze | Herkunft |
| --- | --- | --- | --- |
| T1 | Lautheit (gesamt, ITU-R BS.1770) | −14 LUFS ± 1 | N: üblicher Zielwert für Instagram und andere Plattformen |
| T2 | Spitze (True Peak) | höchstens −1 dBTP | N: üblicher Wert, damit nach dem Neukodieren nichts übersteuert |
| T4 | Ein Video ohne Sprecher (nur Umgebungsgeräusch) bleibt in der Mischung so laut, wie es aufgenommen wurde. Lauter wird es nur durch den letzten Schritt, der das ganze Video auf −14 LUFS hebt. Die Automatik entrauscht seinetwegen nicht alle Videos | Mischung gegen Aufnahme höchstens 0,5 dB; Abstand zur Stimme mindestens wie in den Aufnahmen (1 dB Spielraum); Ton höchstens 1 Abtastwert gegen das Bild verschoben; Entrauschen aus, wenn die Stimme es nicht braucht. Gegenprobe: ohne die Erkennung zeigt dieselbe Messung mindestens 10 dB zu viel | E: gefunden am 14. Dezember 2026 beim Nachmessen von Ibos Befund („extreme Störgeräusche im Hintergrund“). T3 heißt im Messprotokoll schon der Lautheitsumfang (nur zur Information) |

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
| W2 | Mitschrift ohne Lücke: Bleibt die Spracherkennung bei Wiederholungen in einer Schleife hängen („bla bla bla, bla bla bla“), nimmt sie die Schleife zurück und schreibt weiter. Aufnahme W (`tools/quality/referenz/sprache-w.mp4`, gewollte Wiederholungen, kein Versprecher) | jeder Satz der Aufnahme steht in der Mitschrift (mindestens 60 % seiner Wörter); Gegenprobe mit dem alten Abbruch: Sätze fehlen | E: Ibos Testvideo vom 14. Dezember 2026 (ein gekürztes „bla bla bla“). Vorher brach die Mitschrift an der Schleife ab, und die Automatik schnitt alles danach im selben Abschnitt als Geräusch heraus |
| W3 | Gewollte Wiederholungen bleiben: Nach der Automatik (wie im einfachen Weg, Stil Hollywood) ist jedes Wort der Aufnahme W noch ganz da | kein Wort unter 97 % im fertigen Video, die ersten 60 ms und die letzten 80 ms je mindestens 90 %; die Automatik hat Pausen geschnitten; Gegenprobe mit dem alten Abbruch: mindestens 5 Wörter fehlen | E |
| W4 | Versprecher-Suche am Text (`tools/smoke/versprecher-korpus.json`): gewollte Wiederholungen („komm, komm, komm“, „wirklich, wirklich“, „Hallo hallo“, „und so weiter, und so weiter“, „bla bla, bla bla“) bleiben; echte Versprecher (gestottert, neu angesetzt, abgebrochenes Wort, „äh“) fliegen raus, genau die gemeinten Wörter | Seit dem 1. Januar 2027 mit 329 Sätzen (mit „um“, „falsch“, „nochmal“, „Schnitt“, Gegenüberstellungen, zweiter Aufnahme, Nachlauf): alle. Davor: 58 von 58 Sätzen ohne Schnitt; 12 von 12 Versprechern genau geschnitten | E: Ibos Klage vom 15. Dezember 2026 („Schnitt mitten im Satz“) |
| W5 | Leise gesprochen: Aufnahme C mit Satzenden 20 und 26 dB leiser und mit Satzanfängen 20 dB leiser, dazu gleichmäßiges Raumrauschen (−62 dBFS). Pausen beginnen erst nach dem gehörten Ende eines Worts (Vosk) und enden vor seinem gehörten Beginn | wie W3: jedes Wort ganz da; Gegenprobe ohne gehörte Grenzen: mindestens ein leises Ende angeschnitten | E: Ibos Klage vom 15. Dezember 2026 („Satzenden fehlen“) |

### Übergänge

Gemessen am Übergangsmuster (siehe „So wird gemessen“). Jede Art hat ein Fenster um den Schnitt; so verspricht es die
Auswahl unter „Bild → Übergänge“:

| Art | vor dem Schnitt | ab dem Schnitt |
| --- | --- | --- |
| Überblenden, Zoom, Schieben, Wisch, Blitz | – | 0,3 s |
| Schwarzblende | 0,16 s | 0,16 s |
| Lichtleck | 0,24 s | 0,42 s |
| Harter Schnitt | – | – |

Ein Fenster endet früher, wenn vorher der nächste Schnitt kommt.

| Nr. | Kriterium | Grenze | Herkunft |
| --- | --- | --- | --- |
| Ü1 | Am Schnitt: Schon das erste Bild nach dem Schnitt gehört zum Übergang, bei Schwarzblende und Lichtleck auch das letzte davor. Ist das neue Bild einmal fertig, bleibt es fertig (kein Aufblitzen des Ziels), und fertig ist es spätestens am Ende des Fensters | auf 1 Bild genau | E: Ein Bild zu früh oder zu spät sieht man als Zucken am Schnitt |
| Ü2 | Gleichmäßiger Verlauf: Überblenden, Schieben und Wisch laufen nur vorwärts, Zoom nur auf 100 % zu. Schwarzblende und Lichtleck schwellen einmal an und einmal ab, der Blitz springt am Schnitt an und klingt einmal ab | nie mehr als 2 % des Wegs zurück, kein Schritt über die Hälfte des Wegs in einem Bild (außer dem Anspringen des Blitzes) | E: Ein Rückschritt flackert, die Hälfte des Wegs in einem Bild wirkt wie ein harter Schnitt |
| Ü3 | Keine Standbilder: Jedes Bild zeigt das richtige Quellbild. Das neue läuft vom ersten Bild des Übergangs an, das alte läuft im Übergang weiter, solange die Quelle dahinter Material hat. Außerhalb der Übergänge ist keins doppelt, keins fehlt | jedes lesbare Bild genau | N: Premiere baut Übergänge aus dem Material hinter dem Schnitt und warnt, wenn es fehlt, dass der Übergang wiederholte Bilder enthält; Netflix zählt doppelte und fehlende Bilder als Fehler. Wie dort steht das alte Bild nur, wenn kein Material da ist oder sein eigener Übergang noch läuft |
| Ü4 | Saubere Ränder: Außerhalb der Fenster (mit dem Spielraum von 1 Bild aus Ü1) gleicht jedes Bild seinem Quellbild, ohne Rest des Effekts, ohne Versatz, ohne Zoom | höchstens 2 von 255 mehr Abweichung (Mittel über Rot, Grün, Blau) als die ruhigen Bilder derselben Datei, bei 99 % der Bildpunkte höchstens 12 mehr | E. Bezug auf die eigene Datei, damit eine Farbabweichung des Geräts (B2) nicht doppelt zählt |
| Ü5 | Keine Lücken: Während Überblenden, Schieben, Wisch und Zoom zeigt kein Bildteil etwas anderes als das alte Bild, das neue oder eine Mischung der beiden, etwa den dunklen Hintergrund. Gemessen in den Farbflächen, ohne die Zähler | höchstens 0,5 % der Fläche je Bild | E |
| Ü6 | Lichtempfindlichkeit: Blitze sind Paare gegenläufiger Änderungen der Leuchtdichte um mindestens 20 cd/m², das dunklere Bild unter 160 cd/m² (Spitzenweiß 200 cd/m²), dazu Wechsel zu und von gesättigtem Rot. Es zählt, was auf mindestens 25 % der Fläche gleichzeitig blitzt | höchstens 3 Blitze in jeder Sekunde, allgemein und rot | N: ITU-R BT.1702-3 (2023) und WCAG 2.3.1. Die App selbst lässt blitzende Übergänge (Blitz, Schwarzblende, Lichtleck) höchstens einmal je Sekunde zu und schneidet dazwischen hart (E) |
| Ü7 | Ton am Schnitt: kein Knacken | Anteil über 4 kHz in jedem 5-ms-Fenster bis 15 ms um den Schnitt höchstens −70 dBFS | N: Netflix zählt Knacken (Audio Artifacts) als Fehler. Grenze E: Ein harter Schnitt im Dauerton liegt bei rund −32 dBFS, eine Blende von 6 ms bei −80 dBFS; −70 dBFS sind 56 dB unter der Lautheit des Programms (T1) |

### Bedienung: einfach zuerst

Für Leute, die noch nie geschnitten haben. Die App startet im einfachen Modus: Video wählen, Stil antippen, Video
sichern. Darunter rechnet die vorhandene Automatik. Die Profi-Werkzeuge liegen hinter „Alle Werkzeuge für Profis“, in
sechs Gruppen statt 14 Reitern, jeder Bereich mit einem „?“.

| Nr. | Kriterium | Grenze | Herkunft |
| --- | --- | --- | --- |
| E1 | Schnellster Weg: vom ersten Öffnen bis zum gesicherten Video, die Auswahl im Dateidialog des Systems mitgezählt | höchstens 4 Taps | E |
| E2 | Übersicht im einfachen Modus: gelbe Hauptknöpfe und Bedienelemente je Bildschirm. Eine Auswahlreihe zählt als eins, eine Liste auch | höchstens 1 gelber Knopf und höchstens 8 Bedienelemente. Vorher: Automatik 28, Text 63 | E, nach ISO 9241-110 (Aufgabenangemessenheit) |
| E3 | Klartext im einfachen Modus | kein Wort aus der Liste: LUFS, LKFS, dB, dBFS, dBTP, Codec, H.264, H.265, HEVC, AAC, Opus, Bitrate, kbit, Mbit, fps, B/s, Bildrate, LUT, Keyframe, Export, exportieren, rendern, Timeline, Zeitleiste, Spur, Ducking, Gain, Pegel, Sättigung, Gamma, Transkript, Sendelautheit, Encoder, Overlay, Take, Marker, Inspektor | E |
| E4 | Erklärt: Jede Werkzeug-Seite und jeder benannte Bereich der Profi-Werkzeuge hat ein „?“ mit Erklärung. Steht ein Wort aus der Liste von E3 in einem Bereich, erklärt dessen „?“ (oder das der Seite) dieses Wort | 0 fehlen | E, nach ISO 9241-110 (Selbstbeschreibungsfähigkeit) |
| E5 | Verständlich: jede Erklärung | höchstens 2 Sätze, Wiener Sachtextformel (1. WSTF) höchstens 7 | N: Bamberger und Vanecek, Lesbarkeit deutscher Sachtexte (Skala 4 bis 15, etwa Schulstufen). Grenze E |
| E6 | Daumengerecht: jede Tippfläche | im einfachen Modus mindestens 48 × 48 px, sonst mindestens 44 × 44 px. Ausgenommen: Vorschau und Zeitleiste (Zeichenflächen), Wörter und Pausen im Fließtext des Transkripts | N: Material Design (48 dp), WCAG 2.2 Kriterium 2.5.5 (44 × 44 CSS-Pixel; Ziele in einem Satz sind dort ausgenommen) |
| E7 | Nichts ist endgültig: Zurück verwirft die Änderungen, jede herausgeschnittene Stelle lässt sich einzeln zurückholen, das Original bleibt unberührt, aus den Profi-Werkzeugen führt ein Tipp zurück, und die Zurück-Taste des Handys geht einen Bildschirm zurück. Ein fertiger Clip, der noch nicht gesichert ist, geht nicht ohne Rückfrage verloren: Zurück-Taste und „Neues Video“ fragen erst („Noch nicht gesichert“) | alle sechs geprüft | N: ISO 9241-110 (Steuerbarkeit, Robustheit gegen Benutzungsfehler) |
| E8 | Gleiche Qualität: Der einfache Modus rechnet mit derselben Automatik | alle bisherigen Kriterien (D, T, S, B, U, W, Ü) wie vorher bestanden | E |

### Regie per Ansage

Beim Filmen sagst du „Regie: …“ (oder „Jetzt für die Kamera: …“, „Jetzt für den Schnitt: …“). Die Automatik findet die
Ansage in der Mitschrift, schneidet sie aus Bild, Ton und Untertiteln und setzt sie an genau der Stelle um. Dort ist
ohnehin ein Schnitt, also wirkt ein Zoom oder ein Look-Wechsel wie ein gewollter Kamerawechsel.

Was als Ansage gilt: „Regie“ mit einer verstandenen Anweisung, oder mit Absetzen (Doppelpunkt, Punkt oder Pause danach)
und einem Befehlswort („mach“, „bitte“, „mehr“ …). Ein oder zwei kleine Wörter davor gehören dazu („Und Regie: …“,
„Okay, Regie: …“, „Kurze Regieanweisung: …“). „Jetzt für die Kamera“ und „Jetzt für den Schnitt“ nur mit verstandener
Anweisung. „Kamera:“ oder „Schnitt:“ allein nur ganz sicher; „Schnitt. Nochmal …“ bleibt die Marke für einen Neuanfang
wie bisher. Was dazwischen liegt, bleibt im Video und steht als „Vielleicht?“ in der Liste. Nie geschnitten wird, was
nicht verstanden ist und wie eine Erzählung klingt („ich“, „wir“, „ist“, „war“ …); ein Fragezeichen nach „Regie“ setzt
nicht ab. Verneintes („nicht näher“, „kein TikTok-Stil“) setzt die App nur um, wenn sie die Verneinung selbst versteht
(„kein Schwarzweiß“ → wieder Farbe, „keine Blende“ → harter Schnitt, „zu warm“ → kälter); sonst steht es in der Liste. Was die App versteht, steht auf der Regie-Karte
(`web/app/regie.js`, `KARTE`): Kamera (näher ran, ganz nah, weiter weg, Zoom hier), Farbe (Kontrast, heller, wärmer,
kräftiger, Schwarzweiß, Looks), Schnitt (das eben raus, das bleibt drin, Übergang hier, als Einstieg), Text (Text,
Titel, Schlusstext, Untertitel), Ton und Stil (Musik, Stil, knapper oder lockerer schneiden). Stärke: „etwas“, ohne
Angabe, „viel“. Umfang: „ab hier“ (ohne Angabe), „überall“, „nur kurz“ (der nächste Satz); ganz am Anfang gesagt gilt fürs
ganze Video. Zeitlupe, Zeitraffer, Kapitel und „Musik ab hier“ kann die App noch nicht und sagt das.
Seit dem 13. Dezember 2026 zeigt die Karte nur noch den Kern (Schneiden; Videos und Bilder); alles hier Genannte gilt
weiter (siehe „Regie: der Kern“).

Seit der Review-Runde gilt außerdem: Redest du nach der Ansage ohne Pause weiter („Regie näher ran und dann zeige ich
euch den nächsten Schritt“), endet die Ansage nach dem letzten verstandenen Teil; der Rest bleibt im Video. Geschnitten
(„das eben raus“) wird nur, wenn sonst nichts im Teil steht: „Brille weg“, „nochmal näher ran“ oder „Anfang raus“
schneiden keinen Satz weg. Alltagswörter wie „Kino“, „Film“, „Nacht“ sind nur allein oder mit „Look“ ein Look, „klar“
und „frisch“ nur mit „Look“ („alles klar“ ist keiner). „Kamera“ und „Schnitt“ als Ziel gelten nur genau so geschrieben
(„Schritt“ ist nicht „Schnitt“). Steht die Ansage als Letztes in einer Aufnahme, wirkt sie ab der nächsten.

Woher die Regeln kommen: Apps wie Snap Commands und CutWord hören beim Filmen auf Sprachbefehle, aber nur für Takes.
Der Rat aus der Praxis (Vizard): ein Codewort, das man sonst nie sagt, und lieber eine Liste als raten, denn das
Codewort im deutschen Transkript war dort unzuverlässig. PixelTone (Adobe, CHI 2013) setzt Adverbien als Stärke um und
sucht bei unbekannten Sätzen nach Stichwörtern; dort lag die Erkennung bei Nicht-Muttersprachlern bei 70 % statt 90 %.
Einen Prompt mit Wortlisten verträgt Whisper schlecht (er erwartet den Text davor), darum hier keiner. Von Claude kommt nur
JSON nach festem Schema, und die App prüft jede Aktion selbst: Ein Schema erzwingt die Form, nicht die Richtigkeit.
Farbe per Sprache wie MonetGPT und JarvisArt: Sprache wird zu den vorhandenen Reglern, kein neu erzeugtes Bild.
Ein Patent von Lemon Inc. (US 12,243,563 B2) beschreibt Sprachbefehle, die in einer Kamera-App die Aufnahme starten und
stoppen. Die App wertet erst danach aus und steuert keine Aufnahme.

| Nr. | Kriterium | Grenze | Herkunft |
| --- | --- | --- | --- |
| R1 | Erkennung: Ansagen im Korpus, jede mit zwei Auslösern, erkannt, richtig verstanden und genau ausgeschnitten (vom Auslöser bis zum Ende der Anweisung, nichts davor oder danach) | mindestens 95 % | E |
| R2 | Fehlalarm: Fallen-Sätze mit einem Auslöserwort | 0 geschnitten oder umgesetzt. „Vielleicht?“ (bleibt im Video, steht nur in der Liste) höchstens 10 % | E, nach dem Rat aus der Praxis (oben) |
| R3 | Spurlos: kein Wort einer umgesetzten oder unverstandenen Ansage im Video und in den Untertiteln; ein normaler Satz mit „Schnitt“ bleibt | 0 Wörter | E |
| R4 | Wirkung am Bild an der richtigen Stelle: je Ansage mit und ohne ihre Wirkung gezeichnet, 0,2 s vor der Stelle gleich, 0,2 s danach anders | Kontrast „etwas“ mindestens +3,5 % (Streuung der Helligkeit), dabei höchstens 1 Prozentpunkt mehr ganz helle oder ganz dunkle Stellen; Wärme „etwas“ mindestens +3 von 255 (Rot minus Blau); Zoom 1,3 ± 0,06; Schwarzweiß höchstens 3 von 255 Farbe, auch im fertigen Video; Text sichtbar; Übergang an genau diesem Schnitt | E. Stufen an der Farbe der App eingemessen: Kontrast +5, +10, +18 %, Helligkeit +5, +10, +16 von 255, Wärme auf Grau +5, +11, +16, Farbe +10, +20, +33 % |
| R5 | Ehrlich: jede gefundene Ansage in „Deine Ansagen“, mit Status (umgesetzt, teilweise, nicht verstanden, vielleicht, kann ich noch nicht); Umgesetztes beschrieben, Unverstandenes wörtlich | 100 % | E |
| R6 | Einzeln abschaltbar: „Ausschalten“ nimmt nur die Wirkung dieser Ansage, sie bleibt geschnitten; „War keine Ansage“ holt die Wörter zurück; wieder an ergibt denselben Stand | alle drei, sonst kein Wort anders geschnitten | N: ISO 9241-110 (Steuerbarkeit) |
| R7 | Ohne Internet: Anteil der Ansagen, die die App selbst versteht (Claude nur mit eigenem Schlüssel und „Claude führt Regie“) | mindestens 90 % | E |
| R8 | Tempo: Finden und Verstehen in einer Mitschrift von 10 Minuten | höchstens 200 ms in Chrome (am Handy etwa fünfmal langsamer: unter 1 s) | E |
| R9 | Keine Rückschritte | alle bisherigen Kriterien wie vorher bestanden | E |
| R10 | Lernbar: Regie-Karte einen Tipp vom Start; neue Bildschirme nach E2, E3, E5, E6; Abschnitt in den Profi-Werkzeugen mit „?“ (E4) | alle bestanden | E |

### Im Hintergrund arbeiten, Laden, Platz

Die App soll weiterrechnen, wenn sie nicht vorn ist oder das Handy gesperrt wird. Ein Video soll schnell geladen sein.
Und der Speicher des Handys soll sich nicht unbemerkt füllen.

Android hält eine App im Hintergrund an oder räumt sie ab, wenn sie nichts dagegen tut. Die App tut dreierlei
(`WorkService`, `MainActivity.work`): ein Dienst im Vordergrund mit Benachrichtigung („Schnittplatz arbeitet … 42 %“),
eine Sperre, die den Prozessor bei dunklem Bildschirm wach hält, und die Ansicht bleibt für die Seite sichtbar. Das
lässt sich nur am Handy prüfen (H8). Für die Seite wird hier der schlechteste Fall gemessen, als hielte die App die
Ansicht nicht sichtbar: verdeckt, ohne Bildtakt, Zeitgeber frühestens zur nächsten vollen Sekunde. So behandelt Chrome
verdeckte Seiten (`tools/smoke/hintergrund.mjs`).

| Nr. | Kriterium | Grenze | Herkunft |
| --- | --- | --- | --- |
| G1 | App-Teil: Solange die Seite arbeitet, laufen Dienst und Benachrichtigung, der Prozessor bleibt wach, die Ansicht bleibt für die Seite sichtbar. Danach endet alles | im Bau: App übersetzt, Dienst und Rechte stehen in der Paketbeschreibung. Wirkung: H8 | N: Android, Dienste im Vordergrund (Art „mediaProcessing“ ab Android 15, davor „dataSync“; ab Android 15 höchstens 6 Stunden am Tag) |
| G2 | Seite verdeckt nach „Los geht’s“: Der einfache Weg läuft bis zum fertigen Video. Gleiche Schnitte, Wörter, Untertitel, Zahl der Bilder und Länge wie sichtbar; das Video besteht die Prüfung der Seite | höchstens 25 % langsamer als sichtbar (oder 20 s) | E |
| G3 | Die App erfährt Beginn, Fortschritt und Ende: eine Meldung „arbeitet“ zu Beginn, der Fortschritt läuft nie zurück und erreicht mindestens 90 %, genau ein Ende; nach einem fertigen Video heißt der Hinweis „Dein Clip ist fertig“ | alle geprüft, sichtbar und verdeckt | E |
| G4 | Zurück im Vordergrund: Bildschirm „Fertig“, das Video lässt sich abspielen, nichts wird neu geladen | bestanden | E |
| G5 | Abbrechen beendet die Meldung an die App, ohne „fertig“ zu behaupten | bestanden | E |
| G6 | Der Videoschreiber des Handys bleibt stehen (20 s ohne ein Lebenszeichen) | die App fängt einmal von selbst neu an; hilft das nicht, sagt sie es auf Deutsch, statt für immer bei derselben Prozentzahl zu stehen. War nur die ganze App eingefroren, zählt die Lücke nicht | E, gefunden beim Gegenlesen am 1. Januar 2027; am Rechner mit Attrappen geprüft |
| G7 | Fertig geworden, während die App nicht vorn ist (auch bei gesperrtem Handy, wo die Seite sich für sichtbar hält) | der Clip liegt genau einmal in der Galerie, die Benachrichtigung sagt es nur, wenn es stimmt; er läuft erst los, wenn die App wieder vorn ist. Im Vordergrund fertig geworden: Gesichert wird erst mit „Clip sichern“, und zwei schnelle Tipps legen ihn einmal ab. Abgebrochen: nichts wird gesichert | E |
| L1 | Laden liest nur den Ton: gelesene Menge im Verhältnis zum Ton der Datei (zwei Minuten, Bild und Ton im Sekundentakt abwechselnd wie in einer Handy-Aufnahme) | höchstens das Doppelte | E |
| L2 | Laden bei verdeckter Seite | höchstens 50 % länger als sichtbar (oder 2 s) | E |
| L3 | „Los geht’s“ ist tippbar, während das Video noch gelesen wird; das Lesen läuft hinter dem Fortschritt zu Ende, dann beginnt die Automatik von selbst. Zwischen Auswahl und Lesen steht nie „ließ sich nicht öffnen“ | bestanden | E |
| L4 | Schneller lesen: Der Ton wird von mehreren Decodern nebeneinander gelesen (zwei bis vier Abschnitte). Das Ergebnis ist derselbe Ton wie mit einem Decoder | kein Loch, Abstand der Abweichung zum Ton mindestens 60 dB (gemessen: Probe für Probe gleich). Nur bei Tonstücken im festen Abstand; sonst liest ein Decoder allein, wie bisher | E |
| L5 | Wechsel in die Profi-Werkzeuge und zurück, während das Video gelesen wird | das Lesen läuft weiter; der einfache Modus zeigt wieder „Stil“ mit dem Ladefortschritt (vorher: Startbildschirm ohne Hinweis, es sah aus, als hätte das Laden aufgehört) | E |
| L6 | Am Startbildschirm steht das ladende Video („Weiter mit deinem Video (wird geladen, 42 %)“) und führt zurück zum Stil | der Anteil läuft mit, höchstens alle 120 ms; ein Tippen geht dabei nie verloren | E |
| L7 | Ein weiteres Video während des Ladens ist ein neues Projekt | am Ende ein Video im Projekt (vorher: zwei Videos hintereinander in einem Clip) | E |
| L8 | Wer nur auswählt und die App verlässt: Die Benachrichtigung zeigt „Video wird gelesen · 42 %“ und meldet am Ende „Dein Video ist geladen“ | der Balken der Benachrichtigung bleibt dem Vorgang danach vorbehalten (G3: er läuft nie zurück) | E |
| L9 | Die Auswahl öffnet sich sofort, auch wenn die App beim Start noch ihr letztes Projekt liest | die gewählten Videos landen im neuen Projekt; zweimal gewählt: nur das zuletzt Gewählte; „Weitermachen“ und gleich etwas Neues gewählt: das Neue bleibt | E, gefunden beim Gegenlesen am 1. Januar 2027 |
| P1 | Platz: Die App behält die Kopie des Videos nur für die drei zuletzt bearbeiteten Projekte (und das offene). Ältere Projekte bleiben in der Liste; ihr Video wählt man beim Öffnen noch einmal aus | nach fünf Videos höchstens 3 Kopien, 5 Projekte | E |

### Korrekturen nach dem ersten Testclip vom Handy

Der erste Clip aus der App (30 Sekunden Selfie bei wenig Licht, 11. Dezember 2026) zeigte: Ton und Schnitt sitzen
(−14,1 LUFS, Spitze −1,1 dB, keine Pause über 0,45 s). Sechs Dinge nicht. Daraus sind diese Kriterien.

| Nr. | Kriterium | Grenze | Herkunft |
| --- | --- | --- | --- |
| K1 | Untertitel stehen unter dem Gesicht, nicht darauf: Im Hochformat liegt die Unterkante der Karten bei 78 % der Höhe | alle Karten zwischen 60 % und 79 % | E. Vorher endeten sie bei 65 % (Vorgabe von Instagram für den unteren Rand) und lagen bei einer nahen Aufnahme auf Mund und Kinn. Ab etwa 80 % liegt die Bedienung der Plattformen |
| K2 | Dateigröße: Der Kodierer bekommt eine feste Datenrate statt eines Richtwerts | am Handy: höchstens 15 % über der Vorgabe (14 Mbit/s, also rund 55 MB für 30 s). Im Clip waren es 22,8 Mbit/s, 85 MB | E. Nur am Gerät messbar |
| K3 | Motiv im Schatten vor hellem Hintergrund wird aufgehellt: so viel heller, wie die Lichter Luft haben (höchstens 18 %), Tiefen angehoben, Lichter gehalten. Ein helles Motiv bleibt unverändert | Messbilder: Motiv dunkel → Tiefen mindestens 0,2 und Belichtung über 0; Motiv hell → Tiefen 0 | E. Seit 18. Dezember 2026 mit den Mitten statt mit Belichtung und Tiefen (B4 bis B16); die Prüfung in `tools/smoke/hintergrund.mjs` misst seither: Mitten angehoben, ein Motiv im Zielbereich bleibt |
| K4 | Weißabgleich: Haut zählt nur im Hauptmotiv. Wie weit ein Farbstich herausgenommen wird, entscheidet, womit die Haut dort der Hauttonlinie am nächsten kommt | am Clip: Wand von Rot zu Blau 1,36 auf rund 1,2 | E. Vorher galt auch eine cremefarbene Wand als Haut (58 % des Bildes) und bremste den Abgleich |
| K5 | Eindeutige Erkennungsfehler, die als Schimpfwort im Untertitel stünden, werden berichtigt („negerianischen“ → „nigerianischen“). Was jemand wirklich sagt, bleibt stehen | Liste der Fälle bestanden | E |
| K6 | Kein Titel, wenn er nur den ersten Satz wiederholt (mehr als fünf Wörter, nichts gekürzt). Eine Begrüßung ist kein Titel („Und herzlich willkommen zurück“ stand so über der Vergleichsaufnahme); dann zählt der Satz danach. Ein gekürzter oder kurzer Titel bleibt | fünf Beispiele bestanden | E |

Offen bleibt: K3 und K4 sind am fertigen Clip nachgestellt (Gesicht von 76 auf rund 100 von 255 bei Sekunde 5, von
113 auf rund 140 bei Sekunde 14), nicht an der Aufnahme davor und nicht an anderem Material. Die Messung gilt weiter für
das ganze Video, nicht Szene für Szene; das gehört zum Studio-Look. Und andere Erkennungsfehler als die in K5 fängt
nichts ab: Im einfachen Modus fehlt ein Schritt „Wörter prüfen“.

### Glanz: Bewegung und Tastimpuls

Nach dem ersten gelungenen Durchlauf am Handy. Hier geht es um das Gefühl, nicht um eine Funktion. Wer am Handy „Animationen entfernen“ eingestellt hat, bekommt keine Bewegung; der Tastimpuls folgt der Einstellung „Berührungsfeedback“.

| Nr. | Kriterium | Grenze | Herkunft |
| --- | --- | --- | --- |
| F1 | Ein neuer Bildschirm blendet weich ein (vorwärts von unten, zurück von oben); ein Auffrischen an Ort und Stelle nicht. Seit dem 24. Dezember 2026 blendet nur der Inhalt ein, Bild und Glas bleiben stehen (Z1) | höchstens 200 ms; bei „Bewegung reduzieren“ keine Animation | E |
| F2 | Knöpfe geben beim Drücken nach | Verkleinerung höchstens 6 %; in Ruhe bleibt jede Tippfläche wie gemessen (E6) | E |
| F3 | Tastimpuls zu einer Auswahl (Stil, Schalter), zum Hauptknopf, zu „fertig“, „gesichert“ und zu einem Fehler; im Browser ohne App passiert nichts | Auswahl und Hauptknopf: ein Impuls; andere Knöpfe: keiner | E |
| F4 | Der Moment „Dein Clip ist fertig“: Die Vorschau geht auf, die Länge zählt einmal von vorher auf nachher (der Glanz über „Video sichern“ ist seit dem 24. Dezember 2026 weg: keine Verläufe, Z6) | nur beim ersten Erscheinen nach dem Rechnen, nicht nach „Sichern“ oder „Zurück“; bei verdeckter Seite steht der Endwert sofort | E |
| F5 | Beim Rechnen pulsiert der Punkt des laufenden Schritts; ein erledigter bleibt weiß stehen | nur Deckkraft und Größe (kein Neuzeichnen, das dem Rechnen Zeit nähme) | E |

### Untertitel prüfen (2.0, erste Runde)

Der sichtbarste Fehler, der noch durchrutschte: ein falsch erkanntes Wort im Untertitel (erster Testclip: ein Name). Im einfachen Modus unter „Etwas ändern“.

| Nr. | Kriterium | Grenze | Herkunft |
|---|---|---|---|
| N1 | „Etwas ändern“ führt zu „Untertitel prüfen“, wenn Untertitel an sind und das Video Wörter hat | „Etwas ändern“ bleibt bei höchstens 8 Bedienelementen (E2) | E |
| N2 | Der Bildschirm zeigt die Zeilen, wie sie im Video stehen: nur was nach dem Schneiden zu hören ist, in der Reihenfolge des Videos, mit Zeit | Zeile für Zeile gleich den Karten des Videos; ab 200 Zeilen „Weitere Zeilen zeigen“ | E |
| N3 | Zeile antippen, Text berichtigen, bestätigen (Haken oder „Fertig“ der Tastatur). Getipptes gilt auch ohne den Haken, wenn man „Fertig“, den Pfeil oder die nächste Zeile antippt; ein leeres Feld nur mit dem Haken. Gleich viele Wörter behalten ihre Zeiten; bei mehr oder weniger Wörtern wird nur in dieser Zeile neu verteilt: Was vorn und hinten gleich ist, behält seine Zeit, und herausgeschnittene Wörter dazwischen bleiben unangetastet; „Abbrechen“ lässt die Zeile; ein leeres Feld nimmt sie heraus | Textfeld mindestens 16 px Schrift und 48 px hoch (kein Zoomen, treffbar); außerhalb der Zeile ändert sich kein Wort und keine Zeit | E |
| N4 | „Übernehmen“ rechnet das Video neu, ohne neu zu schneiden; die Berichtigung steht im fertigen Video und im Titel, wenn er dasselbe Wort enthält. „Zurück, nichts ändern“ verwirft alles | das Video ist danach auf dem Stand des Projekts | E |
| N5 | Wurde genau ein Wort anders geschrieben (nicht nur groß oder klein): Angebot „immer so schreiben“. Gemerkt gilt für die übrigen Stellen dieses Videos und für jedes künftige Video; „nicht mehr merken“ nimmt es zurück | verglichen wird das ganze Wort ohne Satzzeichen; die Liste liegt nur auf diesem Handy, höchstens 300 Einträge | E |
| N6 | Eine Berichtigung übersteht den Stilwechsel | die Automatik schneidet neu, schreibt aber nur mit, wo noch keine Wörter sind | E |
| N7 | Bedienung wie überall im einfachen Modus (E2 bis E6): Tippflächen, Wörter, ein gelber Knopf | wie E2 bis E6 | E |

### Studio-Look: jede Szene für sich gemessen (2.0, zweite Runde)

Bisher wurde ein Video einmal gemessen: eine Belichtung, ein Weißabgleich für alles. Stecken mehrere Szenen mit verschiedenem Licht darin, saß der Look auf jeder anders. Jetzt wird an harten Schnitten mit anderem Licht geteilt und jede Szene einzeln gemessen (`web/app/studio.js`).

| Nr. | Kriterium | Grenze | Herkunft |
|---|---|---|---|
| A1 | Harte Schnitte mit anderem Licht werden gefunden | auf ein Bild genau (1/30 s); höchstens 12 Szenen je Video, keine unter 1,5 s | E. Die dritte Szene des Testvideos ist seit 18. Dezember 2026 auch dunkler: Nur blaustichig brauchte sie mit der neuen Belichtung dieselbe Korrektur wie die helle und galt nach A2 mit ihr als eine Szene |
| A2 | Jede Szene bekommt ihre eigene Korrektur (Belichtung, Weißabgleich, Kontrast), gemessen an ihren eigenen Bildern | Szenen mit fast gleicher Korrektur (Unterschied unter 0,1) gelten als eine und werden gemeinsam gemessen | E |
| A3 | Beim Zeichnen gilt für jedes Bild die Korrektur seiner Szene, in Vorschau und fertigem Video. Nah am Schnitt (0,25 s) entscheidet das Bild selbst, zu welcher Szene es gehört | kein Bild mit der Korrektur der Nachbarszene: gezeichnet höchstens 1 von 255 Unterschied zu einem Bild mitten in der Szene; im fertigen Video höchstens 2 von 255 zu den Bildern vier Bilder weiter | E |
| A4 | Kein Schnitt, wo keiner ist: langsamer Wechsel (Schwenk, Wolke), Sprung im selben Licht, Blitz | jeweils eine Szene | E |
| A5 | Lässt sich kein Bild holen oder dauert es zu lange, bleibt es bei der einen Messung wie bisher | höchstens 110 Bilder und 25 s je Video; kein Fehler, kein Abbruch der Automatik | E |
| A6 | Die Automatik misst die Szenen vor dem Schneiden und legt sie zur Korrektur des Videos; „Dein Clip ist fertig“ nennt ihre Zahl („Drei Szenen einzeln abgestimmt“). Ein wieder geöffnetes Projekt behält seine Szenen | nur bei gesprochenen Videos; Musikvideos mit mehreren Spuren werden als Ganzes gemessen; alle Videos eines Projekts zusammen höchstens 40 s | E |
| A7 | Am ersten Testclip nachgerechnet (fertiges Video vom Handy, 887 Bilder, Untertitel im Bild): Die beiden Schnitte mit anderem Licht werden auf das Bild genau gefunden (17,767 und 27,584 s; Abstand 0,49 und 0,30). Innerhalb einer Szene ist der Abstand höchstens 0,18. Die drei Szenen liegen im selben Raum, ihre Korrekturen unterscheiden sich um höchstens 0,07: Sie gelten als eine, der Clip wird gemessen wie bisher | Schwelle für einen Schnitt 0,23; 51 Bilder geholt, 13 s am Rechner ohne Grafikkarte; am Handy nicht gemessen (H14) | M |
| A8 | Gegenprobe: Ein Schnitt zählt nur, wenn dieselben zwei Bilder, noch einmal frisch geholt, denselben Sprung zeigen. Unter Last zeigt ein Videoelement nach dem Springen manchmal noch das alte Bild; daraus darf kein Schnitt werden | bleibt jeder vierte Sprung aus: kein Schnitt, wo keiner ist, und keiner an falscher Stelle. Lieber ein Schnitt zu wenig als ein Farbsprung mitten in einer Szene | Lauf 57 |

### Regie: schneiden und Videos per Ansage (2.0, dritte Runde)

Bisher nahm „Regie: das eben raus“ genau den Satz davor heraus. Was fehlte: ein längeres Stück herausnehmen, ohne die Sätze zu zählen, ganz normale Sätze wie „Jetzt wird mein Kater eingeblendet.“ verstehen, und sagen, welches weitere Video wann kommt (`web/app/regie.js`).

| Nr. | Kriterium | Grenze | Herkunft |
|---|---|---|---|
| V1 | Schneiden nach der Uhr und in Bereichen: „Regie: die letzten 20 Sekunden raus“ nimmt alles heraus, was in dieser Zeit vor der Ansage liegt. „Regie: ab hier raus“ (auch „ab hier kürzen“) nimmt alles bis „Regie: ab hier wieder“ heraus, ohne „wieder“ bis zum Ende dieser Aufnahme. „Regie: alles bis hier raus“ nimmt alles vom Anfang der Aufnahme | nie über eine Aufnahme hinaus; ein Wort zählt mit seiner Mitte; „das eben raus“ und „ab hier mehr Kontrast“ bedeuten dasselbe wie vorher | E |
| V2 | Sätze ohne „Regie“ (seit V13 nur in einem Video mit mindestens einer Ansage mit „Regie“): Ein ganzer Satz, der eindeutig vom Schneiden dieses Videos handelt („Jetzt wird mein Kater eingeblendet.“, „Das schneiden wir später raus.“), wird umgesetzt und herausgeschnitten. Unklare („Das kommt raus.“) stehen nur als Vorschlag in „Deine Ansagen“; ein Tipp setzt sie um | 0 von 26 normalen Sätzen geschnitten, höchstens 2 als Vorschlag; mitten im Reden (kein Satzende) nie | E, deine Antwort „nur eindeutige“ |
| V3 | Videos und Fotos per Ansage verstehen: „einblenden“ (das Bild wechselt, deine Stimme läuft weiter) und „reinschneiden“ (das Video kommt mit eigenem Ton dazwischen); mit Nummer („Video zwei“) oder ohne (das Nächste, das noch nicht dran war); mit Dauer („zehn Sekunden“) oder ohne (etwa 4 Sekunden); „Regie: zurück“ beendet die Einblendung | jede Form in der Liste der Prüfung verstanden; „Bild heller“ bleibt eine Ansage über die Farbe | E, deine Antworten |
| V4 | Zahlen als Ziffern und als Wörter | 1 bis 599 | E |
| V5 | Einblenden auf der Seite: Für die Dauer der Einblendung kommt das Bild aus dem Zusatzvideo, Ton, Untertitel und Länge bleiben. Reinschneiden: Die Aufnahme wird an der Stelle geteilt, das Zusatzvideo steht dazwischen. Zusatzvideos sind die Videos, in denen (fast) nicht gesprochen wird; sie zählen in der Reihenfolge der Aufnahme | ein angesagtes Video steht nicht zusätzlich in der Reihe; eine Einblendung endet spätestens mit ihrem Video, mit der Aufnahme oder an der nächsten Einblendung; in der Liste steht, wie lange sie wirklich zu sehen ist | E |
| V6 | Im fertigen Video beginnt und endet die Einblendung an der richtigen Stelle | auf zwei Bilder genau; die Länge des Videos stimmt auf 0,2 s | E |
| V7 | Ein zweiter Lauf der Automatik verdoppelt nichts. Ansage ausgeschaltet: ihr Video steht wieder wie vorher in der Reihe, die geteilte Aufnahme ist wieder ein Stück | Reihe und Länge wie vor den Ansagen | E |
| V8 | Fotos: „Regie: Foto einblenden“ setzt das nächste Foto an das erste Wort nach der Ansage. Ohne das Wort „Video“ oder „Foto“ („Jetzt wird mein Kater eingeblendet.“) kommt, was in der Reihenfolge der Aufnahme als Nächstes dran ist; steht das gesagte Wort im Dateinamen (kater.png), kommt diese Datei. Fotos, die die Automatik selbst verteilt, liegen nie auf einem angesagten Video | ist „Bilder einsetzen“ aus, kommen nur die angesagten Fotos | E |
| V9 | Schneiden nach der Uhr nimmt auch Stille heraus (dort wurde nichts gesprochen), aber nie ein Stück von einem Wort, das bleibt | in der stillen Stelle bleibt kein Stück stehen | E |
| V10 | Vorschau: Während der Einblendung läuft das Zusatzvideo mit (eigenes Videoelement, kurz vorher bereitgelegt), kein Standbild. Die Zeitleiste der Profi-Werkzeuge zeigt die Einblendung als Feld | in der Mitte von sechs Messungen höchstens 0,3 s neben dem Takt der Vorschau, nie mehr als 0,6 s voraus | E |
| V11 | In einer Einblendung und an ihrem Ende wird hart geschnitten (im Übergang käme sonst kurz das Hauptvideo durch). Die Einblendung trägt den Look, der an dieser Stelle im Hauptvideo per Ansage gilt | alle anderen Schnitte behalten ihren Übergang | E |

### Regie: der Kern (2.0, fünfte Runde, 13. Dezember 2026)

Entscheidung von Ibo am 13. Dezember: Die gesprochene Regie bleibt, aber nur ihr Kern wird verfeinert und gehärtet. **Kern** sind Schneiden („das eben raus“, „die letzten 20 Sekunden raus“, „ab hier raus“ … „ab hier wieder“) und Einblenden (Videos und Bilder an der Stelle, an der du sie ansagst, „zurück“). **Der Rest** (Kamera, Farbe, Text, Ton und Stil per Ansage) gilt unverändert weiter, steht aber nicht mehr auf der Regie-Karte und wird nicht ausgebaut (`web/app/regie.js`, `KARTE`, Feld `kern`). Dazu sein Wunsch: Bilder per Ansage, „Bild so und so“ muss an dieser Stelle kommen.

| Nr. | Kriterium | Grenze | Herkunft |
|---|---|---|---|
| V12 | Der Kern wird so verstanden, wie eine Spracherkennung ihn schreibt: „Regie“ mit Doppelpunkt, Komma, Punkt, Ausrufezeichen oder ganz ohne Zeichen, klein, als „Regi“, mit „Okay“ davor, ohne Pause davor oder danach; getrennt geschriebene Wörter („rein schneiden“, „ein blenden“, „raus nehmen“), verhörte („dass eben raus“, „das eben heraus“), ein Punkt mitten in der Ansage („die letzten zehn Sekunden. Raus.“). Redest du ohne Pause weiter, endet die Ansage an ihrem Tätigkeitswort oder an der Nummer; der Satz danach bleibt ganz. „Das eben raus“ nennt die Länge des Satzes und warnt ab 15 Sekunden | alle Kernsätze in allen 12 Schreibweisen; kein Rest der Ansage bleibt im Video; Sätze über die Regie („Regie, zurück in die Zukunft …“) werden nicht geschnitten | E |
| V13 | Sätze ohne „Regie“ (V2) gelten nur in einem Video, in dem mindestens eine Ansage mit „Regie“ vorkommt. Sonst geschieht nichts, auch kein Vorschlag. Eine als „War keine Ansage“ markierte Ansage zählt nicht, eine ausgeschaltete oder nicht verstandene zählt | ohne Ansage mit „Regie“: 0 Schnitte, 0 Vorschläge | E |
| V14 | Bilder per Ansage: „Regie: Bild zwei“ (auch „jetzt Bild zwei“, „Bild Nummer zwei“, „das zweite Bild“), „Regie: nächstes Bild“, mit Dauer („Bild zwei zehn Sekunden“), mit Namen („Bild Kater“, nur wenn ein geladenes Bild so heißt), mit Tätigkeitswort („einblenden“, „einschneiden“). Das Bild steht am ersten Wort nach der Ansage, etwa 4 Sekunden, so lange wie angesagt (bis 30 Sekunden) oder bis „Regie: zurück“. Mit „groß“ oder „reinschneiden“ füllt es das Bild. Das nächste angesagte Bild beendet das vorige. Dasselbe Bild darf mehrmals kommen. Schritt 2 zeigt die Bilder mit ihren Nummern (Reihenfolge der Aufnahme) | jedes Bild ist das angesagte und steht an der angesagten Stelle; die Ansagen sind heraus | E |
| V15 | Die Regie-Karte zeigt nur den Kern, höchstens 10 Beispiele; jedes Beispiel auf der Karte versteht die App selbst | 2 Gruppen, 0 unverstandene Beispiele | E |

### Hörtest der Regie und Abschluss (2.0, sechste Runde, 14. Dezember 2026)

Bis hierher prüfte alles nur, was die App mit einer sauber geschriebenen Mitschrift macht. Der Hörtest schließt die Lücke davor, so weit das ohne Ibos Stimme geht: Eine künstliche Stimme (espeak-ng) spricht einen Film von gut anderthalb Minuten mit den zehn Sätzen des Kerns, die Spracherkennung der App schreibt mit, die Automatik setzt um (`tools/quality/make_hoertest.py`, `tools/smoke/hoertest.mjs`). Gemessen wird am Ergebnis: Ist der verpatzte Satz heraus, steht das Bild an der Stelle, endet die Einblendung bei „zurück“? Zwei Aufnahmen: A mit 0,9 s Pause um jede Ansage (wie auf der Regie-Karte), B mit anderer Stimme, schneller und mit 0,6 s.

| Nr. | Kriterium | Grenze | Herkunft |
|---|---|---|---|
| O1 | Gegenprobe ohne Ohr: die richtige Mitschrift an den Zeiten der Aufnahme. Jeder Fehler in O2 und O3 geht damit auf das Hören, nicht auf die Prüfung. Gegenprobe der Gegenprobe: mit „Rede“ statt „Regie“ ist nichts umgesetzt | A und B: 10 von 10, kein Schaden | E |
| O2 | Nachspiel: die Mitschrift, die Whisper wirklich geschrieben hat (`tools/smoke/hoertest-gehoert.json`: Messlauf 64 für A und B, Messläufe 68 und 69 für C und D, Messlauf 82 für C bis F), an den Zeiten der Aufnahme. Ohne Erkennung, also jedes Mal gleich | A mindestens 8, B mindestens 6, C 10, 10 und 10, D 9, 9 und 10, E 9 und F 10 von 10 (die aus Messlauf 82 ohne „Danke“), kein Schaden | E |
| O3 | Echte Erkennung in jedem Messlauf: Bericht, wie viele der zehn umgesetzt sind und was Whisper geschrieben hat. Ohne Grenze, weil die künstliche Stimme „R“ und stimmhaftes „S“ so spricht, dass Whisper sie oft verliert | Bericht; die Automatik läuft ohne Fehler | E |
| O4 | Echte Erkennung mit natürlicher Stimme: zwei weitere Aufnahmen desselben Films mit einer neuronalen Stimme, die wie ein Mensch klingt (Piper, Stimme „Thorsten“; nur im Messlauf, nicht in der App). C in gewöhnlichem Tempo mit 0,9 s Pause um jede Ansage, D 15 % schneller mit 0,6 s. Seit V19 dazu E und F: 0,6 s Pause vor jeder Ansage, danach nur 0,15 s und kein „Danke“ (die Ansage endet mit Komma statt Punkt, damit die Stimme nicht absetzt); F zusätzlich mit gleichmäßigem Raumgeräusch 22 dB unter der Stimme. Bericht wie O3 | Bericht; die Automatik läuft ohne Fehler | E |
| V17 | Was die Spracherkennung bei einer natürlichen Stimme schreibt (Messlauf 68): „Regie“ als „Reggie“, „Regdie“, „Regis“, „Predi“ (gilt wie in V16 nur mit einer ganzen Ansage aus dem Kern dahinter, jetzt auch, wenn danach ohne Pause weitergeredet wird); Komma statt Punkt nach der Ansage. **Schließen, was offen ist:** Läuft ein „ab hier raus“, wird „ab hier wieder“ auch mit Komma, ohne deutliche Pause und ganz ohne Auslöser erkannt; läuft eine Einblendung, ebenso „Zurück.“ als ganzer Satz. „Zehn Sekunden raus“ gilt auch ohne „letzten“. „eingeblend.“ (Wortende verschluckt) gilt als „eingeblendet“ | alle Beispiele verstanden; der Rest der Aufnahme bleibt; 11 Gegenbeispiele („Resi, komm mal bitte her.“, „Rede, Bild zwei.“, „Predi, Bild 2 ist wirklich das schönste.“ …) ohne Schnitt; ohne offenes „ab hier raus“ bewirkt „Ab hier wieder.“ nichts | E |
| V18 | Der Auslöser nach der Stelle statt nach der Schreibweise (Messlauf 69: schnell gesprochen schrieb Whisper „Red“, „Redie“, „Preghi“, in jedem Lauf etwas anderes). Ein einzelnes Wort mit „Re…“ oder „Pre…“ (3 bis 7 Buchstaben, kein gängiges Wort wie „rechts“, „Rest“, „Regel“) gilt als Auslöser, wenn es am Anfang einer Äußerung steht, abgesetzt ist und eine ganz verstandene Ansage zum Schneiden oder mit Tätigkeitswort folgt. Vor der kurzen Form „Bild zwei“ gilt weiter nur, was wie „Regie“ klingt (V16, V17). „Ab hier wieder“ ohne Pause weiter wird immer als Ansage herausgenommen | alle Beispiele verstanden; 16 Gegenbeispiele („Red, Bild 2.“, „Rechts, nächstes Video einblenden.“, „Rest, ab hier raus.“, „Renate, komm mal bitte her.“, „Frei, das eben raus.“ …) ohne Schnitt | E |
| V19 | **Das Ende einer Ansage ohne „Danke“** (Ibo, 17. Dezember 2026: „Ich wusste bloß nicht, dass ich am Ende Danke sagen muss.“). Bis 2.0.81 endete eine Ansage nur an einem Punkt oder an einer Pause ab 0,7 s; ein „Danke.“ brachte den Punkt mit. Jetzt endet eine Ansage aus dem Kern an ihrem Befehl: am Tätigkeitswort („das eben raus“, „… einblenden“) oder an der kurzen Form („Bild zwei“, „nächstes Bild“). Danach gehört nur noch dazu, was die Ansage ergänzt: eine Dauer in Sekunden („zehn Sekunden lang“, „für fünf Sekunden“), „groß“, „als Vollbild“, das Tätigkeitswort, „bitte“, „danke“. Ein großgeschriebenes Wort ohne Satzzeichen davor, ein Verb dahinter („Groß ist …“, „Zehn Minuten später …“), „bitte abonniert“ und „danke an alle“ gehören zum nächsten Satz. Ein kurzer Satz direkt nach der Ansage, der sie nur ergänzt („Regie, Bild 2. 10 Sekunden.“), gehört dazu. **„Regie“ mitten im Satz** (ohne Satzzeichen und ohne Pause davor) gilt, wenn danach eine ganz verstandene Ansage aus dem Kern ohne freien Namen steht und danach ein deutlicher Schluss kommt; nicht nach „die“, „unsere“, „mit“ und ähnlichen Wörtern, nicht nach einem Verb und nicht, wenn jemand über das Wort spricht („Sag einfach Regie, …“) | 14 Ansagen des Kerns × 6 Enden (Punkt, Komma, nichts, „, danke.“, „. Danke.“, „danke“) × 3 Pausen danach (0,8 s, 0,3 s, keine) × still und lauter Raum (keine Pause hörbar) × 3 Zeichen vor „Regie“ × 3 Schreibweisen × 22 Sätze danach: alle 99.792 richtig (ohne und mit „Danke“ gleich). Gegenprobe mit 28 anderen Sätzen und 12 anderen Formen: alle 6.720 richtig. 41 Fallen mit „Regie“ im gewöhnlichen Satz: keine geschnitten. Korpus unverändert (R1 244 von 244, R2 0 von 100) | E: Ibo, 17. Dezember 2026 |
| V20 | **Natürliche Formen der Ansagen aus dem Kern** (Politur nach V19, 17. Dezember 2026). Ohne „Danke“ endet eine Ansage an ihrem Befehl; was danach noch dazugehört, muss die App kennen, sonst bleibt es im Video. Verstanden und ganz herausgenommen: das kleine Wort am Ende („Bild zwei rein“, „… dazu“, „… zeigen“), Verben davor („zeig mal Bild zwei“, „nimm Bild zwei rein“), getrennte Verben („blende Bild zwei ein“ war bis 2.0.81 ein Übergang, „schneid Video zwei rein“, „spiel Video zwei ab“, „leg Bild zwei drüber“), „ganz groß“, „im Vollbild“, „in groß“, **„klein“, „in der Ecke“, „oben rechts“ (das Bild steht dann klein oben rechts), „in der Mitte“ (als Karte)**, **„mit Ton“ (wie reinschneiden), „ohne Ton“, „stumm“ (wie einblenden)**, Laute wie „äh“ und „ähm“ in der Ansage, „Bild Nr. 2“, „das 2. Bild“, „Regie, Bild, 2“ (das „Bild“ ist dann kein Ziel wie in „Regie, Bild: heller“), „das kommt raus“, „das muss raus“, „das war nix“, „Bild weg“ während einer Einblendung, „ab hier wieder weiter“, „Wild 2“ und „will 2“ als erstes Wort einer Ansage (so schreibt Whisper „Bild 2“ mit der natürlichen Stimme; „Regie will zwei Takes“ bleibt ein Satz), „Reti“ und „Rettie“ als Auslöser, **„weiter“ allein, solange ein „ab hier raus“ offen ist** (sonst fiel der ganze Rest der Aufnahme weg), ein „Danke.“ bis 2,5 s nach der Ansage. Ein Ort gehört nur dazu, wenn der Satzteil danach deutlich zu Ende ist („Regie, Bild zwei, links der Kater, rechts die Katze“ beschreibt das Bild). „… und so weiter“ oder „… und weiter gehts“ nach einer Ansage bleibt im Video, wenn nichts offen ist (vorher wurde es als zweite Ansage gelesen und die ganze Ansage blieb stehen) | 33 Formen × 12 Sätze danach (auch solche, die wie eine Ergänzung anfangen: „Links seht ihr …“, „Mit Ton ist …“, „Dazu gibt es …“, „Rein in die Küche …“) × 4 Enden × still und laut: alle 3.168 richtig. Elf Abläufe im Zusammenhang (darunter die Schreibweisen aus Messlauf 82), „Regie, Bild, 2“ gegen „Regie, Bild: …“ und sechs Fallen wie verlangt. V19 und der Korpus unverändert | E: Ibo, 17. Dezember 2026 (Politur) |
| V21 | Nie das Gegenteil, nie stumm: „Bild zwei ausblenden“, „doch nicht“, „lieber nicht“, „Bild eins, zwei und drei“ | nichts wird eingeblendet, was weg sollte; was die App nicht sicher umsetzen kann, wird zur Rückfrage. Wer nach einer Ansage einfach weiterredet („das eben raus, das Bild war schlecht“), wurde verstanden. Geht von einer Ansage nichts („Bild 12“, das es nicht gibt), fragt die Regie nach; „zurück“, wenn nichts mehr läuft, ist erfüllt | E, gefunden beim Gegenlesen am 1. Januar 2027 |
| V16 | Was die Spracherkennung wirklich schreibt: Ein Wort, das nur wie „Regie“ klingt („Egi“, „Engie“, „Beggy“, „Reggie“, „Reschi“), gilt als Auslöser, wenn es deutlich abgesetzt ist und dahinter eine ganz verstandene Ansage aus dem Kern mit mindestens zwei Wörtern steht, die bis zur Pause oder zum Satzende reicht („zurück“ allein nur, solange eine Einblendung läuft). „aus“ gilt als „raus“, wenn die Ansage sonst nichts enthält („das eben aus“, „ab hier aus“, „die letzten 10 Sekunden aus“) | alle Beispiele verstanden; 14 Gegenbeispiele („Egi, mehr Kontrast.“, „Peggy, komm mal bitte her.“, „Regen, Bild zwei.“ …) ohne Schnitt; „Untertitel aus“ bleibt, was es ist | E |

Kein Schaden heißt: Jeder Satz, der bleiben soll, ist zu mindestens 80 % im Video; kein gewöhnlicher Satz steht als Ansage in der Liste.

Piper und die Stimme kommen nur in den Messlauf: feste Fassungen mit Prüfsummen (`tools/quality/stimme-requirements.txt`), die Stimme von Hugging Face (Stand v1.0.0) gegen ihre Prüfsumme geprüft (C2, `tools/ci/haertung.py`). Piper steht unter der GPL 3, die Stimme ist frei (Daten CC0); nichts davon wird mit der App ausgeliefert.

### Zurück zum Kern: Reihenfolge am Bildschirm, Regie mit Schalter (15. Dezember 2026)

Anlass: Ibos Auftrag vom 15. Dezember 2026 („wieder auf einen funktionierenden Stand“: Schnitte an den richtigen Stellen, die Reihenfolge der Videos selbst bestimmen). Auf Nachfrage: Reihenfolge vorher am Bildschirm; an den Schnitten stören fehlende Wörter und Satzenden und Schnitte mitten im Satz. Die Fragen zur Regie und zur Absenkung der Sprechpausen ließ er offen.

Was sein Testvideo vom 14. Dezember zeigt (Untertitel im fertigen Video gelesen, Schnitte am Bild gezählt): Er führt frei Regie („Bild in meiner Handfläche einblenden“, „Bild Nummer zwei ganz …“, „mich mit Hintergrund Bild Nummer eins“, „Clips zusammenführen“, „zeig meinen Kater an“). Das kann die App nicht; die Ansagen bleiben ganz oder als Rest im Video, und wo ein Teil erkannt wurde, fehlt ein Stück mitten im Satz. Von 35 Schnitten (am Bild gezählt) liegen 30 in einer Sprechpause. An fünf reicht Sprache bis auf 0,1 s an den Schnitt: zwei Übergänge mit Blende (19,6 und 42,2 s), der Wechsel zum zweiten Video (102,0 s), ein Schnitt in einer Ansage (37,4 s, „Regie … Clips zusammenführen“) und ein gekürztes „bla bla bla“ (59,2 s). Dazu fehlen Wörter, wo ein Teil einer Ansage erkannt wurde (3,2 s: „… so aus Regie bitte | meiner Handfläche einblenden“).

In Fassung 2.0.78 war die Regie per Ansage im einfachen Weg deshalb ausgeschaltet (Claudes Festlegung). Ibo hat am 15. Dezember 2026 entschieden: „lass Regie drinnen“. Seitdem ist sie wieder an; auf der Regie-Karte lässt sie sich ausschalten. In den Profi-Werkzeugen blieb die Regie, wie sie war.

| Nr. | Kriterium | Schwelle | Herkunft |
| --- | --- | --- | --- |
| M1 | Mehrere Videos: Schritt 2 zeigt sie als Liste 1, 2, 3 in der Reihenfolge der Aufnahme. Heißt ein Video wie vom Handy („VID_20261217_154512345“, „PXL_…“, „20261217_154512“), steht dort die Zeit der Aufnahme („17.12., 15:45“), sonst der Dateiname, auf schmalen Handys in zwei Zeilen. Mit „nach vorn“ und „nach hinten“ stellt man um. Das fertige Video hängt sie in dieser Reihenfolge aneinander; jedes wird für sich geschnitten | Liste, Projekt und fertiges Video haben dieselbe Reihenfolge; erstes nicht nach vorn, letztes nicht nach hinten; Tippflächen 48 × 48, die Liste zählt als ein Bedienelement (E2) | E: Ibos Auftrag vom 15. Dezember 2026 |
| M2 | Regie per Ansage ist im einfachen Weg an (Ibos Entscheidung vom 15. Dezember 2026). Auf der Regie-Karte („Jetzt filmen“ → „Beim Filmen Regie führen“) schaltet man sie aus („Auf Ansagen hören“). Ausgeschaltet bleibt alles Gesagte im Video, auch ein Satz mit „Regie“; es gibt keine Zeile „Deine Ansagen“ und keine Bildnummern in Schritt 2 | beim ersten Öffnen „An“; das in Fassung 2.0.78 ungefragt gemerkte „aus“ zählt nicht; ausgeschaltet bleibt eine Ansage in der Mitschrift samt dem Satz davor im Video | E: Ibos Testvideo vom 14. Dezember 2026 und seine Entscheidung vom 15. Dezember |
| M3 | Eingeschaltet arbeitet die Regie wie bisher (V1 bis V18, R1 bis R10, O1 bis O4 messen mit eingeschalteter Regie) | Gegenprobe zu M2: dieselbe Ansage wird umgesetzt | E |
| M4 | Ein falsch ausgewähltes Video nimmt man in der Liste mit dem Kreuz wieder heraus (die Datei am Handy bleibt). Eine Meldung bietet „Rückgängig“ an | danach fehlt es in Liste und Projekt; „Rückgängig“ holt es an seine Stelle zurück, mit Bild und Ton; Tippflächen 48 × 48, nichts ragt über den Bildschirm | E: Ibos Wunsch vom 15. Dezember 2026 |
| M5 | Musik und Bilder haben in Schritt 2 je einen eigenen Knopf (bis 3.0.123 ein gemeinsamer, „Musik, Bilder“). „Musik“ fragt nach einer Tondatei, „Bilder“ nur nach Bildern und nach mehreren auf einmal: Für Bilder allein öffnet Android seine Fotoauswahl oder die Galerie des Handys statt der allgemeinen Dateiliste | beide Knöpfe stehen mit der Sprache in einer Zeile, auch bei 360 Punkten Breite (mit „Deutsch“ und einer zweistelligen Zahl von Bildern; ein längerer Sprachname rückt wie bisher in die nächste Zeile); nach Musik und Bildern nacheinander ist beides im Projekt; der Knopf zeigt statt des Plus einen Haken und bei Bildern die Zahl | E, nach Ibos Meldung vom 31. Dezember 2026 |
| M6 | Mehrere Clips aus einem langen Video: Musik und Bilder aus Schritt 2 gelten für jeden Clip. Jeder Clip ist ein eigenes Projekt und bekommt sie wieder mit; ein wieder geöffneter Clip hat sie auch | im Projekt jedes Clips stehen die Musik und die Bilder; nach „Ändern“ fehlt keine Datei | E, gefunden beim Gegenlesen am 31. Dezember 2026 |
| M7 | Ein Lied mit Bildern aus Schritt 2: In einem Lied blendet die App keine Bilder ein (die Aufnahmen liegen als Spuren übereinander, die Regie hört nicht zu) und sagt es unter dem fertigen Clip | „Deine Bilder bleiben draußen: In einem Lied blendet die App keine ein.“ steht da, wenn Bilder geladen sind, sonst nicht | E, gefunden beim Gegenlesen am 31. Dezember 2026 |
| M8 | Fotos im Format von iPhone und Galaxy (HEIC) und sehr große Fotos (über 60 Millionen Punkte): Die Web-Ansicht kann sie nicht lesen oder nicht auspacken | die App (Android) macht daraus ein JPG oder PNG mit höchstens 2400 Punkten; „Los geht’s“ wartet darauf; klappt es nicht, sagt sie es | N: Android liest HEIC ab Version 9. E |
| M9 | Falsch gewähltes Bild, falsche Musik in Schritt 2 | die Musik nimmt ein Tipp heraus, ein Bild das Kreuz in „Deine Bilder“ (M10), „Rückgängig“ holt es zurück; jede Fläche mindestens 48 × 48 | E, nach Ibos Wort vom 15. Dezember 2026 zu den Videos (M4); gefunden in der Handprobe am 1. Januar 2027 |
| M10 | Zu jedem Bild ein Stichwort und die Quelle | in Schritt 2 öffnet ein Tipp auf ein Bild „Deine Bilder“: je Bild ein Feld „Stichwort“ und darunter ein Feld „Quelle“; was getippt ist, gilt ohne weiteren Knopf. Dasselbe unter „Ändern“ → Bild → „Deine Bilder“ und in den Profi-Werkzeugen unter Bilder. E2, E3 und E6 gelten | Ibos Wunsch vom 1. Januar 2027: nicht nur ein Stichwort, sondern darunter auch die Quelle, „dass das gleich mit unten ganz klein eingeblendet wird“ |
| M11 | Die Quelle im Clip | ganz klein unten am Bild (1,2 bis 6 % der kürzeren Seite hoch), ganz im Rahmen, in allen vier Anordnungen und in Hochkant, Beitrag und Quer; nie unter den Untertiteln; im Hochformat über der Leiste von Instagram und TikTok (ab 80 %, K1); nur, solange das Bild zu sehen ist. „Quelle:“ steht von selbst davor, außer der Hinweis hat seine eigene Form („Foto: …“, „© …“). Ohne Eingabe steht nichts da | wie M10 |
| M12 | Das Stichwort | das Bild kommt bei diesem Wort (0,12 s davor; fällt es in den letzten anderthalb Sekunden, etwas früher), auch bei kurzen Wörtern und bei mehreren Wörtern hintereinander, mehrere durch Komma; fällt das Wort nicht, bleibt das Bild trotzdem dabei. Nach dem Schneiden gesetzt, zieht das Bild gleich um; kommt das Wort nicht vor oder ist dort schon ein Bild, bleibt es stehen, und die App sagt es | wie M10 |
| M13 | Stichwort und Quelle behalten | beim Speichern und Öffnen, bei „Rückgängig“, und für jeden Clip, wenn aus einem langen Video mehrere werden | wie M10 |
| M14 | Nach dem Hinzufügen gleich gefragt | sobald in Schritt 2 neue Bilder geladen sind, geht „Deine Bilder“ von selbst auf, beim ersten neuen Bild, je Bild einmal; beide Felder dürfen leer bleiben. Nach Musik nicht, und nicht, wenn man inzwischen auf einem anderen Bildschirm ist | Ibos Frage vom 2. Januar 2027: „wenn man die Bilder reinladet, gleich die Option aufploppt“ |

### Ton am Schnitt zum Aussuchen (2.0, vierte Runde)

Bisher kam an jedem Übergang derselbe Wisch. Jetzt stehen sieben Möglichkeiten zur Wahl (`web/app/schnittton.js`). Jeder Ton ist gerechnet: keine Datei, keine Lizenz. Zu hören ist er, wo das Video einen Übergang hat (Blende, Wisch, Zoom …); harte Schnitte bleiben still, sonst klickte es in jedem Satz.

| Nr. | Kriterium | Grenze | Herkunft |
|---|---|---|---|
| Q1 | Sieben Möglichkeiten: Wisch (wie bisher), Sanfter Wisch, Klick, Kamera, Plopp, Wumms, Kein Ton. Jeder neue Ton beginnt und endet bei null (kein Knacken), übersteuert nicht, sitzt mit der lautesten Stelle am Schnitt und ist ungefähr so laut wie der bisherige Wisch | lauteste 50 ms zwischen −25 und −15 dB (Wisch: −20,9 dB); lauteste Stelle höchstens 90 ms hinter dem Schnitt; Vorschau (44,1 kHz) und fertiges Video (48 kHz) auf 1,5 dB gleich; Wumms: mindestens ein Fünftel der Energie über 150 Hz (Handy-Lautsprecher) | E |
| Q2 | An jedem Übergang steht der gewählte Ton mit seinem Vorlauf. „Kein Ton“ lässt die Geräusche zu Bildern und Titel stehen | jeder Übergang | E |
| Q3 | Im fertigen Ton liegt der Unterschied zu „Kein Ton“ nur an den Schnitten | daneben unter 1 % der Energie; Beginn auf 30 ms | E |
| Q4 | Die Wahl bleibt beim Speichern und Öffnen. Ein altes Projekt und ein unbekannter Wert bekommen den Wisch. Die Automatik nimmt den ausgesuchten Ton auch in einem Stil ohne Geräusche; ohne Wahl entscheidet der Stil | wie beschrieben | E |
| Q5 | Werkzeuge für Profis: Ton → Effekte → „Ton am Schnitt“. Die Wahl ist sofort zu hören | sieben Möglichkeiten | E |
| Q6 | Einfacher Modus: „Was soll anders sein?“ → „Ton am Schnitt“. Antippen wählt und spielt vor. Der Text sagt, an wie vielen Stellen der Ton in diesem Video kommt. „Zurück, nichts ändern“ verwirft auch den Ton, „Übernehmen“ merkt ihn sich für künftige Videos. E2, E3 und E6 gelten | ein Tipp von „Was soll anders sein?“ | dein Wunsch vom 13. Dezember |

### Härtung des Repos (13. Dezember 2026)

Was sich leise verschlechtern kann, wird bei jedem Lauf geprüft, in Sekunden und vor allem Teuren (`tools/ci/haertung.py`).

| Nr. | Kriterium | Grenze | Herkunft |
|---|---|---|---|
| C1 | Workflow: Jeder fremde Schritt steht mit festem Commit da (nicht nur mit einem Namen wie „v7“). Oben stehen die Rechte auf „nur lesen“, schreiben darf allein der Bau. Der Zugang zum Repo bleibt nicht im ausgecheckten Ordner liegen. Kein Wert aus dem Ereignis (etwa der Text eines Commits) steht direkt in einem Befehl. Start nur bei Push und von Hand | 0 lose Schritte | E |
| C2 | Downloads werden gegen Prüfsummen geprüft: Gradle, bundletool, Sprachmodelle und Laufzeit, Prüfwerkzeuge aus npm | jede Datei | E |
| C3 | Die App verlangt genau die sechs bekannten Rechte. Von außen startbar ist nur der Startbildschirm. Keine Sicherung der App-Daten nach außen, kein unverschlüsselter Verkehr, kein Debug-Schalter | jede Abweichung ist ein Fehler | E |
| C4 | Web-Ansicht: kein Dateizugriff, kein Netz für die Seite, Kamera und Mikrofon abgelehnt, genau eine Brücke zur App, fremde Adressen öffnen außerhalb. Der Claude-Schlüssel liegt verschlüsselt im Schlüsselspeicher des Handys | wie beschrieben | E |
| C5 | Im Repo steht kein Zugangsschlüssel. Einzige Schlüsseldatei ist der öffentliche Test-Schlüssel | 0 Funde in allen Dateien und im ganzen Verlauf | E |
| C6 | Das Kennwort des Upload-Schlüssels kommt nur aus den Secrets | im Repo steht allein das des Test-Schlüssels | E |
| C7 | Die App bringt keine fremden Bibliotheken mit. Für die Schritte des Workflows schlägt GitHub einmal im Monat neue Fassungen vor (Dependabot, ein Pull Request) | 0 Bibliotheken | E |
| C8 | Die gebaute Seite und ihre Bausteine laden nichts aus dem Netz | 0 Adressen | E |

### Belichtung und Kontrast (18. Dezember 2026)

Ibo: „Das Bild soll professionell belichtet und kontrastiert werden.“ Nachgerechnet an seinen beiden Testclips: Die
Automatik richtete die Belichtung nach der Mitte des ganzen Bildes. Eine helle Wand hinter dem Gesicht machte das Bild
dunkler (zweiter Clip: −0,15 Blenden, das Gesicht wurde dunkler), ein Gesicht im Gegenlicht hob sie über Belichtung und
Tiefen, und das Schwarz wurde milchig (erster Clip: 0,015 → 0,04). Gut belichtete helle Bilder wurden grau, zu dunkle
blieben dunkel. Der Look „Hollywood“ färbte Schwarz petrol und ließ Weiß im Rot anlaufen. Und jeder Weißabgleich machte
Weiß grau: Er verstärkte auch reines Weiß in einem Kanal, die Schulter dahinter drückte es auf rund 0,97 (beim ersten Lauf
auf GitHub zeigte das die überbelichtete Wand: 1,00 → 0,96).

Jetzt stellt `web/app/belichtung.js` das Bild ein wie ein Grundabgleich: Belichtung (linear) nur, wenn das ganze Bild zu
dunkel ist; Schwarzpunkt, wenn das Bild flau ist; das Gesicht (Haut im Hauptmotiv) mit einer Kurve der Mitten auf sein
Ziel; was heller ist als das Gesicht (Wand, Fenster), bleibt, wo es war; Schwarz bleibt, wo es war; flache Mitten bekommen
Kontrast. Die Kurve wirkt auf die Helligkeit, die Farben bleiben im Verhältnis. Ziel für die Haut im Median: 0,56
(Spielraum 0,52 bis 0,64), 80 % des Wegs, höchstens 0,9 Blenden heller, damit dunkle Haut nicht ausbleicht. Im Grader
läuft der Weißabgleich ganz oben zum Weiß hin aus, und nah am Weiß wirken Looks und Kurve über die Helligkeit: Schwarz
bleibt schwarz, Weiß bleibt weiß, auch in den Looks.

Gemessen an gezeichneten Bildern (`tools/smoke/belichtung.mjs`): ein Sprecher vor einer Wand, richtig belichtet angelegt
(Haut 0,56, Wand 0,77, Schwarz 0,02, Lampe am Anschlag), dann wie von einer Kamera verdorben. „Schwarz“ und „Weiß“ sind das
dunkelste und das hellste halbe Prozent der Bildpunkte, „Haut“ und „Wand“ der Median dort. Jedes Bild wie in der App
gemessen (24 Vorschaubilder, der Kopf bewegt sich) und mit dem Grader der App gezeichnet, ohne Look.

| Nr. | Kriterium | Grenze | Herkunft |
|---|---|---|---|
| B4 | Gesicht im Gegenlicht (Person 1,5 Blenden dunkler als die Wand; auch mit dunklem Bart) | Gesicht mindestens 0,8 Blenden heller, höchstens 0,62; die Wand dahinter höchstens 0,05 heller; Schwarz höchstens 0,03 | E |
| B5 | Zu dunkel (−1,3 Blenden) | Gesicht 0,50 bis 0,62; das Hellste mindestens 0,85 | E |
| B6 | Zu hell (+1 Blende, die Wand am Anschlag) | Gesicht mindestens 0,03 dunkler und mindestens 0,55; was am Anschlag war, bleibt weiß (Weiß mindestens 0,98) | E |
| B7 | Flau (Schwarz bei 0,16, Weiß bei 0,8, wie Dunst oder ein Log-Profil) | Schwarz höchstens 0,03, Weiß mindestens 0,85, Gesicht 0,50 bis 0,62 | E |
| B8 | Gut belichtet bleibt, wie es ist (auch mit dunklem Bart) | Haut, Wand und Mitte ±0,02, Schwarz ±0,01, Weiß ±0,03 | E |
| B9 | Hell gewollt (weiße Wand, helles Hemd, Gesicht bei 0,61) | Wand höchstens 0,02 dunkler, Gesicht mindestens 0,58 | E |
| B10 | Nacht (der Raum dunkel, das Gesicht vom Bildschirm beleuchtet, eine Lampe); dazu ein dunkler Raum mit richtig hellem Gesicht und ohne Lampe | Nacht: Gesicht mindestens 0,40, der Raum bleibt dunkel (Wand höchstens 0,35), die Lampe hell (Weiß mindestens 0,95). Dunkler Raum: das Gesicht bleibt im Spielraum (0,52 bis 0,64), der Raum höchstens 0,05 heller | E |
| B11 | Dunkle Haut, gut belichtet (Haut 0,31, mit hellem und mit dunklem Hemd) | wird nicht ausgebleicht: höchstens 0,42 | E |
| B12 | Looks der vier Stile (Hollywood, TikTok, Podcast, Doku) auf allen Bildern: Schwarz bleibt schwarz, Weiß bleibt weiß | Schwarz höchstens 0,02 angehoben (Doku hat gewollt mattes Schwarz) und fast Schwarzes (Helligkeit bis 0,05) höchstens 0,02 bunter als ohne Look; höchstens 0,5 % der Bildpunkte, bei denen der Look eine Farbe an den Anschlag treibt, die ohne ihn unter 240 lag (eine Lampe, die schon fast am Anschlag ist, zählt nicht) | E |
| B13 | Ohne Person: hautfarbene Flächen sind kein Gesicht (Holztisch mit Tasse, die Kamera wackelt) | kein Gesicht erkannt, Mitte ±0,02 | E |
| B14 | Messung und Bild stimmen überein | das Gesicht liegt im gezeichneten Bild, wo die Messung es hinlegen wollte (±0,035) | E |
| B15 | Alte Projekte (ohne Schwarzpunkt und Mitten) gehen nicht durch die neue Tonwertkurve; neu für sie ist nur, dass Schwarz und Weiß sauber bleiben (B12, B16). Schwarzpunkt und Mitten bleiben beim Speichern | ohne Look höchstens 1 von 255 Abweichung mit und ohne `web/app/belichtung.js`; beide Werte unverändert nach dem Öffnen | E |
| B16 | Weißabgleich lässt Weiß weiß (Wärme ±0,3, Tönung ±0,3) | reines Weiß bleibt mindestens 253 und neutral (Kanäle höchstens 2 auseinander); fast Weißes (245) und die Mitten bekommen den Abgleich, fast Weißes wird dabei nicht grau (Helligkeit mindestens 240) | E |
| B17 | Bildbearbeitung mit einem Regler (Ibo: „wie viel bearbeitet werden soll und wie viel nicht“): von 0 % (das Original) bis 100 % (alles, was die App am Bild macht: Belichtung und Kontrast der Automatik, Farben des Stils, Schärfe, Korn, dunkle Ränder, Schein). Im einfachen Modus ein Tipp von „Was soll anders sein?“ mit Vorschau aus dem Video, in den Profi-Werkzeugen unter Farbe. Gilt mit „Übernehmen“ und auch für die nächsten Videos; „Zurück, nichts ändern“ verwirft sie | 0 %: der Grader bleibt weg; 100 %: Punkt für Punkt wie vor dem Regler; dazwischen jeder Bildpunkt höchstens 2 Stufen neben der Mischung aus Original und voller Bearbeitung, mehr Stärke heißt mehr Abstand vom Original; die Vorschau mischt ebenso (40 %: höchstens 2 Stufen daneben); die Stärke bleibt beim Speichern und Öffnen (alte Projekte und unsinnige Werte: voll); der Ersatzweg ohne WebGL2 nimmt sie anteilig mit | E |

### Gesang stimmen (18. Dezember 2026)

Ibo: „Geh nochmal dem Gesangsautotune nach.“ Nachgemessen an künstlichem Gesang mit bekannter Wahrheit: Die Korrektur
rechnete mit einer über 190 ms geglätteten Tonhöhe und rückte jeden Ton nur um den Anteil der Stärke zum Ziel. „Natürlich“
ließ die Töne darum hörbar daneben (im Mittel 11 bis 22 Cent), „Pop“ 6 bis 13 Cent. In schnellen Läufen verwischten
benachbarte Töne (14 bis 16 Cent daneben). Lag ein Ton fast zwischen zwei Halbtönen, wurde er manchmal zum falschen gezogen
(bis 100 Cent daneben, also ein anderer Ton). Ein sauber gesungener Ton außerhalb der Tonart wurde zum Nachbarton gezogen
(77 Cent). Und in einer kurzen Aufnahme galten wenige lange, etwas zu tief gesungene Töne als andere Stimmung: Danach wurde
jeder Ton 16 Cent zu tief gestimmt.

Jetzt sucht die Korrektur erst die Töne (Viterbi über Halbtöne mit Kosten für jeden Wechsel; ein Schleifer gehört zu dem Ton,
in den er gleitet; zwei ruhige Stufen unter einem Halbton werden getrennt) und stimmt dann je Ton: Seine Mitte rückt zum Ziel
(Natürlich zu 78 %, ab Pop ganz), das langsame Wandern darin anteilig, Vibrato, Schleifer und Ausklang bleiben. Effekt stimmt
jede 10 ms genau. Zielton ist der nächste Halbton; die Tonart entscheidet nur, was fast genau zwischen zwei Halbtönen liegt.
Tonart und Stimmung gelten erst ab 4 s gehaltener Töne, eine Stimmung neben A = 440 Hz nur, wenn die Töne alle gleich weit
danebenliegen. Der Tonhöhenwandler (TD-PSOLA) setzt Marken und Körner auf Bruchteile von Abtastwerten.

Zweite Runde (19. Dezember 2026), Ibo: „Besonderen Fokus auf Gesangs-Autotune.“ Gemessen an dem, was beim echten Singen
vorkommt. **Musik im Mikrofon:** Wer zu Musik aus einem Lautsprecher singt, hat sie mit im Handy. Lag die Stimme auf einem
Oberton eines Tons der Musik (G4 auf C3, H4 auf E3), war das Gemisch bei einem Vielfachen ihrer Periode gleichmäßiger als
bei ihr selbst, und die App hörte den tiefen Ton (eine Oktave oder Duodezime darunter): bei Musik 15 dB unter der Stimme in
111 von 685 gesungenen 10 ms, bei 10 dB in 457. Jetzt gilt ein tieferer Kandidat nur, wenn zwischen den Obertönen des höheren
auch etwas klingt; sonst ist er ein Unterton der lauteren Quelle, und die Periode der Stimme kommt aus ihm. **Hohe Stimmen:**
Die Parabel für die genaue Periode lag durch die normierte Differenz von YIN; bei kurzen Perioden (Sopran, ein „i“) las die
App die Tonhöhe darum bis 4 Cent zu hoch, gestimmt kam der Ton bis 4 Cent zu tief an. Jetzt liegt sie durch die rohe
Differenz, wie YIN es vorsieht. **Abfallen am Ende:** Ein Ton, der am Ende abfällt oder rau wird, wurde zurück zum Ton
gezogen (Stand von PR #31: Natürlich 27 bis 35 Cent, Pop 50 bis 65); jetzt folgt das Wandern der Stimme nur, solange sie
höchstens 35 Cent neben der Mitte des Tons liegt. **Gesprochenes im Lied:** Eine kurze Silbe (unter 350 ms), deren Tonhöhe
nur gleitet und nirgends 80 ms ruhig liegt, ist kein Ton; Natürlich und Pop lassen sie, wie sie ist (vorher wurde aus dem
Satz eine Melodie, im Mittel 15 bis 19 Cent verändert). Effekt stimmt alles, so klingt der Effekt auch bei Sprechgesang.
Der Messgesang setzt an Konsonanten in 12 ms ab und wieder ein, wie eine Stimme beim Sprechen; brach er hart ab, knackte
schon der Eingang.

| Nr. | Kriterium | Grenze | Quelle |
| --- | --- | --- | --- |
| I1 | Gehaltene Töne kommen zum Ziel, in den Stilen Natürlich, Pop und Effekt (sechs Lieder, mit Sopran und Bass) | im Mittel höchstens 9, 2,5 und 2 Cent neben dem Ziel, keiner mehr als 14, 6 und 5 | E; ab etwa 5 bis 10 Cent hört man einen Ton als verstimmt |
| I2 | Schnelle Läufe (Töne von 130 bis 200 ms) | in jedem Stil im Mittel höchstens 9 Cent daneben, keiner mehr als 15, besser als vorher | E |
| I3 | Vibrato bleibt bei Natürlich und Pop (alle Lieder außer dem mit Musik im Mikrofon, dort misst I14) | Tiefe nachher 0,9- bis 1,15-mal so groß wie gesungen | E |
| I4 | Effekt macht das Vibrato glatt, ohne Flattern zwischen zwei Tönen | höchstens 6 Cent Wackeln, höchstens 40 % des gesungenen | E |
| I5 | Anschleifen von unten bleibt bei Natürlich und Pop | 75 bis 125 % der gesungenen Tiefe | E |
| I6 | Sauber gesungene Töne außerhalb der Tonart bleiben, auch wenn die Tonart erkannt ist (Fis und B in C-Dur) | höchstens 8 Cent daneben | E |
| I7 | Tonart und Stimmung erst bei genug gehaltenen Tönen | im kurzen Lauf (unter 4 s gehaltene Töne) alle Halbtöne und A = 440 Hz; im Pop-Lied C-Dur | E |
| I8 | Klang: keine Klicks, Pegel bleibt, Perioden so gleichmäßig wie vorher; der Tonhöhenwandler verändert den Klang weniger als vorher | 0 Klicks (Energie über 9 kHz mindestens 12 dB über dem Eingang), Pegel im Stimmhaften ±1,5 dB (5 bis 95 %, je 10 ms über 30 ms gemessen, damit auch eine tiefe Stimme mehrere Perioden darin hat; Gesprochenes misst I13); um 5 Cent verschoben mindestens 0,2 dB näher an derselben Stimme, so gesungen | E |
| I9 | Alle Lieder als Gesang erkannt (sonst stimmt die App nicht); schnell genug | Untersuchen und Stimmen höchstens 1,5 s je 10 s Gesang (Node, ein Kern) | E |
| I10 | Eine erzeugte Zweitstimme (Terz darüber in C-Dur, wie im Bereich Stimmen) liegt auf ihrem Ton | jede Note höchstens 6 Cent daneben | E |
| I11 | Liedtext: Konsonanten vor den Tönen (50 ms ohne Stimme), hauchige Einsätze, raue Enden | Töne so genau wie in I1, 0 Klicks, keine Sprünge über 35 Cent von 10 ms zu 10 ms | E |
| I12 | Abfallen am Ende bleibt bei Natürlich und Pop (raues Ende: 300 Cent in 150 ms, dazu Schimmern und Flattern) | höchstens 15 Cent zurück zum Ton gezogen | E |
| I13 | Gesprochene Sätze im Lied bleiben bei Natürlich und Pop; die gesungenen Zeilen dazwischen werden gestimmt | Tonhöhe der gesprochenen Silben im Mittel höchstens 2 Cent verändert, 95 % höchstens 5 Cent; gesungen wie I1 (Pop) | E |
| I14 | Musik im Mikrofon (ein Klang in C-Dur, 15 und 10 dB unter der Stimme): keine Untertöne; die Stimme wird gestimmt; wo nur Musik klingt, bleibt alles | in keinem Lied eine 10 ms mehr als 250 Cent neben der gesungenen Tonhöhe; die Stimme nach dem Stimmen (Pop) im Mittel höchstens 4 bzw. 6 Cent daneben, kein Ton mehr als 3 Cent schlechter als gesungen; in den Lücken unverändert | E |
| I15 | Lange Aufnahme (gut 3 Minuten) | Untersuchen und Stimmen höchstens 1,5 s je 10 s, Ergebnis vollständig, Pegel im Stimmhaften ±1,5 dB | E |

### Gesang stimmen: Regler und sofort hören (23. Dezember 2026)

Ibo am 21. Dezember 2026: „Du hast zwar diesen Autotune eingebaut, aber wie setze ich ihn dann auch ein? Du musst einem
schon die Möglichkeit geben, eine Funktion zu aktivieren und dann gleich den Unterschied zu sehen, ohne erst neu
exportieren zu müssen, wie bei dem Bildbearbeitungsregler.“ Und am 23. Dezember: „… dass man da noch so einen Regler
bekommt, wie stark die Stimme angepasst werden soll.“

Bis dahin stimmte der einfache Weg jeden Gesang fest mit 75 % („Pop“). Man sah es nicht, konnte es nicht vergleichen und
nicht ändern; die Regler gab es nur in den Werkzeugen für Profis.

- **Ein Regler von 0 bis 100 %** auf dem neuen Bildschirm „Gesang stimmen“ (unter dem fertigen Video: „Gesang gestimmt:
  75 % (Pop)“, und unter „Etwas ändern“). Die Stärke ist stufenlos. Bis 75 % rückt die Mitte der Töne immer genauer aufs
  Ziel, Vibrato und Schleifer bleiben („Natürlich“, „Pop“). Darüber kommt Griff dazu: Die App mischt die harte Korrektur
  anteilig hinein, Vibrato und Übergänge werden ruhiger („Deutlich“), bei 100 % ist es der „Effekt“. Die Wahl gilt mit
  „Übernehmen“ und auch für die nächsten Videos.
- **Sofort hören, ohne das Video neu zu berechnen.** Die App sucht eine Stelle von rund neun Sekunden, an der sie viel
  korrigiert, stimmt nur diesen Ausschnitt neu und spielt ihn in der Schleife: „Original“ (wie aufgenommen) und
  „Bearbeitet“ (wie im fertigen Video), umschaltbar beim Abspielen, beide gleich laut (sonst gewinnt immer die lautere).
  Gerechnet wird mit denselben Teilen wie beim Sichern: derselbe Auftrag an den Arbeiter, dieselbe Mischung, dieselbe
  Lautheit. Der Ausschnitt reicht bis zur nächsten Pause, und das Ziel der Töne kommt immer aus dem ganzen Lied; so rechnet
  der Tonhöhenwandler ihn genau wie später im Video. In langen Liedern gibt es bis zu drei Stellen („Andere Stelle“).
- **Sehen.** Das Bild der Tonhöhe an der Stelle: hell, wie gesungen, gelb, wie gestimmt, die Linien sind die Töne der
  Tonart. Darunter eine Zahl: „Deine Töne liegen im Mittel 28 Cent neben dem Ton, gestimmt 2 Cent.“
- **Von Hand einschalten.** Hält die App ein Video für gesprochen, steht unter „Etwas ändern“ → „Gesang stimmen“: „Als
  Gesang bearbeiten“. Umgekehrt führt „Hier wird gesprochen, nicht gesungen“ zurück zum Sprechvideo. Ist das Projekt schon
  Gesang, nur die Stimme gilt der App als gesprochen (selten: gesungener Anfang, dann viel gesprochen; oder in den
  Werkzeugen für Profis so angelegt), heißt der Knopf „Trotzdem stimmen“; Tonart und Stimmung nimmt die App dann aus
  dieser Stimme, mit derselben Rechnung wie die Automatik.

Dabei behoben: Wer etwas änderte und es mit „Zurück“ verwarf, fand unter dem fertigen Video „Neu berechnen“, obwohl
nichts anders war (verglichen wurde auch die Zeit der letzten Änderung; das galt schon für die Bildbearbeitung). „Etwas
ändern“ zeigte bei Gesang auch „Wie viel rausschneiden?“, „Untertitel“ und „Musik“, die dort nichts tun. Unter dem
fertigen Video stand bei Gesang „0:11 wird zu 0:11“; jetzt steht die Länge einmal da und der Satz sagt, was geschah („Als
Gesang erkannt: gestimmt und abgemischt.“).

| Nr. | Kriterium | Grenze | Quelle |
| --- | --- | --- | --- |
| I16 | Die Stärke ist stufenlos (0, 20, 40, 60, 75, 80, 85, 90, 95, 100 %; vier Lieder) | bis 75 % rücken die Töne mit jeder Stufe genauer aufs Ziel (bei 75 % im Mittel höchstens 2,5 Cent), das Vibrato bleibt (0,9- bis 1,15-mal); von 75 bis 100 % wird es je 5 % um mindestens 0,08 ruhiger (bei 90 % 0,4- bis 0,7-mal, bei 100 % höchstens 0,4-mal); auf jeder Stufe 0 Klicks und Pegel ±1,5 dB; die angezeigte Abweichung fällt mit | E |
| I17 | Die Enden des Reglers | bei 0 % bleibt jeder Abtastwert, wie er ist; 100 % ist genau der Stil Effekt | E |
| I18 | Sofort hören, im Arbeiter: Ein Ausschnitt (bis zur nächsten Pause), gestimmt über die Nachricht der Vorschau, gleicht derselben Stelle im ganzen Lied | Unterschied höchstens −60 dB, höchstens 1 von 1000 Abtastwerten anders; das Ziel für das Bild ist dasselbe | E |
| I19 | Unter dem fertigen Video steht „Gesang gestimmt: 75 % (Pop)“; ein Tipp öffnet „Gesang stimmen“ | Vorschau in höchstens 10 s bereit; das Bild der Tonhöhe ist gezeichnet (gesungen und gestimmt); die Abweichung vorher und nachher steht da | E |
| I20 | Abspielen und umschalten | die Stelle läuft; „Original“ und „Bearbeitet“ wechseln ohne Halt und sind gleich laut (höchstens 0,5 LU Unterschied, nichts übersteuert); „Original“ ist die Aufnahme, unbearbeitet (Gleichlauf mindestens 0,98) | E |
| I21 | Der Regler | beim Bewegen folgen Zahl, Name, Abweichung und Bild in höchstens 1,5 s, das Projekt bleibt dabei, wie es ist (seit der zweiten Runde folgt auch der Ton, I36); beim Loslassen ist der Ausschnitt in höchstens 8 s mit genau dieser Stärke gestimmt und spielt weiter; das Video wird dabei nicht neu berechnet | E |
| I22 | In der App so genau wie im Arbeiter allein: die gestimmte Stimme (vor Hall und Mischung) gegen die Wahrheit | im Mittel und höchstens: 40 % 9 und 14 Cent, 75 % 2,5 und 6, 90 % 2,5 und 6 mit ruhigerem Vibrato (0,4- bis 0,7-mal), 100 % 2 und 5 mit höchstens 0,4-mal; 0 Klicks | E |
| I23 | „Übernehmen“: Das fertige Video klingt an der Stelle wie die Vorschau | beim Berechnen stehen die Schritte des Lieds da (nicht „Versprecher, Ähms und Pausen raus“); Gleichlauf der Wellenform mindestens 0,99, Pegel höchstens 0,5 dB anders, jeder Ton höchstens 3 Cent anders; die Stärke ist gemerkt | E |
| I24 | „Zurück“ verwirft | die Stärke steht wie vorher; das fertige Video gilt weiter (kein „Neu berechnen“) | E |
| I25 | „Etwas ändern“ bei Gesang | kein „Wie viel rausschneiden?“, keine Untertitel, keine Musik; die Zeile „Gesang stimmen“ steht oben und nennt die Stärke; eine neue Stärke bleibt bis „Zurück, nichts ändern“ | E |
| I26 | Sprechvideo: von Hand einschalten und zurück | unter „Etwas ändern“ steht „Gesang stimmen“ als letzte Zeile (dort braucht man sie selten); der Bildschirm sagt, dass die App Sprache gehört hat; „Als Gesang bearbeiten“ rechnet neu als Gesang, mit der gemerkten Stärke, die Vorschau geht; „Hier wird gesprochen, nicht gesungen“ führt zurück zum Sprechvideo | E |
| I27 | Der Regler, bevor die Vorschau bereit ist (in den ersten Augenblicken nach dem Öffnen) | die Vorschau kommt mit der gewählten Stärke, nicht mit der alten; Zahl und Abweichung passen dazu | E |
| I28 | Ein Projekt als Gesang, dessen Stimme die App für gesprochen hält | die Zeile sagt „Gesang nicht gestimmt“; „Trotzdem stimmen“ schaltet das Stimmen ein, mit derselben Tonart und Stimmung wie „Als Gesang bearbeiten“; die Vorschau geht; „Zurück“ verwirft | E |
| I29 | Bedienung auf den Bildschirmen, die nur ein gesungenes Video zeigt: fertiges Video, „Gesang stimmen“ (Regler; Sprechvideo; Stimme gilt als gesprochen), „Etwas ändern“ | wie E2, E3, E6: höchstens 1 gelber Knopf und 8 Bedienelemente, keine Fachwörter, Tippflächen mindestens 48 × 48 | E |

### Gesang stimmen: echte Stimmen, und der Ton folgt dem Regler (23. Dezember 2026, zweite Runde)

Ibo nach der ersten Runde: „Ich vertrau dir, das geht noch besser.“

Bis dahin war das Stimmen nur an künstlichem Gesang gemessen. Dort liegt jeder Ton ruhig. Echte Stimmen wackeln im Ton um
einen halben Halbton und mehr, schleifen an, sacken am Ende ab und liegen oft zwischen zwei Halbtönen. Diese Runde misst
darum an **sieben echten Aufnahmen**: Menschen mit unterschiedlich viel Übung, verschiedene Geräte, ohne Musik. Drei
davon liegen im Repo (`tools/quality/referenz/gesang`, aus der Sammlung vocadito, CC BY 4.0); zu einer gibt es die Noten,
wie zwei Musiker sie gehört haben. Dazu echte Sprache als Gegenprobe.

Was sich gezeigt hat, und was jetzt anders ist:

- **Die App hielt drei von sieben echten Sängern für Sprecher.** Dann stimmt sie nichts: Sie schneidet das Lied wie ein
  Sprechvideo. Sie suchte gehaltene Töne ohne Wackeln (höchstens 42 Cent in 100 ms, 160 ms lang); so ruhig singt kaum
  jemand. Jetzt zählt, was Gesang von Sprache trennt, auch wenn die Stimme wackelt: wie viel der Zeit mit Stimme in langen
  Stücken liegt (ab 350 ms; beim Sprechen reißt die Stimme alle paar Silben ab), und wie oft die Tonhöhe 190 ms lang auf
  einer flachen Geraden liegt (höchstens 250 Cent je Sekunde, mit 60 Cent Spielraum für Vibrato; beim Sprechen gleitet sie
  fast immer). Unter drei solchen Stellen ist es kein Lied (ein „Mmmh“, ein gedehntes „Ähm“).
- **Jeder siebte Ton bekam einen Schritt, den niemand gesungen hat.** Gemessen an den Tönen, die ein Musiker als einen Ton
  gehört hat: In 8 von 59 änderte sich die Korrektur um 40 Cent und mehr in einer Zehntelsekunde. Vier Ursachen, vier Regeln:
  - *Ein gesungener Ton, ein Ziel.* Liegt ein Ton zwischen zwei Halbtönen und wackelt, setzt zu tief an oder sackt am Ende
    ab, teilte ihn die Suche in zwei Töne, einen Halbton auseinander. Liegen die gesungenen Mitten zweier Nachbarn
    höchstens 55 Cent auseinander, ist es jetzt ein Ton.
  - *Im Zweifel bleibt der Abstand, wie gesungen.* Bei 55 bis 75 Cent und einem kurzen Teil (unter 200 ms) ist offen, ob es
    ein Ton ist oder zwei. Der längere Teil rückt auf sein Ziel, der kürzere geht denselben Weg mit; aus 65 Cent wird kein
    Halbtonschritt. (Der Effekt ab 100 % setzt weiter jeden Teil auf seinen Halbton; dort sind Schritte gewollt.)
  - *Ein Schleifer sagt nichts über die Mitte.* Ein kurzer Ton mit einem langen Schleifer am Ende bekam die Mitte des
    Schleifers als Ziel. Jetzt kommt die Mitte aus dem Kern des Tons, solange der Kern mindestens die Hälfte ausmacht.
  - *Wandern nur, wo die Stimme den Ton hält.* Die Korrektur holt langsames Wandern zurück zur Mitte. Bei einem langen
    Anschleifen schob sie mit, und am Ende schoss der Ton bis 40 Cent über sein Ziel hinaus. Ist die Stimme unterwegs (im
    Mittel über 190 ms mehr als 25 Cent in 100 ms, ab 45 Cent ganz), wandert jetzt nichts mit.
- **Ein Knack am Ende mancher Töne.** Gefunden beim Messen mit tiefer Stimme: Wo der Tonhöhenwandler am Ende eines Tons
  zum Original zurückblendet, sprang er hart um, wenn sein letztes Korn fast eine Periode vor dem Ende lag (etwa in jedem
  siebten Stück, das nach oben gestimmt wird; bis zu einem Sechstel des Pegels an der Stelle). Jetzt geht er stetig über.
- **Der Ton folgt dem Regler schon beim Ziehen.** Bisher änderten sich beim Ziehen Zahl und Bild, der Ton erst nach dem
  Loslassen. Jetzt stimmt die Vorschau die Stelle neu, während der Finger noch auf dem Regler liegt (im Raster von 5 %;
  dazwischen hört man keinen Unterschied), und hebt auf, was sie gestimmt hat (höchstens 9 Fassungen einer Stelle). Eine
  Stärke, die schon einmal dran war, ist sofort zu hören. Ruht der Regler, stimmt die Vorschau die Nachbarn vor (5 und 10 %
  darüber und darunter). Die gewählte Stärke ändert weiter erst das Loslassen.

| Nr. | Kriterium | Grenze | Quelle |
| --- | --- | --- | --- |
| I30 | Echter Gesang gilt als Gesang (drei Stimmen; ganz, in Ausschnitten von 8 s, mit Rauschen 15 dB unter der Stimme, Telefonklang, Hall, 0,84-fach langsamer) | jede Aufnahme ganz mindestens 0,65, jeder Ausschnitt und jede Variante mindestens 0,55 (als Gesang gilt eine Stimme ab 0,5, die Automatik wählt Gesang ab 0,55) | E |
| I31 | Sprache bleibt Sprache (zwei echte Stimmen, vier künstliche; ganz, in Ausschnitten von 8 s, mit Hall, langsamer) | ganz höchstens 0,2, Ausschnitte höchstens 0,3, Varianten höchstens 0,4 | E |
| I32 | Gegenprobe zur Erkennung: die Regel davor (derselbe Arbeiter aus `web/schnittplatz.html`) | hält mindestens zwei der drei Sänger für Sprecher | E |
| I33 | Das Stimmen erfindet keine Tonschritte (40 % und 75 %; drei echte Stimmen, eine mit den Noten zweier Musiker) | nirgends ändert sich die Korrektur schneller als die Stimme (50 Cent in 80 ms, wo die Stimme sich höchstens 30 bewegt); in keinem Ton, den ein Musiker als einen gehört hat, ändert sie sich um 40 Cent in 100 ms; danach liegen mindestens 80 % der Töne höchstens 25 Cent neben dem gehörten Ton (gesungen: höchstens 55 %), höchstens 6 weiter weg als gesungen | E |
| I34 | Gegenprobe: derselbe Arbeiter ohne „ein Ton, ein Ziel“, „im Zweifel bleibt der Abstand“ und „Wandern nur, wo die Stimme hält“ | bei 75 % mindestens 4 Bewegungen, die niemand gesungen hat, und mindestens 5 Töne mit Schritt | E |
| I35 | Das Stimmen schadet echten Stimmen nicht (75, 90, 100 %) | der Tonhöhenwandler trifft im Mittel auf 5 Cent, was er soll; 0 Klicks (Energie über 9 kHz mindestens 12 dB über jedem Block des Eingangs im Umkreis von 7,5 ms; eine tiefe echte Stimme hat je Periode einen Stoß in den Höhen, den der Wandler verschiebt); Pegel im Mittel ±0,3 dB (5 bis 95 %: −2,5 bis +1,5 dB); Perioden höchstens 0,01 ungleichmäßiger; Klangfarbe im Mittel höchstens 3 dB anders; die angezeigte Abweichung sinkt auf höchstens 35 %, 20 %, 10 % | E |
| I36 | Der Ton folgt dem Regler schon beim Ziehen | eine neue Stärke ist nach höchstens 8 s zu hören, ohne loszulassen (im Raster von 5 %); eine, die schon dran war, und ihre Nachbarn nach höchstens 0,3 s; quer über den Regler gewinnt der letzte Wert; es läuft weiter; das Projekt bleibt, wie es ist; höchstens 9 Fassungen im Vorrat | E |
| I37 | Ein echtes gesungenes Video (eine Stimme, 9 s, ohne Musik) im einfachen Weg | als Gesang erkannt und gestimmt; unter dem fertigen Video steht „Gesang gestimmt: …“; die Vorschau geht und spielt; bei 75 % sinkt die Abweichung mindestens auf die Hälfte | E |
| I38 | Musik unter einem gesungenen Video | eine Tonspur, mit 0,6 s Ausklang am Ende des Videos (kein schwarzes Bild, unter dem die Musik weiterläuft); in Schritt 2 steht sie weiter mit Haken da, und eine andere ersetzt sie | E, gefunden beim Gegenlesen am 1. Januar 2027 |

### Leichter Einstieg: für das erste Video (24. Dezember 2026)

Ibo: „Das Interface muss noch smoother und intuitiver sein für Leute, die das erste Mal Content erstellen.“ Dazu bin ich
den einfachen Weg Bildschirm für Bildschirm durchgegangen wie jemand, der noch nie ein Video gemacht hat, und habe sechs
Vorschläge gemacht. Ibo am 24. Dezember 2026: „Des soll schon alles mit eingebaut werden.“ Was jetzt anders ist:

- **Schritt 2 zeigt jeden Stil am eigenen Video.** Bisher standen dort vier gezeichnete Figuren mit Wörtern wie „Filmlook“
  und „sanfte Fahrten“; wer noch nie geschnitten hat, kann sich darunter nichts vorstellen. Jetzt steht oben ein Bild aus
  dem eigenen Video im gewählten Stil, darunter die vier Stile nebeneinander, wie man es von Filtern kennt. Jedes Bild
  kommt aus dem Video, hat die Farben des Stils (derselbe Weg wie im fertigen Video) und seine Untertitel, so groß und so
  hoch wie später (drei Wörter als Beispiel). Ein Tipp wechselt, die Vorschau folgt sofort, ein Satz darunter sagt in
  Alltagsworten, was der Stil tut. Die gezeichneten Figuren bleiben nur, bis das Bild da ist.
- **Der fertige Clip läuft von selbst los.** Bisher stand er still, und man musste erst den Knopf finden. Jetzt beginnt er
  einmal von selbst, mit Ton, sobald er fertig ist. Nur wenn die App zu sehen ist: Wird im Hintergrund fertig gerechnet,
  bleibt er still und läuft los, wenn man zurückkommt. Nach „Video sichern“ läuft er weiter (derselbe Spieler), und die
  Meldung „Video gesichert“, die dort die Überschrift verdeckte, entfällt: Knopf und Zeile sagen es schon.
- **Beim Warten ein Tipp fürs nächste Video** (nur beim Sprechvideo, alle neun Sekunden ein anderer; sechs Tipps wie „Sag im
  ersten Satz, worum es geht“). Die Zeile „Gerade“ sagt „Die Spracherkennung wird geladen, 12 %“ statt „Sprachmodell
  laden, 12 % von 261 MB“: Das klang nach Herunterladen, dabei liegt alles in der App.
- **Kürzer warten: Die App hört schon zu, während man den Stil aussucht.** Am längsten dauert das Zuhören, und der Stil
  spielt dafür keine Rolle. Sobald die Bilder der Stile da sind, beginnt es; „Los geht’s“ übernimmt, was schon gehört ist,
  statt neu anzufangen. Nicht bei Gesang (da schreibt niemand mit), nicht mit weniger als 4 GB Arbeitsspeicher, nicht bei
  verdeckter App. Andere Sprache: Es beginnt neu in dieser Sprache. Zurück zum Anfang, Video entfernt, Profi-Werkzeuge:
  Es hört auf. Es ist kein Vorgang, den jemand gestartet hat: keine Benachrichtigung, keine Frage nach der Erlaubnis dafür,
  kein Schritt im Verlauf („Rückgängig“ nach „Video entfernt“ holt weiter das Video zurück).
- **„Was soll anders sein?“ fragt in den Worten, die man dafür hat,** und beginnt mit dem, was am häufigsten stört: „Ein
  Wort ist falsch“, „Da fehlt etwas“, „Zu hell, zu dunkel, zu bunt“, „Das Geräusch beim Schnitt stört“, zuletzt „Hier wird
  gesungen“. Darunter steht klein, welches Werkzeug das ist und wie es steht („Bildbearbeitung: voll.“). Bisher standen
  dort nur die Namen der Werkzeuge, und die ganz unten.
- **Der Start ist ruhig:** zwei Knöpfe, „Video auswählen“ und „Jetzt filmen“, darunter klein „Beispiel ansehen“ und „Für
  Profis“. Das Bild darüber spielt einmal vor, was die App tut (seit dem Abend desselben Tages mit der Schnittkante, Z4;
  keine Schleife; ohne Bewegung, wenn das Handy so eingestellt ist).
- **Die Regie steht dort, wo man sie braucht:** vor dem Filmen („Jetzt filmen“ → „Beim Filmen Regie führen“) und als Tipp
  unter dem fertigen Clip, höchstens dreimal und nur, bis die Karte einmal offen war. An ist sie weiter (Ibos Entscheidung
  vom 15. Dezember 2026), ausschalten lässt sie sich auf der Karte (M2). Auf einem Gerät ohne Kamera bleibt der Weg zur
  Karte am Start.
- **„Jetzt filmen“** öffnet nach drei kurzen Filmtipps die Kamera-App des Handys; nach dem Haken steht die Aufnahme in
  Schritt 2, ohne weiteren Tipp. **Schnittplatz bekommt dafür kein Kamera-Recht:** Es legt in der Galerie einen leeren
  Eintrag an, wie ihn die Kamera auch anlegt (DCIM/Camera), gibt nur diesen einen zum Beschreiben frei und liest ihn danach
  (`Aufnahme.java`). Die Aufnahme liegt also immer auch in der Galerie. Solange die Kamera offen ist, darf Android die App
  beenden (knapper Speicher); dann bietet der Start sie an: „Deine Aufnahme von 17:05“. Dasselbe, wenn jemand
  nach dem Aufnehmen Zurück statt des Hakens tippt. Nach einem Tag oder einer neuen Aufnahme verschwindet das Angebot, das
  Video bleibt in der Galerie.

| Nr. | Kriterium | Grenze | Quelle |
| --- | --- | --- | --- |
| E9 | Schritt 2 zeigt jeden Stil am eigenen Video | vier Bilder aus dem Video (keine gezeichnete Figur mehr) in höchstens 10 s nach dem Laden, jedes mit Inhalt, je zwei verschieden; die große Vorschau zeigt den gewählten Stil und folgt einem Tipp in höchstens 1 s, der Satz darunter wechselt mit; „Los geht’s“ bleibt ohne Rollen zu sehen (412 × 915) | E |
| E10 | Der fertige Clip läuft von selbst los | in höchstens 6 s, der Knopf heißt dann „Anhalten“; verdeckt bleibt er still und beginnt, sobald die Seite wieder zu sehen ist; nach „Clip sichern“ derselbe Spieler, kein Rücksprung; keine Meldung über der Überschrift | E |
| E11 | Beim Warten ein Tipp fürs nächste Video | steht da und wechselt nach rund neun Sekunden; die Zeile „Gerade“ nennt weder „Sprachmodell“ noch Megabyte; keine Fachwörter (E3) | E |
| E12 | „Ändern“ beginnt mit dem, was am häufigsten gebraucht wird, in Alltagsworten. Seit 3.0 (AE1): fünf Bereiche statt einer Liste | Reihenfolge der Bereiche: Schnitt, Text, Bild, Ton, Mehr; zuerst ist der Schnitt als Text offen; „Für Profis“ steht als Letztes unter „Mehr“; kein Satz ist abgeschnitten; je Bereich höchstens vier Dinge und höchstens 8 Bedienelemente (E2). Bis 2.0 war es eine Liste: „Ein Wort ist falsch“, „Da fehlt etwas“, „Zu hell, zu dunkel, zu bunt“, „Das Geräusch beim Schnitt stört“, „Etwas anderes“ | E |
| E13 | „Jetzt filmen“ | drei Filmtipps und der Weg zur Regie-Karte; „Kamera öffnen“ öffnet die Kamera-App; die Aufnahme steht ohne weiteren Tipp in Schritt 2 und genau einmal in der Galerie (DCIM/Camera, Name wie vom Handy); Kamera ohne Aufnahme geschlossen: zurück bei den Tipps, keine Meldung, kein leerer Eintrag; App beim Filmen beendet oder Zurück statt des Hakens: Der Start bietet die Aufnahme an; kein Recht auf Kamera, Mikrofon oder Speicher. Gemessen auf einem Android-Emulator mit dessen Kamera-App | E |
| E14 | Der Start ist ruhig, die Regie steht vor dem Filmen | beim ersten Öffnen genau zwei Knöpfe und zwei kleine Wege darunter, alles ohne Rollen zu sehen (412 × 915); unter dem ersten fertigen Clip der Tipp zur Regie, er öffnet die Karte und ist danach weg, der Clip steht unverändert da | E |
| E15 | Vorhören: Die App hört schon zu, während man den Stil aussucht | „Los geht’s“ übernimmt denselben Lauf, der Fortschritt beginnt weiter vorn; Wörter und Zeiten wie ohne Vorhören; andere Sprache: neu in dieser Sprache; zurück zum Anfang: Schluss in höchstens 30 s, nichts bleibt; keine Benachrichtigung, keine Meldung, kein Schritt im Verlauf | E |
| E16 | Ein schneller Doppeltipp gilt einmal | wechselt der erste Tipp den Bildschirm, zählt ein zweiter an derselben Stelle in den nächsten 0,45 s nicht: „Los geht’s“ trifft nicht „Abbrechen“, „Beispiel ansehen“ nicht „Los geht’s“ | E, gefunden in der Handprobe am 1. Januar 2027 (sechs von sechs Doppeltipps) |

### Mattes Glas über dem eigenen Bild (24. Dezember 2026, abends)

Ibo schickte zwei Vorlagen, zehn Tipps für bessere Oberflächen und achtzehn Regeln, damit eine App nicht nach KI aussieht, und
schrieb dazu: „Take those ui beispiele and mix it with frosted glas interface und such das passende ui dafür aus.“ Daraus ist
der einfache Weg neu entstanden:

- **Dein Video ist die Oberfläche.** Jeder Bildschirm hat zwei Lagen. Hinten steht dein eigenes Bild, so breit wie das Handy
  und bis hinter Uhr und Akku; davor schwebt unten, wo der Daumen ist, eine Scheibe aus mattem Glas mit der Bedienung. Solange
  es noch kein eigenes Bild gibt, steht dort die Figur aus dem Beispiel (`web/app/startbild.svg`).
- **Man sieht, dass es Glas ist** (25. Dezember 2026, morgens). Am Abend davor lag das Blatt noch fest am unteren Rand und war
  so dunkel, dass es eher wie eine Tafel wirkte. Jetzt schwebt es, links, rechts und unten mit demselben Abstand, an der
  Kante fängt sich das Licht, und es lässt mehr vom Bild durch. Unter der Scheibe läuft das Video weich ins Dunkle aus, weil ein
  Hochkantvideo kürzer ist als der Bildschirm eines Handys. Ecken und Knöpfe haben denselben Mittelpunkt (32 = 16 Abstand + 16).
- **Das Glas ist gerechnet, nicht gefiltert** (`web/app/mattscheibe.js`). Der übliche Weg (`backdrop-filter`) zeichnet bei jedem
  Bildwechsel alles hinter dem Glas neu weich, und wie hell es dahinter wird, weiß vorher niemand. Hier gibt es eine kleine
  Fassung des Bilds, 54 Punkte breit, einmal weichgezeichnet; jede Glasfläche zeigt genau das Stück, vor dem sie liegt. Weil
  das Bild gemessen ist, tönt sich das Glas selbst: Die Farben dahinter bleiben zu sehen, die Schrift bleibt lesbar (Z2).
- **Eine Signatur: die Schnittkante.** Die eine Schräge aus dem Zeichen der App (zwei Filmstreifen, 6 zu 24) wechselt den Stil,
  zeigt am Start einmal vorher und nachher und wandert beim Rechnen mit dem Fortschritt. Sonst bewegt sich nichts von selbst.
- **Gelb ist selten:** der eine wichtige Knopf, die Auswahl, der Fortschritt. Alles andere ist Weiß in drei Stärken auf Glas.
- **Beim Rechnen siehst du deinen Clip entstehen:** links der Kante fertig, rechts, wie er aus der Kamera kam. Was die App
  gerade hört, steht schon als Untertitel im gewählten Stil auf dem Bild, danach laufen dort die fertigen Bilder.
- **Fertig heißt: Der Clip füllt den Bildschirm.** Sichern, Teilen und Ändern liegen in einer Reihe (der Knopf hieß bisher
  „Etwas ändern“); solange der Clip läuft, liegt nichts über ihm. „Für Profis“ steht am Start und als letzte Zeile unter
  „Ändern“ („Etwas anderes“), nicht mehr unter jedem Clip.

- **Die Profi-Werkzeuge tragen dasselbe Glas** (25. Dezember 2026, mittags). In 2.0.113 sahen sie noch aus wie früher, und wer dort zuletzt
  war, startete dort und sah vom neuen Aussehen nichts (Ibo: „Wo ist das ganze UI?“). Nach dem Update beginnt die App deshalb einmal
  im einfachen Weg.

Was aus den Vorlagen geworden ist: Bestätigen mit einem Puls („Gesichert“), dasselbe Element wächst (das Blatt wird höher oder
niedriger, statt neu zu erscheinen), Zeichen gehen unscharf ineinander über (Abspielen und Anhalten), Gummiband am Ende (Wischen
über das Bild), Enthüllen mit einer Maske (Schnittkante), die Bühne gehört einem (Bild hinten, Bedienung vorn), große Ziele am
Daumen, wenige Möglichkeiten je Bildschirm, Antwort in unter 400 ms. Und aus der zweiten: Schrift links, ein Satz Zeichen mit
gleicher Strichstärke, eigene Bilder statt Platzhalter, Farbe zuletzt, Titel in einer Zeile, kurze Beschriftungen, gleiche
Abstände, keine Linien, keine Verläufe, eine Kartenart, derselbe Zuschnitt für kleine Bilder, lange Namen in zwei Zeilen,
Statusleiste, Tastatur, Einstellungen in Gruppen, Zeitangaben, wie man sie sagt, spürbares Drücken.

| Nr. | Kriterium | Grenze | Quelle |
| --- | --- | --- | --- |
| Z1 | Ein Bild, eine Scheibe: auf jedem Bildschirm des einfachen Wegs | hinten ein Bild bis an den oberen Rand, davor genau eine Scheibe, links, rechts und unten 10 Punkte vom Rand (über der Knopfleiste des Handys); der gelbe Knopf steht in der Scheibe und ist ohne Rollen ganz zu sehen; Schritt 2 passt auch bei 360 × 640 und 412 × 805 ohne Rollen | E |
| Z2 | Lesbar über jedem Bild: Schriftfarbe gegen die hellste Stelle des Glases hinter dem Text, mit Karte oder Knopf dazwischen | mindestens 4,5 : 1 auf jedem Bildschirm, auch vor einem weißen, schwarzen, roten, grünen, blauen, gelben, türkisen, pinken und einem gestreiften Bild | N: WCAG 2.2, 1.4.3 |
| Z3 | Ein Tipp wirkt sofort | Auswahl, Satz und Bild nach höchstens 100 ms umgestellt; ein neuer Bildschirm steht nach höchstens 400 ms | E, nach Doherty (400 ms) |
| Z4 | Die Schnittkante | Linie und Bild im selben Takt (höchstens 1 px auseinander), Schräge 6 zu 24, danach nichts übrig; Wischen über das Bild wechselt den Stil, ein kurzer Zug springt zurück, am Ende höchstens 54 px Gummiband; der erste Start zeigt einmal vorher und nachher; bei „Bewegung reduzieren“ keine Bewegung (F1) | E |
| Z5 | Beim Rechnen entsteht das Bild | links der Linie das fertige, rechts das rohe Bild, die Linie wandert mit dem Fortschritt; gehörte Wörter als Untertitel im gewählten Stil, mit den Berichtigungen aus K5, dazu als Text für Bildschirmleser | E |
| Z6 | Regeln gegen das Beliebige: auf jedem Bildschirm des einfachen Wegs | 0 Verläufe, 0 Linien, eine Kartenart, jedes Zeichen 1,8 Punkte stark, Titel in einer Zeile, Schrift links (Knöpfe ausgenommen) | E, nach Ibos Vorlage |
| Z7 | Zeitangaben, wie man sie sagt | „heute“, „gestern“, der Wochentag (bis vor sechs Tagen), davor „17. Dezember“, mit Uhrzeit | E, nach Ibos Vorlage |
| Z8 | Ränder und Tastatur | das Bild reicht bis hinter Statusleiste und Knopfleiste, kein Knopf liegt darunter; Uhr und Akku sind über einem hellen Bild dunkel; mit offener Tastatur bleibt das Textfeld zu sehen; in den Profi-Werkzeugen hält die App selbst Abstand | E |
| Z9 | Der fertige Clip | mindestens 70 % seiner Höhe frei zu sehen; solange er läuft, liegt nichts darüber, ein Tipp auf das Bild hält ihn an und holt alles zurück; „Gesichert“ schlägt einmal wie ein Puls, das Gelb wandert zu „Teilen“ | E |

### Aus langen Videos kurze Clips (25. Dezember 2026)

Ibo: „Was wir unbedingt noch in der Hauptversion brauchen, ist ein Clipping-Tool, mit dem wir ganz lange Videos in kurze Clips
schneiden können.“ Wer ein Video ab drei Minuten auswählt, wird gefragt, ob Clips daraus werden sollen (`web/app/clips.js`):

- **Geladen wird das lange Video nie.** Die App liest nur sein Verzeichnis und hört den Ton Stück für Stück durch. Behalten
  werden Wörter und Lautstärke, sonst nichts.
- **Durchhören mit Vosk, schreiben mit Whisper.** Vosk ist schnell und für die Suche genau genug; dafür liegt jetzt auch sein
  großes Sprachmodell in der App (29 MB, gepackt rund 20). Die Untertitel eines Clips schreibt weiter Whisper. In anderen
  Sprachen als Deutsch zählen nur Pausen und Stimme.
- **Vorgeschlagen werden Stellen, die für sich stehen:** Anfang nach einer Pause, Ende vor einer, am besten mit einer Frage oder
  einer starken Aussage zu Beginn, bei einem Thema, ohne langes Schweigen. Das sind feste Regeln; ob eine Stelle wirklich gut
  ist, entscheidet, wer sie ansieht. Anfang und Ende lassen sich satzweise schieben, eigene Stellen dazunehmen.
- **Aus der Stelle wird ein eigenes kurzes Video,** ohne neu zu rechnen: ein neues Verzeichnis vor dem alten Stück Datei. Ab da geht
  alles den gewohnten Weg, ein Clip nach dem anderen, und jeder liegt am Ende von selbst in der Galerie.
- **Der Ausschnitt folgt dem, der spricht** (`web/app/blick.js`). Von einem Querformat ist hochkant nur ein knappes Drittel zu
  sehen. Ein kleines Netz (1,2 MB, `web/app/gesicht.onnx`) sucht dreimal je Sekunde die Gesichter; sind mehrere da, zählt, wessen
  Mund sich bewegt. Gewechselt wird hart, wie zwischen zwei Kameras, höchstens alle zwei Sekunden und mit jedem Schnitt der
  Aufnahme. Geht jemand umher, zieht der Ausschnitt mit. Ohne Gesicht (Folien, Bildschirm) bleibt das ganze Bild mit weichem Rand.
  Das gilt für jedes Video im Querformat ab 720 Zeilen, nicht nur für Clips. Wer den Ausschnitt in den Werkzeugen für Profis
  verschiebt, behält seinen festen. Es werden Gesichter gefunden, keine Personen erkannt, und gespeichert wird nur, wohin der
  Ausschnitt zeigt.

| Nr. | Kriterium | Grenze | Quelle |
| --- | --- | --- | --- |
| V1 | Ein langes Video (ab 3 Minuten) auswählen | Frage „Kurze Clips daraus?“ nach höchstens 5 s, ohne das Video zu laden; kürzere Videos wie bisher | E |
| V2 | Die Vorschläge | an einem Video mit vier guten Stellen zwischen belanglosem Gerede sind die ersten drei gute Stellen | E |
| V3 | Länge | kein Vorschlag länger als gewählt (30, 60 oder 90 s) | E |
| V4 | Durchhören | läuft als Vorgang mit Benachrichtigung, auch im Hintergrund, und lässt sich abbrechen | E |
| V5 | Aussuchen | ein Tipp spielt die Stelle ab; Anfang und Ende satzweise verschiebbar; eigene Stelle möglich | E |
| V6 | Mehrere Clips in einem Rutsch | jeder 1080 × 1920, geschnitten, mit Untertiteln; ein Fehler bei einem hält die anderen nicht auf | E |
| V7 | Galerie | jeder Clip liegt danach mit eigenem Namen darin | E |
| V8 | Danach | jeder Clip lässt sich öffnen, ändern und teilen, ohne ihn neu zu rechnen | E |
| V9 | Zwei Personen im Querformat | zu sehen ist, wer spricht: an jeder geprüften Stelle des fertigen Videos (12 bis 85 % jedes Satzes) | E |
| V10 | Jemand geht umher | der Kopf bleibt im mittleren Drittel | E |
| V11 | Kein Gesicht, Schnitt in der Aufnahme | ganzes Bild, solange keins da ist; gewechselt wird höchstens 0,3 s neben dem Schnitt | E |

### Fassung 3.0: Ändern, Rückfragen der Regie, Gestaltung, Zeichen (31. Dezember 2026)

Ibo: „Wir brauchen im einfachen Bearbeitungsmodus, wenn das Video fertig bearbeitet ist, noch viel mehr Änderungsmöglichkeiten
für Leute, die sich nicht mit Schnitt auskennen. Sprich, viel deutlicher machen, wenn die Regie etwas nicht verstanden hat und
dann das bestätigen oder nicht bestätigen lassen, dass das dann gecuttet wird oder nicht. Zudem das ganze UI, ich habe dir ein
paar Vorlagen gegeben, da hast du noch nicht die Qualität getroffen, die wir haben wollten. Zudem sollst du auch mal bitte das
Logo auch dementsprechend anpassen. Und ich möchte von dir jetzt eine 3.0 Version.“ Daraus sind vier Dinge geworden:

- **„Ändern“ zeigt das Video.** Oben steht das ganze Bild des Videos, darunter fünf Bereiche in Alltagsworten: Schnitt, Text,
  Bild, Ton, Mehr. Jede Änderung ist sofort im Bild zu sehen, nicht erst nach „Übernehmen“. Vorher war „Ändern“ eine Liste mit
  Unterseiten, und was man wählte, sah man erst im neu gerechneten Video.
- **Schneiden wie in einem Text.** Der Bereich Schnitt zeigt das Video als Text, Satz für Satz, in der Reihenfolge der
  Aufnahme. Ein Tipp auf einen Satz spielt ihn. „Raus“ nimmt ihn aus dem Video, „Rein“ holt ihn wieder. Was die App
  herausgeschnitten hat, steht durchgestrichen an seinem Platz, mit dem Grund (Pause, Versprecher, Füllwort, Ansage an die
  Regie, auf deine Ansage), und lässt sich genauso zurückholen. Mit einem Satz geht auch die Stille um ihn herum, sonst bliebe
  an der Stelle eine Pause aus zwei Pausen stehen.
- **Die Regie fragt nach.** Hat die App eine Ansage nicht sicher verstanden, steht das unter dem fertigen Clip als Erstes, und
  zwar als der gelbe Knopf: „Die Regie hat eine Frage“. „Clip sichern“ ist solange grau (es geht trotzdem). Jede Frage steht für sich: was die App gehört hat (wörtlich), was sie damit gemacht
  hat, und die Stelle spielt vor. Dann entscheidet man: drin lassen oder rausschneiden. Bis zur Antwort gilt das Sichere. Ein
  Satz, der eine Ansage sein könnte, bleibt im Video; eine Ansage, die sie nicht verstanden hat, ist heraus, und sonst ist
  nichts geändert. Die Regie selbst kann nicht mehr als vorher (Entscheidung vom 13. Dezember 2026); neu ist nur, dass sie
  fragt (`R.fragen` in `web/app/regie.js`, jede Ansage trägt jetzt ihre Stelle in der Aufnahme).
- **Was man wählt, bleibt.** Herausgenommene und zurückgeholte Sätze, Antworten an die Regie, Platz der Untertitel, Ausschnitt,
  Überschrift und Rauschen gelten auch dann weiter, wenn die Automatik neu rechnet (anderer Stil, mehr oder weniger
  rausschneiden). Gemerkt wird je Video, für die letzten zwölf.
- **Gestaltung nach den beiden Vorlagen**, diesmal Regel für Regel (GS1 bis GS27, Tabelle unten). Was sich gegenüber 2.0
  sichtbar ändert: Das Glas ist ruhiger und nimmt weniger Farbe aus dem Bild an (Sättigung 1,12 statt 1,5, weicher gezeichnet);
  Ecken haben nur noch vier Maße (32 das Blatt, 16 Karten und Knöpfe, 12 kleine Flächen, rund), Abstände eins von 8, 16, 24;
  jeder Knopf zeigt, dass er gedrückt ist, auch ohne Bewegung; jede Liste gibt an ihrem Ende dem Finger nach; ein neuer Bereich
  deckt sich von oben auf, statt zu erscheinen.
- **Das Zeichen der App** passt zum Glas (`tools/logo.py`, eine Quelle für alle Größen): zwei Stücke Film, an der Schräge des
  Schnitts (6 zu 24) getrennt und gegeneinander versetzt, das linke aus mattem weißem Glas, das rechte gelb. Kein Buchstabe.

**Ändern**

| Nr. | Kriterium | Grenze | Quelle |
| --- | --- | --- | --- |
| AE1 | Fünf Bereiche: Schnitt, Text, Bild, Ton, Mehr | zuerst ist der Schnitt offen; in jedem Bereich höchstens vier Dinge, jedes mit einer Überschrift in Alltagsworten; E2, E3 und E6 gelten in jedem Bereich | E |
| AE2 | Das Bild zeigt jede Änderung | oben steht das ganze Bild des Videos, nichts davon hinter dem Blatt, mindestens 96 Punkte breit; eine Änderung ist nach höchstens 400 ms im Bild (GS27) | E |
| AE3 | Schnitt als Text | jedes gesprochene Wort steht da, in der Reihenfolge der Aufnahme; was im Video ist, als Satz mit seiner Zeit im fertigen Video und „Raus“; was heraus ist, durchgestrichen mit dem Grund und „Rein“ (eine Ansage an die Regie ohne Knopf: Sie steuert man unter „Deine Ansagen“) | E |
| AE4 | Anhören | ein Tipp auf einen Satz spielt genau diese Stelle der Aufnahme (Beginn höchstens 0,25 s vor dem ersten Wort, Ende höchstens 0,45 s nach dem letzten) und markiert die Zeile; ein zweiter Tipp hält an | E |
| AE5 | „Raus“ und „Rein“ | die Zeile ist nach höchstens 400 ms durchgestrichen, das Video um den Satz kürzer, oben steht die neue Länge; zwischen dem Satz davor und dem danach bleibt eine Atempause von 0,2 bis 0,45 s, eine stille Strecke über 1,5 s bleibt unberührt; „Rein“ stellt die Länge auf 0,02 s genau wieder her; der letzte Satz bleibt (im Video und in jedem einzelnen der Videos), die App sagt es | E |
| AE6 | Zurückholen, was die App herausgeschnitten hat | jede Stelle einzeln; was man selbst herausnimmt, steht als „Von dir rausgenommen“ da | E |
| AE7 | Untertitel | Größe (Aus, Normal, Groß) und Platz (Oben, Mitte, Unten) gelten sofort | E |
| AE8 | Überschrift | ein Feld; der Text steht sofort im Bild; stehen die Untertitel oben, rückt die Überschrift darunter; die Automatik überschreibt sie nicht, auch ein geleertes Feld bleibt leer; die Überschrift der Automatik geht mit dem Satz, aus dem sie stammt, und kommt mit ihm zurück | E |
| AE9 | Ausschnitt | Normal, Näher (1,16-fach), Ganz nah (1,34-fach), oben verankert (Höhe höchstens 0,42), damit der Kopf im Bild bleibt | E |
| AE10 | Format | Hochkant 1080 × 1920, Beitrag 1080 × 1350, Quadrat 1080 × 1080, Quer 1920 × 1080; das Bild oben nimmt die Form an und bleibt ganz über dem Blatt | E |
| AE11 | Ton | Musik dazu, leiser, lauter, weg; Rauschen entfernen (Aus, Normal, Stark); Geräusch am Schnitt (Q6); bei Gesang „Gesang stimmen“ | E |
| AE12 | Was man wählt, bleibt | nach neuem Rechnen mit anderem Stil: herausgenommene und zurückgeholte Sätze, Antworten an die Regie, Platz der Untertitel, Ausschnitt, Überschrift und Rauschen wie gewählt; je Video gemerkt (auch nach dem Schließen der App) | E |
| AE13 | Verwerfen | „Zurück“ stellt den Stand von vorher her; ist etwas geändert, fragt die App erst („Änderungen verwerfen?“), sonst nicht | E |
| AE14 | Bedienung der neuen Bildschirme | E2, E3, E6, Z1, Z2 und Z6 in jedem der fünf Bereiche; mit offener Tastatur bleiben das Feld der Überschrift und der Knopf darunter zu sehen; der Inhalt des Blatts steht genau in seinem Glas; Handy quer: links das Bild, rechts daneben die Werkzeuge | E |
| AE15 | Getippt ist getippt | eine berichtigte Zeile gilt auch ohne den Haken (N3) | E |
| AE16 | Mehr Wörter in einer Zeile, durch die ein Schnitt geht | alle stehen im Video, das Herausgeschnittene dazwischen bleibt erhalten | E |
| AE17 | „Raus“, „Übernehmen“, später „Rein“ | ein Tipp, und das Video ist auf 0,03 s so lang wie vorher; unter dem Clip steht die Länge der fertigen Datei und was man selbst herausgenommen hat, nie „Es musste nichts raus“ | E |
| AE18 | Was die App herausgeschnitten hat und man zurückholt | bleibt eine eigene Zeile; „Raus“ nimmt nur sie wieder weg | E |
| AE19 | Beim neuen Rechnen abgebrochen | ist schon etwas am Video geändert, bleibt die ganze Wahl, und „Neu berechnen“ holt alles nach; war nur ein anderer Stil gewählt, gilt der alte Clip mit der alten Wahl weiter. War die Automatik schon fertig, schreibt „Neu berechnen“ nur noch die Datei. Was man in den Werkzeugen für Profis von Hand ändert, fasst der einfache Weg nicht mehr an | E, gefunden beim Gegenlesen am 1. Januar 2027 |

**Die Regie fragt nach**

| Nr. | Kriterium | Grenze | Quelle |
| --- | --- | --- | --- |
| RF1 | Die Frage ist nicht zu übersehen | gibt es eine Ansage, die die App nicht sicher verstanden hat (vielleicht eine Ansage, nicht verstanden, nur halb verstanden, kann sie noch nicht), steht unter dem fertigen Clip als Erstes „Die Regie hat eine Frage“ (oder „zwei Fragen“ …). Die Karte ist dort der eine gelbe Knopf; „Clip sichern“ und „Teilen“ gehen weiter, sind aber grau, bis alles beantwortet ist. Dieselbe Karte steht, gelb umrandet, im Bereich Schnitt. Bis zur Antwort gilt das Sichere | E, nach Ibos Vorgabe |
| RF2 | Jede Frage für sich | der Bildschirm zeigt, was die App gehört hat (wörtlich), was sie damit gemacht hat, und „Frage 1 von 3“; die Stelle spielt einmal von selbst (0,6 s davor, 0,5 s danach) und auf einen Tipp noch einmal; läuft sie, liegt kein Knopf über dem Gesicht | E |
| RF3 | „War das eine Ansage?“ | „Rausschneiden“: Der Satz gilt als Ansage und wird ausgeführt. „Drin lassen“: Er bleibt im Video | E, nach Ibos Vorgabe |
| RF4 | „Nicht verstanden“, „Nur halb verstanden“ | „Raus lassen“ oder „Zurück ins Video“; „Passt so“ oder „Nicht umsetzen“; dazu „Selbst schneiden“: Der Schnitt als Text geht an dieser Stelle auf | E |
| RF5 | Neu gerechnet wird nur, wenn sich etwas ändert | nach der letzten Antwort einmal, wenn eine Antwort das Video ändert; „Drin lassen“, „Raus lassen“, „Passt so“ und „Verstanden“ ändern nichts und kosten keine Wartezeit | E |
| RF6 | Nicht zweimal fragen | was beantwortet ist, fragt die App nicht noch einmal, auch nach neuem Rechnen und nach dem Schließen der App; unter „Deine Ansagen“ lässt sich jede Ansage weiter an- und ausschalten | E |
| RF7 | Bedienung | E2, E3, E6, Z1, Z2 und Z6 auf der Karte und auf dem Bildschirm der Frage | E |

**Gestaltung nach den Vorlagen.** Achtzehn Regeln aus der einen Vorlage („damit die App nicht nach KI aussieht“), neun aus der
anderen („Design tips for better UI/UX“; der zehnte Punkt dort ist kein Tipp). „gemessen“ heißt: Eine Prüfung im Messlauf
schlägt fehl, wenn die Regel verletzt ist. „am Bild“ heißt: an Bildschirmfotos geprüft, nicht gemessen.

| Nr. | Regel der Vorlage | So ist sie umgesetzt | Geprüft |
| --- | --- | --- | --- |
| GS1 | Schrift links | Text steht linksbündig; mittig nur Knöpfe und die fünf Reiter | gemessen (Z6) |
| GS2 | Ein Satz Zeichen | alle Zeichen im selben Raster, Strich 1,8 Punkte, runde Enden; „Helligkeit“ ist jetzt ein Umriss wie die anderen | gemessen (Z6) |
| GS3 | Echte Namen und Bilder | überall das eigene Video und die eigenen Sätze: als Bild hinter dem Glas, als Vorschau, im Schnitt als Text; kein Platzhalter | gemessen (AE2, AE3) |
| GS4 | Farbe kommt zuletzt | Weiß in drei Stärken auf Glas; Gelb nur für den Fortschritt und den einen Knopf, der als Nächstes dran ist (hat die Regie Fragen, ist das ihre Karte) | gemessen (E2: höchstens ein gelber Knopf) |
| GS5 | Titel in einer Zeile | jeder Titel passt in eine Zeile | gemessen (Z6) |
| GS6 | Kurze Beschriftungen | ein Knopf trägt höchstens 18 Zeichen, ein Reiter ein Wort | gemessen (`aendern.mjs`) |
| GS7 | Gleiche Abstände | im Blatt nur 8, 16 und 24 Punkte (ein Hinweis steht 2 unter seiner Überschrift); Rand des Blatts 16 | gemessen (`aendern.mjs`) |
| GS8 | Weniger Linien | keine Trennlinien; getrennt wird durch Abstand und Fläche | gemessen (Z6) |
| GS9 | Namen brechen um | lange Namen und Sätze stehen in bis zu vier Zeilen, statt abgeschnitten zu werden | am Bild |
| GS10 | Keine Verläufe | keine Fläche mit Verlauf; das Glas ist ein gerechnetes Bild, kein Verlauf | gemessen (Z6) |
| GS11 | Eine Kartenart | eine Ecke (16), eine Fläche | gemessen (Z6) |
| GS12 | Derselbe Zuschnitt | kleine Bilder haben je Bildschirm einen Zuschnitt (Stile 4 : 3, Clips 9 : 16) | am Bild |
| GS13 | Statusleiste | das Bild reicht bis hinter Uhr und Akku; über hellem Bild sind sie dunkel | gemessen (Z8) |
| GS14 | Tastatur | mit offener Tastatur bleibt das Textfeld zu sehen | gemessen (Z8, AE14) |
| GS15 | Einstellungen in Gruppen | fünf Bereiche, in jedem Gruppen mit Überschrift | gemessen (AE1) |
| GS16 | Zeitangaben, wie man sie sagt | „heute“, „gestern“, der Wochentag, „17. Dezember“ | gemessen (Z7) |
| GS17 | Druckzustand | jeder Knopf wird heller, solange der Finger darauf liegt (und ein wenig kleiner, wenn Bewegung erlaubt ist) | gemessen (`aendern.mjs`) |
| GS18 | Echtes App-Zeichen | zwei Filmstücke am Schnitt, kein Buchstabe; alle Größen aus `tools/logo.py` | gemessen (`tools/logo.py --pruefen`) |
| GS19 | Puls zum Bestätigen | „Gesichert“, eine beantwortete Frage, „Raus“ und „Rein“ schlagen einmal | gemessen für „Gesichert“ (Z9), sonst am Bild |
| GS20 | Dasselbe Element wächst | das Blatt wird höher oder niedriger, wenn der Bereich wechselt; es erscheint nicht neu | am Bild |
| GS21 | Zeichen gehen ineinander über | Abspielen und Anhalten, unscharf überblendet | am Bild |
| GS22 | Gummiband am Ende | jede Liste gibt am Anfang und am Ende dem Finger nach, höchstens 64 Punkte, und federt zurück; beim Wischen über das Bild wie bisher (Z4) | gemessen (`aendern.mjs`, Z4) |
| GS23 | Enthüllen mit Maske | die Schnittkante (Z4, Z5); ein neuer Bereich deckt sich von oben auf | gemessen für die Kante (Z4), sonst am Bild |
| GS24 | Die Bühne gehört einem | beim Ändern oben das Video, alles andere im Blatt; spielt ein Satz, treten die anderen zurück | am Bild |
| GS25 | Große Ziele am Daumen (Fitts) | der Hauptknopf steht unten, über die ganze Breite, 56 Punkte hoch; nach dem Sichern wird „Teilen“ der große Knopf; jede Tippfläche mindestens 48 × 48 | gemessen (E6, Z1) |
| GS26 | Wenige Möglichkeiten (Hick) | höchstens acht Bedienelemente je Bildschirm, höchstens vier Dinge je Bereich | gemessen (E2, AE1) |
| GS27 | Antwort unter 400 ms (Doherty) | Auswahl, Bild und Zeile folgen dem Tipp nach höchstens 400 ms; auf einem langsamen Handy rechnet die Vorschau dafür kleiner | gemessen (Z3, AE2, AE5) |

### Ungewöhnliche Videos vom Handy (19. Dezember 2026)

Teil der Härtungsrunde: Videos, wie Handys und Messenger sie liefern, durch den einfachen Weg. Eine abgeschnittene Datei
(Übertragung abgebrochen, die ersten 60 KB von 205) gab vorher ein Video von 1,1 s mit „Zwei Pausen raus.“: Die App nahm
die Länge aus dem Kopf der Datei (10 s), das Lesen des Tons brach nach 1,6 s ab. Jetzt nimmt sie nur die vollständig
lesbaren Bilder und Töne. Eine Tondatei statt eines Videos blieb als Musik liegen, auch für das nächste Video. Die
Endkontrolle meldete bei feinen Mustern „Bild weicht von der Vorlage ab“, obwohl das Bild stimmte: Sie verkleinerte
Probebild und fertiges Bild grob auf 24 × 24 Punkte (bei einem kurzen Testbild 11 bis 15 von 255 im Mittel, Grenze 14);
jetzt mit glatter Verkleinerung (9 bis 10).

| Nr. | Kriterium | Grenze | Quelle |
| --- | --- | --- | --- |
| J1 | Gelesen wie gefilmt: gedreht (Drehung nur im Kopf der Datei), quer 16:9, 60 Bilder/s, wechselnde Bildrate, Ton mono mit 44,1 kHz, Bildschirmaufnahme 1080 × 2400, 4K hochkant, 0,8 s kurz, ohne Ton | Größe und Drehung genau, Länge und Ton höchstens 0,15 s daneben (wechselnde Bildrate 0,25 s), keine Meldung | E |
| J2 | Gedreht: Das fertige Video steht richtig herum | der rote Streifen oben im Bild ist oben, Endkontrolle ohne Fehler | E |
| J3 | Quer: fertig im Hochformat | 1080 × 1920, Endkontrolle ohne Fehler | E |
| J4 | Ohne Ton: fertig | „Es musste nichts raus.“, keine Meldung über fehlenden Ton | E |
| J5 | Abgeschnittene Datei: der lesbare Teil zählt (Index vorn, wie Messenger Videos weitergeben); abgebrochen vor dem Index (Index am Ende, wie Kameras schreiben): nichts lesbar | Länge höchstens 0,25 s neben dem lesbaren Teil, Ton bis ans Ende, eine Meldung sagt es; ohne Index eine klare Meldung mit „Anderes Video wählen“, kein Hänger; eigener Bildschirm „Das Video geht nicht auf“ ohne „Los geht’s“, und „Weitermachen“ am Start führt zum Video von vorher | E |
| J6 | Tondatei oder Bild statt Video | der Bildschirm sagt, was es ist; das nächste Video beginnt ohne sie, auch nach einem Neustart der App | E |
| J7 | Ein Video, das dieses Gerät nicht lesen kann (hier HEVC, in der App am Handy meist lesbar) | klare Meldung mit „Anderes Video wählen“, kein Hänger | E |
| J8 | Gesang über den einfachen Weg | als Gesang erkannt, gestimmt, fertig ohne Fehler | E |

### Am Handy

| Nr. | Kriterium | Grenze | Herkunft |
| --- | --- | --- | --- |
| H1 | Selbsttest (Zahnrad → Selbsttest) | alle Punkte bestanden | E |
| H2 | Messlauf | D1 bis D8, S1, S2, B1 bis B3, Ü1 bis Ü7 bestanden, Ton als AAC | E |
| H3 | Lautheit an einer echten Aufnahme mit Sprache | T1, T2 bestanden | E |
| H4 | Tempo des Exports | Messlauf (8 s Video) in höchstens 16 s | E |
| H5 | Standfestigkeit | ein Reel von 60 s dreimal hintereinander ohne Absturz und ohne schwarze Bilder | E |
| H6 | Praxistest: 3 Leute ohne Schnitterfahrung, je eine eigene Aufnahme mit Sprache, Aufgabe „Mach daraus einen Clip und speicher ihn“, ohne Hilfe | alle schaffen es, jede und jeder in höchstens 3 Minuten Bedienzeit (Rechenzeit zählt nicht) | E |
| H7 | Regie an echter Sprache: eine eigene Aufnahme mit 10 Ansagen aus der Regie-Karte, frei gesprochen | mindestens 9 erkannt und richtig umgesetzt, kein Wort einer Ansage im fertigen Video (anhören), kein normaler Satz geschnitten | E |
| H8 | Im Hintergrund: ein Video von mindestens 3 Minuten wählen, „Los geht’s“, dann das Handy sperren oder die App wechseln. Nach der üblichen Rechenzeit zurückkommen | das Video ist fertig; die Benachrichtigung zeigte unterwegs den Fortschritt und am Ende „Dein Video ist fertig“; Dauer höchstens 25 % über der bei offener App | E |
| H9 | Laden: Zeit von der Auswahl bis „Los geht’s“ tippbar; dazu notieren, wie lange das Lesen eines Videos von 10 Minuten dauert (der Balken zeigt es als ersten Schritt) | tippbar nach höchstens 2 s | E |
| H10 | Langes Video: 10 Minuten Aufnahme durch den einfachen Weg, App offen | fertiges Video ohne Neustart der Ansicht („Der Arbeitsspeicher war voll“) | E |
| H11 | Gefühl: Stil antippen, „Los geht’s“, warten bis fertig, sichern | Auswahl, „fertig“ und „gesichert“ sind fühlbar (wenn Berührungsfeedback am Handy an ist); Bildschirme wechseln weich, nichts ruckelt | E |
| H12 | Laden und wechseln: ein Video von mindestens 3 Minuten wählen, während des Ladens in die Profi-Werkzeuge und zurück, dann die App verlassen | zurück im einfachen Modus läuft der Ladefortschritt weiter; die Benachrichtigung meldet „Dein Video ist geladen“ | E |
| H13 | Untertitel prüfen am Handy: nach „Dein Clip ist fertig“ ein Wort berichtigen, „Ja, merken“, übernehmen | die Tastatur verdeckt das Feld nicht; das Wort steht im neuen Video richtig; im nächsten Video mit demselben Wort gleich richtig | E |
| H14 | Studio-Look am Handy: ein Video mit zwei verschieden hellen Szenen (drinnen, dann draußen) durchlaufen lassen | beide Szenen sehen gleich gut belichtet aus, am Schnitt blitzt nichts auf; „Dein Clip ist fertig“ nennt zwei Szenen; die Automatik braucht dafür höchstens einige Sekunden länger | E |
| H15 | Schneiden per Ansage am Handy: beim Filmen etwas sagen, das nicht ins Video soll, dann „Regie: die letzten zehn Sekunden raus“; später „Regie: ab hier raus“, etwas reden, „Regie: ab hier wieder“ | beide Stücke fehlen im fertigen Video, „Deine Ansagen“ nennt beide | E |
| H16 | Videos per Ansage am Handy: ein Video, in dem du sprichst, und zwei ohne Sprechen wählen. Im ersten sagen: „Jetzt wird mein Kater eingeblendet.“ und später „Regie: Video zwei reinschneiden“ | das erste Zusatzvideo liegt etwa 4 Sekunden über deiner Stimme, das zweite steht mit eigenem Ton an der Stelle der Ansage; die Vorschau zeigt beide flüssig | E |
| H17 | Reihenfolge am Handy: drei Videos in beliebiger Reihenfolge antippen | sie stehen in der Reihenfolge, in der sie aufgenommen wurden | E |
| H19 | Bilder per Ansage am Handy: ein Video, in dem du sprichst, wählen und in Schritt 2 unter „Bilder“ drei Bilder. Beim Filmen sagen: „Regie: Bild zwei.“, später „Regie: nächstes Bild groß einblenden.“ und nach zwei Sätzen „Regie: zurück.“ | Schritt 2 zeigt die drei Bilder mit Nummern; im fertigen Video steht Bild 2 etwa 4 Sekunden an der ersten Stelle, das nächste Bild füllt an der zweiten Stelle das Bild bis „zurück“; „Deine Ansagen“ nennt alle drei | E |
| H20 | Der Kern am Handy, zehn Sätze (Liste in „Regie: der Kern, was offen bleibt“). **Der eine Test, der nach dem Abschluss noch fehlt** | mindestens 8 von 10 umgesetzt; für jeden anderen steht unter „Deine Ansagen“, was die App gehört hat | E |
| H21 | Ton mit einem Video ohne Sprache: ein Video, in dem du sprichst, und ein zweites ohne Sprache (nur Umgebung) wählen, fertig machen und mit Kopfhörern anhören | das Geräusch des zweiten Videos ist nicht lauter als beim Abspielen des Originals in der Galerie und liegt klar unter deiner Stimme; deine Stimme klingt wie in einem Video ohne das zweite | E |
| H23 | Reihenfolge am Handy: drei Videos auswählen, in Schritt 2 das dritte nach vorn schieben, fertig machen | das fertige Video beginnt mit dem dritten; jedes Video ist für sich geschnitten; nichts fehlt mitten im Satz | E |
| H24 | Schnitte ohne Regie am Handy: ein Video, in dem du frei sprichst, mit Pausen und ein paar „äh“, dazu einmal „bla bla bla, bla bla bla“, ein gewollt doppeltes Wort („wirklich, wirklich“) und ein Satz, an dessen Ende du leiser wirst; fertig machen und ansehen | lange Pausen und „äh“ sind heraus; kein Wort und kein Satzende fehlt; kein Schnitt mitten im Satz | E |
| H25 | Regie ohne „Danke“ am Handy: ein Video mit drei Ansagen (zum Beispiel „Regie, das eben raus“, „Regie, Bild zwei“, „Regie, zurück“), nach jeder sofort weiterreden, ohne „Danke“ und ohne Pause | alle drei umgesetzt; keine Ansage hörbar; der Satz danach ganz im Video | E |
| H26 | Bild am Handy: ein Video mit hellem Fenster oder heller Wand hinter dir und eines wie gewohnt, beide im Stil Hollywood fertig machen | das Gesicht ist gut zu sehen und nicht blass, Schwarz bleibt schwarz (nicht grau, nicht petrol), die Wand bleibt hell, aber nicht weiß ausgefressen; das gewohnte Video sieht mindestens so gut aus wie vorher | E |
| H27 | Regler „Bildbearbeitung“ am Handy: Etwas ändern → Bildbearbeitung, den Regler langsam von 100 % auf 0 % ziehen, auf 50 % stellen und übernehmen; danach ein neues Video fertig machen | die Vorschau folgt dem Finger ohne Ruckeln, bei 0 % sieht sie aus wie das Original in der Galerie; das fertige Video liegt sichtbar zwischen Original und voller Bearbeitung; das neue Video beginnt wieder mit 50 % | E |
| H28 | Gesang am Handy: ein Stück zweimal singen, einmal ruhig mit Vibrato und Schleifern, einmal schnell; im Modus Gesang mit Natürlich, Pop und Effekt fertig machen und mit Kopfhörern anhören | Natürlich und Pop: Die Töne sitzen, Vibrato und Schleifer klingen wie gesungen, nichts klingt blechern; Effekt: hörbar gestimmt, die Töne springen sauber; nirgends ein Knacken | E |
| H29 | Regler „Gesang stimmen“ am Handy: ein Lied singen (gern auch zu Musik aus einem Lautsprecher), fertig machen, unter dem fertigen Video „Gesang gestimmt“ antippen; abspielen, zwischen „Original“ und „Bearbeitet“ wechseln, den Regler langsam von 0 auf 100 % ziehen, bei einer Stärke, die dir gefällt, „Übernehmen“; danach ein zweites Lied fertig machen | die Stelle beginnt in wenigen Sekunden zu spielen; beim Umschalten kein Knacken und kein Lautstärkesprung; der Unterschied zwischen 40, 75 und 90 % ist zu hören, 100 % klingt wie der bekannte Effekt; nach dem Loslassen des Reglers klingt die neue Stärke nach höchstens zwei Sekunden; das fertige Video klingt an der Stelle wie die Vorschau; das zweite Lied ist gleich mit deiner Stärke gestimmt | E |
| H30 | Der Ton folgt dem Regler, am Handy: „Gesang stimmen“ öffnen, abspielen, den Regler ziehen und halten, ohne loszulassen; dann zwischen zwei Stellen hin und her | beim ersten Mal ist die neue Stärke nach wenigen Sekunden zu hören („Wird neu gestimmt …“), beim Zurückziehen sofort; nichts stockt, nichts knackt | E |
| H31 | Erster Clip, am Handy: ein Video wählen; in Schritt 2 die vier Stile antippen; „Los geht’s“; warten; den fertigen Clip ansehen | Schritt 2 zeigt nach wenigen Sekunden dein eigenes Bild in jedem Stil, und man sieht den Unterschied; die Stile lassen sich flüssig antippen, obwohl die App schon zuhört (E15); beim Warten steht ein Tipp da; der fertige Clip läuft von selbst los, mit Ton; nichts ruckelt | E |
| H32 | „Jetzt filmen“, am Handy: Kamera öffnen, einen Satz sagen, Haken. Danach noch einmal: aufnehmen und in der Kamera Zurück tippen | die Kamera deines Handys geht auf, am besten gleich die vordere; nach dem Haken steht das Video in Schritt 2, mit Ton und aufrecht; es liegt auch in der Galerie; nach Zurück bietet der Start die Aufnahme an | E |
| H33 | Mattes Glas, am Handy: vom Start bis zum fertigen Clip durchgehen, in Schritt 2 über das Bild wischen, beim Rechnen zusehen, den fertigen Clip laufen lassen und antippen | das Bild reicht bis hinter die Uhr; das Glas nimmt die Farben dahinter an, jede Schrift ist gut zu lesen; Wischen, Wechseln und das Blatt laufen flüssig, auch während die App rechnet; solange der Clip läuft, liegt nichts darüber | E |
| H34 | Ändern am Handy (3.0): nach „Dein Clip ist fertig“ auf „Ändern“; im Schnitt einen Satz antippen, dann „Raus“ und „Zurück“; unter Text den Platz der Untertitel auf „Oben“ stellen und eine Überschrift schreiben; unter Bild „Ganz nah“; „Übernehmen“ | der Satz ist zu hören, die Zeile wechselt sofort; jede Änderung ist gleich im Bild oben zu sehen, nichts ruckelt; die Tastatur verdeckt das Feld nicht; das neue Video zeigt alles wie gewählt | E |
| H35 | Rückfragen am Handy (3.0): beim Filmen einen Satz sagen und danach „Das war nichts.“ (ohne „Regie“), später „Regie, mach das irgendwie schöner.“; fertig machen | unter dem fertigen Clip steht gelb umrandet „Die Regie hat zwei Fragen“; jede Frage spielt ihre Stelle mit Ton vor; nach „Rausschneiden“ fehlt der Satz davor im neuen Video; die Fragen kommen nicht wieder | E |
| H36 | Das neue Zeichen (3.0): Startbildschirm, App-Übersicht, Benachrichtigung beim Rechnen, einfarbiges Symbol (ab Android 13, „Designsymbole“) | überall die zwei Filmstücke, nichts abgeschnitten; in der Benachrichtigung als weiße Form | E |
| H37 | Musik und Bilder am Handy (nach 3.0.123): in Schritt 2 „Musik“ antippen und ein Lied wählen, dann „Bilder“ antippen und drei Bilder wählen | bei „Bilder“ öffnet sich die Bildauswahl des Handys (Androids Fotoauswahl oder die Galerie), mehrere lassen sich antippen; danach tragen beide Knöpfe einen Haken („Musik“, „3 Bilder“), und das Lied liegt im fertigen Video unter der Stimme | E |
| H18 | Ton am Schnitt am Handy: jeden der sechs Töne antippen, dann ein Video mit Übergängen fertig machen | jeder Ton ist am Lautsprecher zu hören, keiner knackt, keiner ist lauter als deine Stimme; im fertigen Video sitzt er am Übergang | E |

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

### Bedienung (Chrome mit Handy-Maßen, `tools/smoke/bedienung.mjs`)

| Nr. | Ergebnis | Vorher |
| --- | --- | --- |
| E1 | 4 Taps: Video auswählen, Auswahl im Dateidialog, Los geht's, Video sichern. Gerechnet (Mitschreiben, Automatik, Video) 372 s hier und 489 s auf GitHub, jeweils Chrome ohne Grafikkarte, an Vergleichsaufnahme A mit einem Versprecher (30,7 s, danach 26,9 s) | Automatik-Reiter mit 28 Bedienelementen vor dem ersten Schnitt |
| E2 | höchstens 1 gelber Knopf je Bildschirm; Bedienelemente: Start 5 (6 mit „Weiter mit …“; dazu kam „Beim Filmen Regie führen“), Stil 6 (bis 3.0.123: 5; seit M5 haben Musik und Bilder je einen Knopf), Arbeit 1, Fertig 6 (7 mit „Deine Ansagen“), Ändern bis 2.0: 7 (8 mit Musik), Herausgeschnitten 3; seit 3.0 in fünf Bereichen: Schnitt 4, Text 7, Bild 6, Ton 6 (7 mit „Hier wird gesungen“), Mehr 6; Sprache 2, Regie-Karte 2 (3 mit dem Schalter „Auf Ansagen hören“, seit M2), Deine Ansagen 3; Stil 7 mit der Liste „Reihenfolge“ bei mehreren Videos (M1); Bildbearbeitung 3 (B17; in „Ändern“ ist sie ein Eintrag der Liste, dort bleibt es bei 7) | Automatik 28, Text 63 |
| E3 | 0 Fachwörter auf allen neun Ansichten | |
| E4 | 13 Werkzeug-Seiten und jeder benannte Bereich mit „?“; alle 70 Bereiche, die die Seite benennen kann, haben eine Erklärung; jedes Fachwort in einem Bereich ist in dessen Erklärung oder der der Seite erklärt | keine Erklärungen |
| E5 | 87 Erklärungen (neu: „Deine Ansagen“), alle höchstens 2 Sätze, Wiener Sachtextformel im Mittel 1,1, höchstens 6,2 | |
| E6 | einfacher Modus: alles mindestens 48 × 48; Profi-Werkzeuge: alles mindestens 44 × 44 | 262 Tippflächen unter 44 |
| E7 | alle sechs bestanden: Zurück verwirft (Projekt und Wahl wie vorher; seit 3.0 fragt die App erst, wenn etwas geändert ist, AE13), der Versprecher einzeln zurückgeholt (seit 3.0 im Schnitt als Text, AE6) und neu gerechnet, Aufnahme unverändert (SHA-256), „Einfach“ oben links, Zurück-Taste einen Bildschirm zurück; nach dem Neuberechnen fragen Zurück-Taste und „Neues Video“, „Abbrechen“ bleibt beim Clip (17. Dezember 2026) | |
| E8 | Smoke-Test, Export des Beispiels, Messlauf samt Übergängen und Gegenprobe, Untertitel und Schnitt an A, B und C: wie vorher | |

Leichter Einstieg und mattes Glas, gemessen auf GitHub in Lauf 112 (25. Dezember 2026, Chrome 159, ohne Grafikkarte; 754 Prüfungen
bestanden, keine nicht):

| Nr. | Ergebnis |
| --- | --- |
| D9 | in Echtzeit aufgenommen: an sieben Stellen Helligkeit 133 bis 158 von 255, nie Schwarz, 10,8 s (soll 10,8 s); ohne lesbare Datei eine klare Meldung, die App bleibt in Schritt 2. Seit dem 1. Januar 2027 richtet sich die Probe nach der Zeit des Clips: 14 Blicke in 10,8 s, keiner ohne Bild, die Datei an vier Stellen hell (118 bis 152 von 255). Fast schwarze Bilder (3 von 255) bei hellen Vorschaubildern: 14 von 14 Blicken ohne Bild, Meldung, die App bleibt in Schritt 2. Ein wirklich dunkles Video: keine Meldung, der Clip wird fertig. Vorher, derselbe Ablauf: 2 Blicke in 10,8 s, entschieden wurde nie. Nach dem Umbau am Abend: Bild 40 bis 105 ms nach dem Ton (vorher 60 bis 180), fünf Sekunden ohne Bildtakt: 10,8 s Bild und Ton wie geplant; Abbruch gemeldet nach 0,15 s; keine Bilder mehr ab 2,6 s: gemeldet |
| E9 | die vier Bilder sind nach 1 ms da (sie lagen schon bereit), kleinster Unterschied zweier Stile 7,7 von 255, Hollywood gegen TikTok in der großen Vorschau 10,5; Wechsel nach 88 ms; „Los geht’s“ endet bei 889 von 915 |
| E10 | läuft nach 0,6 s von selbst; nach „Video sichern“ derselbe Spieler, kein Rücksprung; verdeckt still, zurück: läuft |
| E11, E12 | bestanden |
| E13 | drei Tipps, Aufnahme ohne weiteren Tipp in Schritt 2, nach dem Beenden angeboten; auf dem Android-Emulator die Aufnahme genau einmal in der Galerie |
| E14 | zwei Knöpfe, zwei kleine Wege darunter, endet bei 893 von 915 |
| E15 | beim Tipp auf „Los geht’s“ war das Zuhören bei 32 %, derselbe Lauf ging weiter; andere Sprache: neu; zurück zum Anfang: beendet |
| E16 | Doppeltipp auf „Übernehmen“ mit 0,12 s Abstand: Es wird weiter gerechnet (1. Januar 2027; in der Handprobe davor brachen sechs von sechs Doppeltipps ab) |
| Z1 | auf 15 Bildschirmen; Schritt 2 auch bei 360 × 640 und 412 × 805 ohne Rollen |
| Z2 | kleinster Kontrast in der App 4,98 : 1; vor Weiß 4,63, Schwarz 8,21, Rot 5,42, Grün 4,94, Blau 5,91, Gelb 4,7, Türkis 4,84, Pink 5,37, Streifen 4,7 |
| Z3 | Tipp auf einen Stil 15 ms, neue Bildschirme 15 bis 17 ms |
| Z4 | Linie 0 px neben der Kante, Schräge 0,250; Wischen kino → tiktok, kurzer Zug springt zurück, Gummiband 39 px; der erste Start zeigt einmal vorher und nachher |
| Z5 | fertig gegen roh 6,4 von 255; die Linie bei 13 % (Fortschritt 21 %), später 97 % (85 %); gehörte Wörter als Untertitel |
| Z6, Z7 | bestanden |
| Z8 | Knöpfe von 38 bis 845 von 915 (Leisten 28 und 48); mit Tastatur Feld 179 bis 227 im Bereich 94 bis 472 |
| Z9 | 85 % frei; ein Tipp hält an; „Gesichert“ schlägt einmal |

Wartezeit im Test, kein Kriterium: `bedienung.mjs` wartete beim neuen Berechnen nach „Zurückholen“ (E7) höchstens 600 s,
beim ersten Durchlauf 900 s. Auf GitHub dauert beides gleich lang, je nach Rechner 490 s (Lauf 24), 532 s (Lauf 26, `main`),
560 s (Lauf 25) und über 600 s (Lauf 27: erster Durchlauf 612 s, das neue Berechnen lief in die Wartezeit, der Lauf schlug
nur deshalb fehl). Seit dem 10. Dezember 2026 wartet der Test an beiden Stellen 900 s. An der App und an E7 ändert das nichts.
Lauf 28 danach: erster Durchlauf 613 s, bestanden.

### Regie per Ansage (`tools/smoke/regie-korpus.mjs`, `tools/smoke/regie.mjs`, Chrome mit Handy-Maßen)

| Nr. | Ergebnis |
| --- | --- |
| R1 | 244 von 244 (100 %): 122 Ansagen mit je zwei von zwölf Auslösern, richtig verstanden und genau ausgeschnitten. Erste Kontrolle: 110 von 110 (beim ersten Messen 69 %). Zweite Kontrolle: 124 von 124 (beim ersten Messen 73 von 124, 59 %). Stichprobe, nie eingestellt: 52 von 62 (84 %) beim ersten Messen, 56 von 62 (90 %) nach zwei Korrekturen der Richtung. Siehe „Bekannte Abweichungen“ . Review-Runde: 189 von 189 Sätzen ohne falschen Griff (beim ersten Messen 63 von 156, 40 %), ohne Pause weitergeredet 8 von 8 (vorher 3 von 8). Die Stichprobe blieb dabei bei 56 von 62 |
| R2 | 0 von 100 Fallen geschnitten, 1 als „Vielleicht?“ gelistet (1 %; vor der Revisionsrunde 4). Erste Kontrolle: 0 von 40 geschnitten, 3 „Vielleicht?“ (7,5 %). Zweite Kontrolle: 0 von 40 geschnitten, 2 „Vielleicht?“ (5 %); beim ersten Messen 1 geschnitten („Regie? Brauche ich nicht, ich mach das allein.“) und 4 „Vielleicht?“. Stichprobe: 0 von 20 geschnitten, 3 „Vielleicht?“ (15 %, über der Grenze von 10 %; nur Angabe) . Review-Runde: 0 von 23 Fallen geschnitten (beim ersten Messen 11 von 20), 3 „Vielleicht?“ |
| R3 | 0 von 44 Wörtern der neun Ansagen im Video und in den Untertiteln; „Das entsteht im Schnitt.“ (echter Satz aus Aufnahme B) bleibt |
| R4 | „überall etwas wärmer“ +4,4 Rot minus Blau, auch vor der Stelle; „näher ran“ Faktor 1,27 ab der Stelle, davor keiner; „ab hier etwas mehr Kontrast“ +6,3 %, dabei 0 statt 0 % ganz helle oder dunkle Stellen; „hier eine Blende“ Überblendung an genau diesem Schnitt; „Text: Drei Tipps für dich.“ wörtlich im Bild ab der Stelle; „ab hier Schwarzweiß“ Farbe 79 → 0. Im fertigen Video: Farbe am Anfang 269, 0,5 s vor der Stelle 289, am Ende 0. „das eben raus“: der Satz davor ist weg. Jede Wirkung 0,2 s vor der Stelle noch nicht da |
| R5 | 9 von 9 in der Liste, jede mit dem richtigen Status (7 umgesetzt, „Zeitlupe“ kann ich noch nicht, „mach das irgendwie lila“ nicht verstanden und wörtlich gelistet) |
| R6 | „Ausschalten“ nimmt nur den Kontrast weg, die Ansage bleibt geschnitten; „War keine Ansage“ holt „Regie: mach das irgendwie lila.“ zurück; sonst kein Wort anders; wieder an: derselbe Stand wie beim ersten Lauf. Am Text: „Ist eine Ansage“, „War keine Ansage“ und „Ausschalten“ ändern je nur diese eine Ansage; bei ausgeschaltetem „das eben raus“ kommt nur der Satz davor zurück. Der nächste Lauf stellt wieder her, was Ansagen geändert haben (eigener Titel, Schlusstext, Untertitel an und Größe, Musik und ihre Lautstärke); von Hand Geändertes bleibt . Zurück aus „Deine Ansagen“ verwirft die Schalter und führt zu „Fertig“ |
| R7 | 240 von 240 ohne Internet verstanden |
| R8 | 1473 Wörter mit 18 Ansagen in 1,0 ms (auf GitHub 3,1 ms) |
| R9 | Smoke-Test, Export des Beispiels, Übergänge samt Gegenprobe, Untertitel A, Wortgrenzen B und C (gehört und mit Text), Bedienung E1 bis E8: wie vorher bestanden. Messlauf: wie vorher bis auf B2 auf diesem Rechner (siehe „Zweiter Rechner“) |
| R10 | Regie-Karte einen Tipp vom Start; Start 5, Regie-Karte 2, Fertig 7, Deine Ansagen 3 Bedienelemente, je 1 gelber Knopf, keine Fachwörter, alles mindestens 48 × 48; Texte Wiener Sachtextformel höchstens 5,8; „Deine Ansagen“ in den Profi-Werkzeugen mit „?“ . Zwei Aufnahmen: Schwarzweiß gilt bis in die zweite und endet bei „wieder in Farbe“; „näher ran und hier eine Blende“ am Ende der ersten wirkt ab der zweiten; der Einstieg steht einmal vorn; ein zweiter Lauf ändert nichts |

Stand nach der Review-Runde vom 10. Dezember 2026 (Commit 50a33eb): alle 47 Prüfungen in der App bestanden, hier und auf GitHub (Lauf 29, grün, samt Korpus-Lauf mit beiden Kontrollen, Stichprobe und Review-Sätzen). Gerechnet (Automatik ohne Mitschreiben, dann das Video) 291 s hier, 486 s auf GitHub, für 47,6 s Aufnahme, danach 21,4 s. Nach der Revisionsrunde davor (Commit 3e7c67f): 289 bis 294 s hier, 474 s auf GitHub (Lauf 28, grün: Korpus-Lauf mit beiden Kontrollen und alle 40 Prüfungen in der App bestanden; davor Lauf 25 mit 38 Prüfungen, 437 s). Auf GitHub misst die App dieselbe Wirkung leicht anders: wärmer +4,7, Kontrast +7,5 %, Zoom 1,27, Schwarzweiß 79 → 0. Speichern und Laden der Projekt-Datei behält Schalter, Zonen und Liste.

### Regie: schneiden und Videos per Ansage (`tools/smoke/regie-schnitt.mjs`, `tools/smoke/hintergrund.mjs`, Chrome mit Handy-Maßen)

| Nr. | Ergebnis |
| --- | --- |
| V1 | 41 von 41 Prüfungen: nach der Uhr (auch länger als die Aufnahme: bis zu ihrem Anfang), Bereiche mit und ohne „wieder“, „alles bis hier“, eine andere Ansage mitten im Bereich bleibt Ansage. Altes Korpus unverändert: R1 244 von 244, R2 0 von 100 geschnitten, R7 240 von 240 |
| V2 | 14 eindeutige Sätze umgesetzt und herausgeschnitten; 4 unklare nur vorgeschlagen (nach „Ja“ umgesetzt, nach „Nein“ unverändert); 0 von 26 normalen Sätzen geschnitten, 0 als Vorschlag („Jetzt wird die Zwiebel reingeschnitten.“, „Hier fügen wir das Mehl ein.“, „Hier kommt mein Kater ins Bild.“ bleiben) |
| V3 | 18 Formen für Videos, 7 für Fotos und für „das Nächste“, 6 für „zurück“ verstanden; 3 Sätze mit „Bild“ bleiben Ansagen über die Farbe |
| V4 | Ziffern und Zahlwörter bis 599 |
| V5 | Einblendung 2,93 bis 5,87 s aus dem ersten Zusatzvideo, endet am eingefügten zweiten; Reihe „Hauptvideo 0–10,5 · Zusatzvideo 2 · Hauptvideo 10,5–14“; kein Video doppelt; Liste: „Video 1 eingeblendet, deine Stimme läuft weiter (2,9 Sekunden)“ |
| V6 | im fertigen Video: zwei Bilder vor der Einblendung das Hauptvideo, ein Bild nach ihrem Beginn und zwei vor ihrem Ende das Zusatzvideo; Länge 14,33 s wie gerechnet |
| V7 | zweiter Lauf: Reihe und Länge gleich; Ansagen aus: „Hauptvideo 0–14 · Zusatzvideo 1 · Zusatzvideo 2“ wie vor den Ansagen |
| V8 | „Jetzt wird mein Kater eingeblendet.“ holt kater.png (das zweite Foto) an das erste Wort danach; ohne „Bilder einsetzen“ steht nur dieses Foto im Video; mit „Bilder einsetzen“ weicht das verteilte Foto der Einblendung aus (0,6 bis 2,25 s, Einblendung 2,4 bis 6,4 s) |
| V9 | „die letzten zwei Sekunden raus“ nach zwei Sekunden Stille: kein Stück der Stelle bleibt; die Sätze davor und danach sind zu hören |
| V10 | Vorschau: Zusatzvideo steht nach dem Springen auf 0,3 s, läuft beim Abspielen höchstens 0,05 s neben dem Takt (sechs Messungen gegen die Uhr von jetzt), ist davor wieder freigegeben; Zeitleiste der Profi-Werkzeuge zeichnet das Feld ohne Fehler |
| V11 | mit „an jedem Schnitt überblenden“: der Schnitt in der Einblendung bleibt hart, die beiden anderen blenden über; mit „Schwarzweiß“ an der Stelle im Hauptvideo ist die Einblendung grau |

### Hörtest der Regie (`tools/smoke/hoertest.mjs`)

Messlauf 64 vom 14. Dezember 2026 (Chrome auf GitHub, whisper-small, espeak-ng). Die Erkennung brauchte 73 s und 71 s für 103 s und 92 s Aufnahme.

| Nr. | Ergebnis |
| --- | --- |
| O1 | A und B: 10 von 10, 12 von 12 Sätzen bleiben, 0 Ansagen hörbar, 0 fälschlich. Mit „Rede“ statt „Regie“: 0 von 10, alle zehn hörbar |
| O3, vor der Härtung | **A: 1 von 10. B: 0 von 10.** Whisper schrieb „Regie“ in A dreimal richtig, sonst „Egi“ (3) und „Beggy“ (3), in B „Engie“ (8) und „Egi“ (1); „raus“ jedes Mal als „aus“; dazu „Satz“ → „Latz“, „Sommer“ → „Lommer“, „rausschneiden“ → „auscheiden“, „einblenden“ → „einglinden“ (B). Auch die gewöhnlichen Sätze sind betroffen: Die Stimme verliert für Whisper das „R“ und das stimmhafte „S“ am Wortanfang (in den Vergleichsaufnahmen genauso: „Rad“ → „Art“, „Reiher“ → „Eier“). Was richtig gehört wurde, setzte die App um („Regie, ab hier wieder.“, der Satz ohne „Regie“ in A). Kein Schaden: 12 von 12 Sätzen bleiben, kein Satz fälschlich als Ansage |
| O2, nach der Härtung (V16) | Dieselbe Mitschrift: **A 8 von 10, B 6 von 10**, kein Schaden. Offen bleiben „den letzten Latz aus“ (A, B), „auscheiden“ und „ausscheiden“ für „rausschneiden“ (A, B), „einglinden“ für „einblenden“ und das „zurück“ danach (B). Diese Schreibweisen stammen von der Kunststimme; sie nachzubauen hieße, die App auf den Test zuzuschneiden |
| O3, nach der Härtung | Messlauf 65, neu gehört: **A 8 von 10, B 8 von 10**, kein Schaden (12 von 12 Sätzen bleiben, kein Satz fälschlich als Ansage). Erkennung in 57 s und 55 s. Nicht umgesetzt in beiden: Nr. 2 („den letzten Latz aus“, in B „den letzten Nase aus“) und Nr. 6 („auscheiden“, „ausscheiden“). B schrieb diesmal „einglenden“ statt „einglinden“, das die App als „einblenden“ liest; die Erkennung ist also von Lauf zu Lauf nicht ganz gleich. Deshalb bleibt O3 ein Bericht, und die feste Grenze liegt auf O2 |
| O4, vor der Härtung | Messlauf 68, natürliche Stimme: **C 3 von 10, D 4 von 10.** Anders als bei der Roboterstimme stimmt der gewöhnliche Text fast überall („raus“, „Satz“, „Sommer“ richtig). Aber **das Wort „Regie“ schrieb Whisper kein einziges Mal richtig**: in C „Regdie“ (2), „Reggie“ (3), „Regis“ (3), „Predi“ (1), in D neunmal „Reggie“. Dazu setzte es nach der Ansage oft ein Komma statt eines Punkts („Reggie, ab hier raus, das hier soll niemand sehen …“). **In D ging dadurch der Rest der Aufnahme verloren:** „Reggie, ab hier wieder, ge gossen wird bei mir immer am abend …“ (0,6 s Pause, kein Satzende) wurde nicht als „wieder“ erkannt, das „ab hier raus“ davor blieb offen, 8 von 12 Sätzen, die bleiben sollten, fehlten |
| O2 für C und D, nach der Härtung (V17) | Dieselbe Mitschrift: **C 10 von 10, D 9 von 10**, kein Schaden (12 von 12 Sätzen bleiben). Offen bleibt in D „Reggie, die jetzt in 10 Sekunden raus,“ (verhört für „die letzten zehn“) |
| O4, nach der Härtung | Messlauf 69, neu gesprochen und neu gehört (die natürliche Stimme klingt in jedem Lauf etwas anders): **C 9 von 10, D 3 von 10**, kein Schaden in beiden (12 von 12 Sätzen bleiben, kein Satz fälschlich als Ansage). C (ruhig, 0,9 s Pause): Whisper schrieb „Regie“ zweimal richtig, sonst „Redi“ (4) und „Reggie“ (3); nicht umgesetzt nur „Redi, Will 2.“ (für „Bild zwei“). D (schneller, 0,6 s Pause): „Reggie“ (2), „Redie“ (2), „Red“ (1), „Preghi“ (4), dazu „die letzten Zeh' Kunden raus“. „Red“ und „Preghi“ kennt die App nicht, also blieben sieben Ansagen unverstanden und hörbar im Video. Anders als vor der Härtung fehlt aber nichts: Der Rest der Aufnahme ist da. **Folgerung:** Ruhig gesprochen und mit deutlicher Pause trägt es; schnell gesprochen erfindet die Erkennung für „Regie“ in jedem Lauf neue Schreibweisen. Eine Liste von Schreibweisen holt das nicht ein (siehe „Abschluss: was offen bleibt“) |
| O2 für C und D aus Messlauf 69, nach V18 | Dieselbe Mitschrift, die live 9 und 3 von 10 ergab: **C 9 von 10, D 9 von 10**, kein Schaden. Offen bleiben „Redi, Will 2.“ (C) und „Redie, die letzten Zeh' Kunden raus,“ (D): Dort ist die Ansage selbst verhört, nicht der Auslöser |
| O4, nach V18 | Messlauf 71, neu gesprochen und neu gehört: **C 9 von 10, D 9 von 10** (D im Lauf davor 3), kein Schaden in beiden (12 von 12 Sätzen bleiben, kein Satz fälschlich als Ansage). Whisper schrieb den Auslöser diesmal als „Reggie“ (15) und „Redi“ (2), einmal fehlte er. Nicht umgesetzt: in C „Reggie, bitte die letzten Fensterkunden raus schneiden.“, in D „Reggie, die letzten Zehensikunden raus.“ Beide Male ist die Zeitangabe verhört, nicht der Auslöser; dagegen hilft keine Regel. O3 (Roboterstimme): A 8, B 7 von 10 |
| V19 | Am Rechner, 17. Dezember 2026: alle 99.792 Fälle der Tabelle richtig, ohne und mit „Danke“; Gegenprobe 6.720 von 6.720; 41 Fallen ohne Schnitt; sechs Ergänzungssätze („Bild 2. 10 Sekunden.“, „Bild zwei. Zehn Sekunden. Groß.“ …) wie verlangt, zwei gewöhnliche Sätze danach nicht dazugenommen. **Dieselben Prüfungen mit der Fassung 2.0.81:** ohne „Danke“ 26.232 von 49.896 falsch (53 %), mit „Danke“ (auch ohne Punkt) 25.872 von 49.896, Gegenprobe 4.944 von 6.720 falsch (74 %). Mit „Danke.“ samt Punkt und deutlichem Absetzen davor ging es schon (so hatte Ibo es herausgefunden) |
| V20 | Am Rechner, 17. Dezember 2026: 3.168 von 3.168 Fällen richtig, die elf Abläufe und sechs Fallen wie verlangt. **Dieselben Prüfungen mit der Fassung 2.0.81 und mit V19 allein: jeweils alle 3.168 Fälle falsch und „Regie, Bild, 2“ unverstanden; von den ersten sieben Abläufen fünf falsch (V19) und vier (2.0.81)** (die sechs Fallen bestehen beide). „Bild zwei rein“, „… ganz groß“, „… klein“, „… mit Ton“ ließen ihr letztes Wort im Video (V19) oder blieben ganz unverstanden (2.0.81); „blende Bild zwei ein“ wurde ein Übergang statt des Bildes; „zeig Bild zwei“, „äh, Bild zwei“, „Bild Nr. 2“, „Regie, Bild, 2“, „das muss raus“ blieben unverstanden; „weiter“ bei offenem „ab hier raus“ ließ den Rest der Aufnahme weg; „Bild weg“ blieb unverstanden; ein „Danke.“ nach 1,5 s blieb im Video |
| O1 für E und F | Am Rechner (Mitschrift richtig, aber mit Komma und 0,15 s nach jeder Ansage, wie bei E und F): **E und F je 10 von 10, kein Schaden.** Gegenprobe mit der Regie aus 2.0.81: auch 10 von 10 umgesetzt, aber **je zwei Sätze, die bleiben sollen, fehlten** („Im Sommer wachsen hier sehr viele Tomaten.“ lief nach „Regie: das eben raus,“ als Teil der Ansage mit heraus) |
| O2 nach V19 | Dieselben Mitschriften wie oben: A 8, **B 7 (vorher 6)**, C 10, D 9, C 9 und D 9 aus Messlauf 69 von 10, kein Schaden |
| O4, Messlauf 82 (mit V19) | Echte Erkennung, neu gesprochen: **C 9, D 10, E 9, F 9 von 10, kein Schaden in allen vier**; E und F ohne „Danke“, nach der Ansage nach 0,15 s weitergeredet, F mit Raumgeräusch. Nicht umgesetzt war jedes Mal „Regie: Bild zwei“, von Whisper als „Reti, Wild 2.“ (C), „Redi will 2“ (E) und „Redi, Wild 2,“ (F) geschrieben; dasselbe wie „Redi, Will 2.“ in Messlauf 69. O3 (Roboterstimme): A 8, B 6 |
| O2 nach V20 | Alle gespeicherten Mitschriften, dazu die vier aus Messlauf 82: A 8, B 7, C 10, D 9, **C 10 aus Messlauf 69 (vorher 9)**, D 9, **C 10, D 10, E 9, F 10 aus Messlauf 82**, kein Schaden. „Wild 2“ und „will 2“ als erstes Wort einer Ansage gelten jetzt als „Bild 2“, „Reti“ und „Rettie“ klingen wie „Regie“. Offen bleibt E: „Redi will 2“ ohne Komma und ohne hörbare Pause nach „Redi“ (im Nachspiel ist keine Pause zu hören; live vielleicht schon) |
| V18 | 8 Ansagen nach der Stelle, der Ablauf aus Aufnahme D („Red, ab hier raus,“ … „Redie, ab hier wieder, ge gossen …“), „Preghi, zurück.“ während einer Einblendung, „ab hier wieder“ ohne offenes „raus“: alle wie verlangt. 16 Gegenbeispiele ohne Schnitt. Fallen-Korpus unverändert (R2: 0 von 100 geschnitten) |
| V17 | 7 Ansagen in den Schreibweisen des Messlaufs, 3 ohne Pause weitergeredet, das „wieder“ aus D, „Ab hier wieder.“ und „Zurück.“ ohne Auslöser (mit und ohne etwas Offenes), 4 Ansagen mit Sekunden ohne „letzten“, „eingeblend.“: alle wie verlangt. 11 Gegenbeispiele ohne Schnitt. Fallen-Korpus unverändert (R2: 0 von 100 geschnitten) |
| V16 | 10 Ansagen mit einem Wort, das nur wie „Regie“ klingt: umgesetzt. 14 Gegenbeispiele: kein Schnitt. 8 Ansagen mit „aus“: die fünf zum Schneiden verstanden, „Untertitel aus“, „ab hier Untertitel aus“ und „Musik aus“ unverändert. Fallen-Korpus unverändert (R2: 0 von 100 geschnitten) |

**Was das für echte Stimmen heißt.** Die Roboterstimme ist für Whisper schwerer als ein Mensch. Die natürliche Stimme (O4) zeigt aber: Auch bei klarer Sprache schreibt whisper-small das Wort „Regie“ meist falsch, am häufigsten als „Reggie“. Das ist keine Eigenheit der Kunststimme, sondern des Wortes; mit Ibos Stimme ist dasselbe zu erwarten. Die App darf sich deshalb nicht auf die Schreibweise des Auslösers verlassen (V16, V17). Wie gut es mit seiner Stimme, seinem Mikrofon und Nebengeräuschen geht, misst weiter nur H20.

### Regie: der Kern (`tools/smoke/regie-schnitt.mjs`, `tools/smoke/hintergrund.mjs`, Chrome mit Handy-Maßen)

Gemessen am 13. Dezember 2026 an der Mitschrift (Text) und an der Seite (Chrome). Echte Sprache am Handy: H19 und H20, noch offen.

| Nr. | Ergebnis |
| --- | --- |
| V12 | 34 Kernsätze in 12 Schreibweisen: 408 von 408 verstanden und sauber herausgeschnitten (vor dieser Runde 168 von 192 der damaligen Liste; die echte Lücke war „rein schneiden“). „ab hier raus“ in 12 von 12 Schreibweisen. Ohne Pause weitergeredet: 10 Fälle, die Ansage endet am Tätigkeitswort oder an der Nummer, der Satz danach bleibt ganz. 3 Sätze über die Regie: kein Schnitt. 20 weitere normale Sätze mit „Regie“: 1 geschnitten („Regie: das nächste Kapitel handelt vom Einblenden …“, Doppelpunkt am Satzanfang), genauso wie in 2.0.61 |
| V13 | 7 Sätze ohne „Regie“ in einem Video ohne Ansage: 0 Schnitte, 0 Vorschläge. Mit einer Ansage irgendwo im Video gilt der Satz; mit „War keine Ansage“ nicht mehr; ausgeschaltet oder nicht verstanden: gilt |
| V14 | Text: 15 Ansagen mit Tätigkeitswort, 7 mit Namen (mit geladenem Bild dieses Namens), 9 Gegenproben („Bild Kater“ ohne ein Bild dieses Namens, „Bild schärfer“, „Bild für Bild geplant“, „Bild heller“ …): keine Einblendung. Seite: drei Bilder über den Knopf „Bilder“ (bis 3.0.123: „Musik, Bilder“), in falscher Reihenfolge ausgewählt; Schritt 2 zeigt Bild 1 (grün), 2 (gelb), 3 (blau) nach Aufnahmezeit. Vier Ansagen und ein „zurück“: Bild 1 steht 2,2 s (das nächste beendet es), Bild 2 genau 7 s, „Bild Strand groß“ füllt das Bild 4,6 s bis zum ersten Wort nach „zurück“ (0,02 s daneben), „Bild eins“ kommt am Ende ein zweites Mal. Gegenprobe: Ohne „das nächste Bild beendet das vorige“ stand Bild 1 vier Sekunden und Bild 2 fand keinen Platz |
| V15 | 2 Gruppen, 10 Beispiele, 0 unverstanden; die Karte sagt, wann Sätze ohne „Regie“ gelten |

### Studio-Look, Gegenprobe (`tools/smoke/hintergrund.mjs`)

| Nr. | Ergebnis |
| --- | --- |
| A8 | Jeder vierte Sprung bleibt aus (12 beim langsamen Wechsel): eine Szene, zwei falsche Schnitte verworfen. Drei Szenen: beide Schnitte gefunden (4,200 und 7,912 s), keiner an falscher Stelle. Derselbe Versuch mit dem Stand davor: ein falscher Schnitt im langsamen Wechsel, ein Schnitt bei 7,894 s (ein Bild zu früh) |

### Ton am Schnitt (`tools/smoke/schnittton.mjs`, `tools/smoke/hintergrund.mjs`, `tools/smoke/bedienung.mjs`)

| Nr. | Ergebnis |
| --- | --- |
| Q1 | 27 Prüfungen bestanden. Lauteste 50 ms: Sanfter Wisch −21,0 dB, Klick −22,9 dB, Kamera −23,2 dB, Wumms −16,5 dB (Wisch −20,9 dB, Plopp −19,8 dB). Lauteste Stelle: Sanfter Wisch 67 ms hinter dem Schnitt, die Schläge auf 2 ms am Schnitt. Vorschau und fertiges Video höchstens 0,3 dB auseinander. Wumms: 33 % der Energie über 150 Hz |
| Q2 | zwei Übergänge, an beiden steht jeder der sechs Töne mit seinem Vorlauf; mit „Kein Ton“ bleiben die zwei anderen Geräusche (Foto) stehen |
| Q3 | im fertigen Ton: daneben 0,00 % bei allen sechs; Beginn auf 0 bis 21 ms (der Sanfte Wisch schwillt an); Spitze 0,27 bis 0,55 von 1 |
| Q4 | gespeichert und geöffnet: „Kamera“ bleibt, altes Projekt und unbekannter Wert werden zum Wisch. Automatik im Stil Podcast: mit Wahl „Wumms“ an, ohne Wahl aus (der Ton des Projekts bleibt), mit „Kein Ton“ aus |
| Q5 | sieben Möglichkeiten, Auswahl „Klick“ gesetzt und einmal vorgespielt |
| Q6 | sieben Möglichkeiten, die geltende markiert; Antippen wählt und spielt einmal vor, „Kein Ton“ spielt nichts; Zeile zeigt „Wumms.“; „Zurück, nichts ändern“ stellt Wisch wieder her; „Übernehmen“ behält „Kamera“ und merkt ihn. Bildschirm: 2 Bedienelemente, keine Fachwörter, Tippflächen ab 48 × 48 |

### Ton: Videos ohne Sprecher (`tools/smoke/ton-ohne-sprecher.mjs`, Chrome)

Anlass: Ibo meldete am 14. Dezember 2026 extreme Störgeräusche im Hintergrund und vermutete die Regie. Nachgemessen: Die Schnitte der Regie ändern am Ton nichts (kein Knacken an den Schnittstellen, gleiche Lautstärke der übrigen Stellen mit und ohne Ansagen, kein Ton am Schnitt). Beim Nachmessen fiel ein anderer Fehler im Ton der Automatik auf: Er tritt mit jedem Video ohne Sprache auf, mit und ohne Regie. **Ibos eigenen Fall erklärt er nicht** (ein einzelnes Video mit seiner Stimme, siehe „Ton ohne Sprecher: was offen bleibt“).

Drei Fehler, eine Ursache: Die App hielt das Geräusch eines Videos ohne Sprache für eine sehr leise Stimme.

1. „Pegel ausgleichen“ zog es an die lauteste Stimme heran, um bis zu 14 dB.
2. Die Stimmbearbeitung (Kompressor) hob es um weitere rund 7 dB.
3. Die Automatik stellte das Entrauschen auf die höchste Stufe (0,75), für alle Videos, auch für die Stimme.

Jetzt gilt ein Video als „ohne Sprecher“, wenn sein Ton gleichmäßig laut ist (weniger als 9 dB zwischen leisen und lauten Stellen) oder wenn die Mitschrift darin weniger als 8 Wörter gefunden hat, während ein anderes Video im Projekt welche hat. Ein solches Video wird nicht angeglichen, läuft nicht durch die Stimmbearbeitung und zählt nicht mit, wenn die Automatik über das Entrauschen entscheidet.

Gemessen am 14. Dezember 2026 am Rechner und auf GitHub (Lauf 73, dieselben Zahlen; Chrome, Vergleichsaufnahme A als Stimme, ein Video mit gleichmäßigem Rauschen, eines mit an- und abschwellendem Geräusch; gemischt wie der Export):

| Nr. | Ergebnis |
| --- | --- |
| T4 | 14 Prüfungen bestanden. Gleichmäßiges Rauschen: Aufnahme −51,6 dBFS, in der Mischung −51,6 dBFS, fertig −45,0 dBFS (der letzte Schritt hebt das ganze Video um 6,6 dB); Abstand zur Stimme 28,6 dB (in den Aufnahmen 27,6 dB). An- und abschwellendes Geräusch: −31,1 dBFS, −31,1 dBFS, fertig −24,5 dBFS. Versatz gegen das Bild 0,00 ms. Entrauschen aus, die Stimme geht unverändert in die Mischung |
| T4, Gegenprobe | derselbe Lauf mit ausgeschalteter Erkennung (Stand vor der Korrektur): Rauschen 14,3 dB zu laut (fertig −32,8 dBFS), an- und abschwellendes Geräusch 11,2 dB zu laut (fertig −15,5 dBFS, fast so laut wie die Stimme bei −16,4 dBFS); Entrauschen auf Stufe 0,75 für alle Videos |

### Zurück zum Kern (`tools/smoke/hintergrund.mjs`, Chrome mit Handy-Maßen)

Gemessen am 15. Dezember 2026 am Rechner (drei Videos, falsch herum ausgewählt; in der Mitschrift der Sprachaufnahme steht „Regie: das eben raus.“; Mitschrift gesetzt, nicht mitgeschrieben):

| Nr. | Ergebnis |
| --- | --- |
| M1 | Liste „1 folge-sprache, 2 folge-rot, 3 folge-blau“ (Reihenfolge der Aufnahme). Nach zweimal „nach vorn“: „1 folge-blau, 2 folge-sprache, 3 folge-rot“ in Liste und Projekt. Das fertige Video: blau, Sprache, rot; 34,9 s Namen vom Handy (17. Dezember 2026): „VID_20261217_154512345“, „PXL_20261217_154530999.TS“, „Mein Garten“ stehen als „17.12., 15:45:12“, „17.12., 15:45:30“, „Mein Garten“ |
| M2 | Beim ersten Öffnen „An“, auch mit dem gemerkten „aus“ aus Fassung 2.0.78. Auf der Karte ausgeschaltet: Im fertigen Video steht „… damit es keine Längen gibt. Regie: das eben raus. Wort für Wort …“; keine Ansage gezählt, keine Zeile „Deine Ansagen“ |
| M3 | Gegenprobe mit eingeschalteter Regie: eine Ansage umgesetzt, der Satz davor und die Ansage sind heraus („… Kurzvideo machst. Wort für Wort …“) |
| M4 | „folge-rot“ mit dem Kreuz entfernt: Liste und Projekt haben noch „1 folge-blau, 2 folge-sprache“, Meldung „Video entfernt.“ mit „Rückgängig“. Danach wieder drei in derselben Reihenfolge; das fertige Video enthält alle drei. Bei 412 Pixeln Breite: neun Knöpfe je 48 × 48, Seite 412 breit |
| M5 | Schritt 2 zeigt „Musik“, „Bilder“ (beide mit Plus) und „Deutsch“ in einer Zeile. „Musik“ fragt nach „audio/*,.mp3,.wav,.m4a,.ogg,.aac“ (eine Datei), „Bilder“ nach „image/*“ (mehrere), beide ohne Kamera. Erst Musik geladen, dann zwei Bilder, dann noch eins: Musik „m5-musik.wav“ und 3 Bilder im Projekt, Knöpfe „Musik“ und „3 Bilder“ mit Haken, weiter eine Zeile, nichts rollt. Bei 360 Punkten Breite eine Zeile, 18,7 Punkte frei. 6 Bedienelemente, Tippflächen mindestens 48 × 48 (`bedienung.mjs`, 1. Januar 2027). Am Handy: H37 |
| M6 | Reihe mit zwei Clips aus einem Video von 4 Minuten, in Schritt 2 Musik („m6-musik.wav“) und ein Bild dazu: Im Projekt beider Clips stehen die Musik und das Bild. Clip 2 wieder geöffnet („Ändern“): keine Datei fehlt, die Musik ist geladen, das Bild auch (`clips.mjs`, 1. Januar 2027). Dass sie vorher wegfielen, ist am Code nachvollzogen, nicht gemessen |
| M7 | Ein echtes gesungenes Video (9 s) mit einem Bild aus Schritt 2: als Gesang erkannt; unter dem fertigen Clip steht „Als Gesang erkannt: gestimmt und abgemischt. Deine Bilder bleiben draußen: In einem Lied blendet die App keine ein.“ Ohne Bild endet der Satz nach „abgemischt.“ (`gesang-hoeren.mjs`, 1. Januar 2027). Am Bild: drei Zeilen, nichts rollt, bei 412 und bei 360 Punkten Breite |
| M8 | am Emulator (Android 15, Läufe 24 und 25, 1. Januar 2027): ein HEIC-Foto über Androids Fotoauswahl, danach als JPG mit 1200 × 1600 Punkten im Projekt |
| M9 | Musik mit einem Tipp heraus, ein Bild mit dem Kreuz in „Deine Bilder“, beides über „Rückgängig“ zurück; jede Fläche ab 48 × 48. Unter „Ändern“ das letzte Bild herausgenommen: zurück in „Ändern“, die Zeile „Deine Bilder“ ist weg |
| M10 | drei Bilder, je zwei Felder, getippt wie am Handy: alles steht noch da, nachdem der Bildschirm zu und wieder auf war. 3 Bedienelemente (die Liste zählt als eins), kein Fachwort, Kontrast mindestens 5,5 : 1 |
| M11 | zwölf Lagen ohne Untertitel (vier Anordnungen, drei Formate): 1,2 bis 6 % der kürzeren Seite hoch, ganz im Rahmen; kurz vor dem Bild kein Unterschied. 72 Lagen mit Untertiteln (vier Stile, drei Plätze, quer, quadratisch und hochkant): nie unter ihnen, nie tiefer als 81 % |
| M12 | „Hut“ und „New York“ je 0,12 s vor dem Wort; „Zebra“ fällt nicht, das Bild ist trotzdem dabei. Nachträglich „Sofa“: zieht um. Am fertigen Clip „Garten“: zieht um, und die Vorschau zeigt das Bild mit seiner Quelle |
| M13 | gespeichert und geöffnet gleich; im zweiten Clip einer Reihe „Fahrrad: Reuters“ |
| M14 | zwei Bilder geladen: „Deine Bilder“ geht auf, beide Karten ganz zu sehen; ein drittes dazu: geht wieder auf, das neue ist zu sehen; nach der Musik bleibt Schritt 2 stehen |

### Härtung des Repos (`tools/ci/haertung.py`)

| Nr. | Ergebnis |
| --- | --- |
| C1 | 6 fremde Schritte, alle mit festem Commit; Rechte oben „nur lesen“; ausgecheckt ohne gespeicherten Zugang; kein Wert aus dem Ereignis in einem Befehl; Start nur bei Push und von Hand |
| C2 | Gradle 8.14.7 und bundletool 1.18.3 mit Prüfsumme; Sprachmodelle wie bisher; playwright-core mit fester Fassung und Prüfsumme. Die Startdatei von Gradle im Repo stimmt mit der amtlichen Prüfsumme überein |
| C3 | sechs Rechte, eine Tür nach außen |
| C4 | wie beschrieben |
| C5 | 0 Funde in 160 Dateien; 0 Funde im Verlauf (75 Commits, einmalig durchsucht) |
| C6, C7 | bestanden |
| C8 | 0 Adressen in der gebauten Seite und ihren Bausteinen |

Gegenprobe: 17 absichtlich eingebaute Fehler (loser Schritt, Commit-Text im Befehl, neues Recht, Dateizugriff an, Schlüssel in einer Datei, Schrift aus dem Netz und weitere) findet das Skript alle 17.

### Hintergrund, Laden, Platz (`tools/smoke/hintergrund.mjs`, Chrome mit Handy-Maßen)

Gemessen am zweiten Rechner (siehe unten). Auf GitHub (Lauf 32, Commit bbda097) sind alle Prüfungen ebenfalls
bestanden: G2 verdeckt 351 s, sichtbar 353 s (Grenze 441 s), gleiches Ergebnis (85 Wörter, 25 Karten, 807 Bilder);
L1 2,9 MB für 2,9 MB Ton; L2 0,4 s verdeckt und sichtbar; L4 Abweichung 0, einer 0,25 s, vier 0,16 s; P1 3 Kopien bei
5 Projekten. Die App wurde dort übersetzt und gebaut, Dienst und Rechte stehen in der Paketbeschreibung (G1 im Bau).

| Nr. | Ergebnis |
| --- | --- |
| G1 | im Bau geprüft: Der App-Teil übersetzt, Dienst und Rechte stehen in der Paketbeschreibung. Wirkung am Handy: offen (H8) |
| G2 | verdeckt 386 s, sichtbar 381 s (Grenze 476 s). Gleiches Ergebnis: Schnitte 0,49 bis 2,58 s und 5,33 bis 30,12 s, 86 Wörter, 25 Untertitel-Karten, 807 Bilder, 26,9 s. Das Video besteht die Prüfung der Seite. Unterwegs wurden 1161 Zeitgeber und 2 Bildtakte zurückgehalten |
| G3 | sichtbar 35, verdeckt 37 Meldungen „arbeitet“, je genau ein Ende; Fortschritt 0 % bis 99 %, nie zurück, vier Schritte in Worten; am Ende „Dein Video ist fertig“; der Bildschirm darf danach wieder ausgehen |
| G4 | Bildschirm „Fertig“, das Video lässt sich abspielen (1080 × 1920, 26,9 s) |
| G5 | nach „Abbrechen“ endet die Meldung mit „Schnittplatz wartet auf dich“, nicht mit „fertig“ |
| G7 | gesperrt fertig geworden: 1 Datei in der Galerie, Mitteilung „Dein Clip ist fertig: Er liegt schon in deiner Galerie. Tippen zum Ansehen.“, der Clip bleibt still und läuft los, sobald die App vorn ist; im Vordergrund vor dem Tipp 0 Dateien, nach zwei schnellen Tipps 1 (1. Januar 2027) |
| L1 | 2,9 MB gelesen für 2,9 MB Ton, in 126 Stücken (Datei 94 MB). Erste Messung: 31,2 MB. Liegt der Ton nach jedem Bild, wird weiter fast alles gelesen (368 MB von 389 MB), aber in 204 statt 1284 Zugriffen: Viele kleine Zugriffe waren dort langsamer als wenige große |
| L2 | 0,8 s verdeckt, 0,9 s sichtbar (Grenze 2,9 s). Erste Messung: 79,4 s verdeckt |
| L3 | tippbar, während gelesen wird (Lesen künstlich gebremst); Schritt „Video wird gelesen“, danach beginnt die Automatik von selbst; keine Meldung „ließ sich nicht öffnen“ |
| L4 | vier Decoder gegen einen, 5626 Tonstücke: größte Abweichung 0, kein Loch. Auch gleich: 44,1 kHz Mono, die Vergleichsaufnahme mit Sprache, drei und sieben Abschnitte. Tempo für drei Minuten Ton: einer 0,81 s, vier 0,46 s; mit vierfach gebremstem Prozessor 3,9 s und 2,0 s (Rechner mit zwei Kernen) |
| P1 | 3 Kopien nach fünf Videos, 5 Projekte in der Liste. Erste Messung: 5 Kopien |

### Übergänge (Messlauf, Chrome ohne Grafikkarte)

Gemessen am 9. Dezember 2026, Chrome 158, hier und auf GitHub mit denselben Ergebnissen. In der Spalte „vorher“ die
App vor dieser Runde, nur mit der festgelegten Art je Schnitt.

| Nr. | Ergebnis | vorher | |
| --- | --- | --- | --- |
| Ü1 | bestanden | verfehlt | 15 Übergänge, jeder ab dem ersten Bild nach dem Schnitt, jeder am Ende seines Fensters fertig. Vorher blitzte es auch an Schnitten, die hart sein müssen (kein Abstand der Blitze) |
| Ü2 | bestanden | verfehlt | Überblenden 0, 1, 5, 15, 35, 66, 86, 96, 99, 100 % (größter Schritt 30 %), Schieben und Wisch ebenso, Zoom 122, 116, 110, 107, 104, 102, 101, 100 % (größter Schritt 29 % des Wegs). Blitz klingt in 9 Bildern ab, Schwarzblende 4 Bilder hinein, 5 heraus, Lichtleck 7 Bilder an, 9 ab |
| Ü3 | bestanden | verfehlt | 466 Zähler gelesen, alle richtig. Das alte Bild läuft an fünf Schnitten nachweislich weiter (beim Wisch auch, dort ist der Zähler verwischt), beim Wechsel der Aufnahme bis zum Ende des Materials, danach steht es. An zwei Schnitten steht es, weil sein eigener Übergang noch lief. Vorher stand es an allen fünf (27 Bilder) |
| Ü4 | bestanden | verfehlt | 304 Bilder außerhalb der Fenster, keins mit Rest (höchstens +0,3 über den ruhigen Bildern) |
| Ü5 | bestanden | verfehlt | nirgends Fremdes. Vorher drei Bilder des Wisch: links ein dunkler Streifen von rund 60 Pixeln (6,3 % der Fläche), danach rechts ein Schatten (1,9 und 2,6 %) |
| Ü6 | bestanden | verfehlt | höchstens 1 Blitz je Sekunde, nie rot. Ohne Abstand der Blitze 4 je Sekunde |
| Ü7 | bestanden | verfehlt | über 4 kHz am Schnitt höchstens −83,6 dBFS, sonst −99,8 dBFS. Vorher an 5 von 23 Schnitten ein einzelner voller Abtastwert (bis −14 dBFS) |

Beobachtung ohne Folgen für die Abnahme: Der Encoder von Chrome ohne Grafikkarte übergeht sehr kleine gleichmäßige
Änderungen in glatten Flächen. Im Überblenden fehlen deshalb an manchen Schnitten die ersten Schritte (0,5, 4 und
15 %), das Bild setzt mit 15 bis 35 % ein. Gezeichnet ist es richtig (in der Seite nachgemessen), am Handy kodiert ein
anderer Encoder.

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

### Ganze Sätze (`tools/smoke/ganze-saetze.mjs`, Chrome mit Handy-Maßen)

Gemessen am 18. Dezember 2026 mit derselben Spracherkennung wie auf GitHub (Whisper und Vosk aus der APK 2.0.87), die
Automatik wie im einfachen Weg (Stil Hollywood, ohne Export). Vorher: dieselbe Messung mit dem Stand von `main` (2.0.87).

| Nr. | vorher | jetzt | |
| --- | --- | --- | --- |
| W2 | 1 von 7 Sätzen in der Mitschrift, 12 von 58 Wörtern: Schleife bei „bla bla bla“, danach nichts mehr | 7 von 7, 57 von 58 Wörtern; eine Schleife überwunden | bestanden |
| W3 | 32 von 58 Wörtern weg; von 25,4 s blieben 11,3 s (14 Stellen als Geräusch geschnitten) | alle 58 ganz da; 24,0 s bleiben (3 Pausen geschnitten) | bestanden |
| W4 | 35 von 58 gewollten Wiederholungen ohne Schnitt; 12 von 12 Versprechern | 58 von 58; 12 von 12 | bestanden |
| W5 | Satzenden 20 dB leiser: „bewegt“ hinten angeschnitten (vom Ende 28 % drin); 26 dB: „bewegt“ und „gewartet“ ohne Schluss (0 %); leise Satzanfänge: nichts angeschnitten | alle 61 Wörter ganz da, in allen drei | bestanden |

Die Gegenproben zeigen jeweils den alten Fehler (W2: 1 von 7 Sätzen; W3: 32 Wörter; W5: „bewegt“ und „gewartet“). An den
Aufnahmen A, B und C ohne Änderung schneidet die Automatik genau wie vorher (26,93 s, 18,42 s und 24,71 s bleiben), W1
bleibt bei 93, 90 und 98 %.

### Belichtung und Kontrast (`tools/smoke/belichtung.mjs`, Chrome mit Handy-Maßen)

Gemessen am 18. Dezember 2026. „Vorher“ ist dieselbe Messung ohne `web/app/belichtung.js`, also so, wie `main` (2.0.91)
das Bild misst. Werte ohne Look, B12 mit den Looks der vier Stile.

| Nr. | Bild | Aufnahme | vorher | jetzt | |
| --- | --- | --- | --- | --- | --- |
| B4 | Gegenlicht | Haut 0,35, Wand 0,77 | Haut 0,32 (dunkler), Wand 0,70 | Haut 0,46 (0,9 Blenden heller), Wand 0,80, Schwarz 0,009 | bestanden |
| B4 | Gegenlicht mit Bart | Haut 0,38 | Haut 0,35 | Haut 0,51, Wand 0,80 | bestanden |
| B5 | zu dunkel | Haut 0,38, Weiß 0,64 | Haut 0,36, Weiß 0,63 | Haut 0,56, Weiß 0,90 | bestanden |
| B6 | zu hell | Haut 0,77, Weiß 1,00 | Haut 0,70, Weiß 0,91 (grau) | Haut 0,71, Weiß 1,00 | bestanden |
| B7 | flau | Schwarz 0,169, Weiß 0,78, Haut 0,53 | Schwarz 0,110, Weiß 0,73, Haut 0,48 | Schwarz 0,008, Weiß 0,90, Haut 0,56 | bestanden |
| B8 | gut belichtet (mit und ohne Bart) | Haut 0,57, Wand 0,77, Weiß 0,97 | Haut 0,52, Wand 0,70, Weiß 0,88 | Haut 0,57, Wand 0,77, Weiß 0,97 | bestanden |
| B9 | hell gewollt | Wand 0,93, Haut 0,61 | Wand 0,85, Haut 0,55 | Wand 0,93, Haut 0,61 | bestanden |
| B10 | Nacht | Haut 0,33, Wand 0,21 | Haut 0,45, Wand 0,30 | Haut 0,44, Wand 0,30 | bestanden |
| B10 | dunkler Raum, Gesicht richtig hell | Haut 0,57, Wand 0,21 | Haut 0,73, Wand 0,30 | Haut 0,61, Wand 0,21 | bestanden |
| B11 | dunkle Haut (helles und dunkles Hemd) | Haut 0,31 | Haut 0,28 | Haut 0,40 | bestanden |
| B12 | Looks, 52 Bilder | | | Schwarz höchstens 0,008 angehoben (Doku ausgenommen), fast Schwarzes höchstens 0,006 bunter, keine Farbe vom Look an den Anschlag getrieben | bestanden |
| B13 | Holztisch mit Tasse | Mitte 0,44 | 0,44 | 0,44; kein Gesicht (Haut im Motiv 0,43, daneben 0,89) | bestanden |
| B14 | Messung und Bild | | | das Gesicht höchstens 0,019 neben dem Ziel der Messung | bestanden |
| B15 | alte Projekte | | | ohne Look 0 von 255 Abweichung; Schwarzpunkt und Mitten bleiben beim Speichern | bestanden |
| B16 | Weißabgleich | | | Weiß 255/255/255 bei allen vier (vorher drückte die Schulter es auf rund 247); fast Weiß getönt und hell (Wärme +0,3: 254/244/232), Mitte bei Wärme +0,3: 133/127/121 | bestanden |
| B17 | Regler „Bildbearbeitung“ | | | 0 %: kein Grader; 100 % gegen vorher 0 von 255 Abweichung (Hollywood mit Schärfe, Korn, Rand und Schein: im Mittel 22,5 Stufen vom Original); 25, 50, 75 %: 5,6, 11,3 und 16,9 Stufen vom Original, höchstens 0,8 neben der Mischung; Vorschau im einfachen Modus 40 %: höchstens 1,0 daneben; Stärke bleibt beim Speichern (0,4 bleibt 0,4; 7, Text und fehlend werden voll); Ersatzweg bei 50 % jeder Filter halb so weit | bestanden |

Die Messung je Video braucht 9 bis 36 ms (40 Vorschaubilder, Chrome ohne Grafikkarte).

Beim ersten Lauf auf GitHub (Lauf 92, Chrome 159 statt 158 am Rechner) fiel B6 durch: Dort schlug der Weißabgleich bei der
überbelichteten Wand an, und die Wand wurde grau (1,00 → 0,96). Daher B16 und der Weißabgleich, der zum Weiß hin ausläuft.
Chrome 159 zeichnet die Messbilder etwas anders (Holztisch: Haut im Motiv 0,17 statt 0,43); alle anderen Prüfungen lagen
dort wie am Rechner.

Ibos Testclips, am Rechner nachgerechnet (die Clips liegen nicht im Repo): je vier Bilder, „Gesicht“ ist der Median der Haut
im Gesicht, Schwarz und Weiß wie oben. „Vorher“ ist 2.0.91.

| | Aufnahme | vorher | jetzt |
| --- | --- | --- | --- |
| Erster Clip (Licht von oben, Gesicht im Schatten), ohne Look | Gesicht 0,38 bis 0,48, Schwarz 0,015 bis 0,021 | Gesicht 0,48 bis 0,55, Schwarz 0,039 bis 0,048 (milchig) | Gesicht 0,51 bis 0,59, Schwarz 0,012 bis 0,024 |
| Erster Clip, Hollywood | | Schwarz 0,050 bis 0,057; 3,5 bis 5,4 % der Bildpunkte mit einer Farbe am Anschlag | Schwarz 0,020 bis 0,029; 0 % |
| Zweiter Clip (helle Wand), ohne Look | Gesicht 0,43 bis 0,52, Weiß 0,91 bis 0,97 | Gesicht 0,41 bis 0,50 (dunkler), Weiß 0,87 bis 0,92 | Gesicht 0,47 bis 0,56, Weiß 0,92 bis 0,97 |
| Zweiter Clip, Hollywood | fast Schwarzes bunt 0,07 bis 0,09 | Schwarz 0,030 bis 0,041, fast Schwarzes bunt 0,11 bis 0,12 (petrol); Weiß 0,90 bis 0,94 | Schwarz 0,020 bis 0,036, bunt 0,07 bis 0,10; Weiß 0,95 bis 0,97 |

### Gesang stimmen (`tools/smoke/gesang.mjs`, Node)

Gemessen am 19. Dezember 2026. „Vorher“ ist der Rechen-Arbeiter aus `web/schnittplatz.html`, also so, wie `main` (2.0.96)
stimmt. Fehler in Cent neben dem Ziel (A = 440 Hz), im Mittel und höchstens, ohne die Töne außerhalb der Tonart. Das Lied
mit den schnellen Läufen hat Atmer in der Phrase; seit der Messgesang dort weich absetzt, ist es gesungen etwas genauer
(18,0 statt 21,2 Cent).

| Lied | gesungen | Natürlich vorher → jetzt | Pop vorher → jetzt | Effekt vorher → jetzt |
| --- | --- | --- | --- | --- |
| Pop (Frauenstimme, C-Dur) | 31,9 / 49,4 | 22,1 / 69,7 → 7,4 / 11,5 | 13,1 / 87,6 → 0,5 / 1,9 | 6,9 / 100,6 → 0,2 / 0,8 |
| tief (Männerstimme, a-Moll, ein weites Vibrato) | 31,7 / 49,2 | 20,1 / 33,8 → 6,7 / 11,0 | 9,4 / 27,2 → 0,6 / 1,4 | 0,2 / 0,4 → 0,1 / 0,2 |
| Töne außerhalb der Tonart | 16,4 / 26,0 | 11,0 / 21,0 → 3,7 / 6,4 | 6,4 / 20,1 → 0,5 / 1,7 | 3,2 / 3,4 → 0,1 / 0,2 |
| schnelle Läufe | 18,0 / 31,9 | 15,3 / 28,4 → 4,3 / 7,8 | 14,3 / 22,7 → 2,7 / 9,0 | 16,3 / 17,0 → 0,1 / 0,2 |
| Zimmer (Hall, Rauschen) | 24,9 / 37,7 | 16,4 / 32,3 → 5,2 / 8,4 | 8,6 / 31,4 → 0,7 / 1,6 | 0,8 / 4,6 → 0,2 / 0,6 |
| hoch (Sopran, E5 bis C6) | 25,4 / 41,1 | 16,5 / 35,2 → 5,7 / 10,0 | 8,3 / 30,1 → 0,5 / 1,0 | 1,9 / 2,7 → 0,2 / 0,5 |
| Bass (G2 bis D3) | 26,9 / 34,8 | 16,3 / 23,7 → 5,6 / 7,0 | 7,2 / 12,3 → 0,3 / 0,6 | 0,1 / 0,2 → 0,1 / 0,2 |
| Liedtext (Konsonanten, Hauch, raue Enden) | 24,8 / 37,2 | 15,1 / 22,3 → 5,4 / 8,7 | 6,6 / 9,5 → 0,6 / 2,2 | 0,5 / 2,1 → 0,2 / 0,3 |
| gesungene Zeilen zwischen gesprochenen Sätzen | 26,5 / 35,3 | 16,0 / 21,4 → 6,3 / 8,8 | 7,0 / 9,2 → 0,7 / 2,6 | 0,2 / 0,6 → 0,1 / 0,3 |

Vibrato bei Natürlich und Pop 0,98- bis 1,08-mal so tief wie gesungen (I3), bei Effekt höchstens 4,7 Cent Wackeln (I4).
Anschleifen bleibt zu 86 bis 96 % (I5). Fis und B in C-Dur: vorher 78 und 76 Cent zum Nachbarton gezogen, jetzt 0,0 und
0,5 Cent daneben (I6). Kurzer Lauf: vorher G-Dur und Stimmung −16 Cent, jetzt alle Halbtöne und 440 Hz (I7). 0 Klicks,
Pegel −1,0 bis +0,9 dB; um 5 Cent verschoben 2,74 dB von derselben Stimme, so gesungen, entfernt, vorher 3,17 dB
(unbearbeitet 2,21 dB, I8). Untersuchen und Stimmen höchstens 0,4 s je 10 s Gesang (I9). Erzeugte Zweitstimme (Terz
darüber): jetzt jede Note höchstens 1,9 Cent daneben, vorher eine 199 Cent, also zwei Halbtöne daneben (I10).

Zweite Runde. Stand von PR #31 heißt: die Korrektur vom 18. Dezember, mit demselben Messgesang gemessen.

- **Liedtext** (I11): Natürlich 5,4 / 8,7, Pop 0,6 / 2,2, Effekt 0,2 / 0,3 Cent, 0 Klicks, keine Sprünge.
- **Abfallen am Ende** (I12, drei Töne mit rauem Ende), so weit zurück zum Ton gezogen: Natürlich jetzt 1,1, 7,5 und
  3,9 Cent, Pop 2,5, 12,5 und 10,1. Stand von PR #31: 30, 27 und 35 bzw. 52, 50 und 65. `main`: 5, 26 und 10 bzw. 9, 46
  und 13.
- **Gesprochene Sätze** (I13), Tonhöhe der Silben verändert, im Mittel und 95 %: Natürlich und Pop jetzt 0,0 / 0,0.
  Stand von PR #31: 14,7 / 25,6 und 19,1 / 34,0. `main`: 13,5 / 21,9 und 21,8 / 37,6. Effekt jetzt 44,8 / 97,7, so
  gewollt. Die gesungenen Zeilen dazwischen: Pop 0,7 / 2,6.
- **Musik im Mikrofon** (I14): Untertöne jetzt in keinem Lied; vorher (`main` und PR #31, dieselbe Tonhöhe) 111 von 685
  gesungenen 10 ms bei Musik 15 dB unter der Stimme, 457 bei 10 dB. Die Stimme allein nach dem Stimmen (Pop), im Mittel
  und höchstens: 15 dB jetzt 2,7 / 22,3, 10 dB 3,5 / 22,3. `main`: 16,4 / 87,3 und 16,3 / 85,3, dabei Töne bis 38 Cent
  schlechter als gesungen. Stand von PR #31: 2,7 und 3,0 im Mittel; sie stimmte dort den Unterton, und der trug dieselbe
  Verstimmung wie die Stimme. Jetzt ist kein Ton schlechter als gesungen. Der Ton mit 22,3 Cent ist ein „i“ auf H4: Dort
  klingt die Musik lauter als die Stimme, die App findet sie nicht und lässt den Ton, wie er gesungen ist. Wo nur Musik
  klingt, ist das Ergebnis gleich dem Eingang.
- **Drei Minuten** (I15): 178 s in 3,7 s untersucht und gestimmt, vollständig, Pegel −0,6 bis +0,5 dB.

Dritte Runde (23. Dezember 2026): die Stärke stufenlos. Töne: Fehler im Mittel in Cent. Vibrato: Tiefe nachher im
Verhältnis zur gesungenen. Anzeige: die Abweichung „gestimmt … Cent“, die der Bildschirm nennt (Abstand der geglätteten
Tonhöhe zum Ziel; sie zählt auch das Wandern im Ton und liegt darum über dem Fehler der Mitte).

| Stärke | 0 % | 20 % | 40 % | 60 % | 75 % | 80 % | 85 % | 90 % | 95 % | 100 % |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Pop: Töne | 31,9 | 17,4 | 7,4 | 1,7 | 0,5 | 0,4 | 0,4 | 0,4 | 0,3 | 0,2 |
| Pop: Vibrato | 1,00 | 1,01 | 1,03 | 1,04 | 1,05 | 0,88 | 0,72 | 0,55 | 0,38 | 0,22 |
| Pop: Anzeige | – | 15,3 | 6,7 | 2,6 | 2,0 | 1,6 | 1,2 | 0,9 | 0,5 | 0,3 |
| tief: Töne | 31,7 | 16,8 | 6,7 | 1,4 | 0,6 | 0,4 | 0,3 | 0,2 | 0,1 | 0,1 |
| tief: Vibrato | 1,00 | 1,01 | 1,02 | 1,03 | 1,04 | 0,87 | 0,71 | 0,54 | 0,37 | 0,21 |
| Liedtext: Töne | 24,8 | 13,4 | 5,4 | 1,3 | 0,6 | 0,6 | 0,5 | 0,3 | 0,2 | 0,2 |
| Liedtext: Vibrato | 1,00 | 1,01 | 1,02 | 1,03 | 1,04 | 0,87 | 0,71 | 0,54 | 0,37 | 0,21 |
| Zimmer: Töne | 24,9 | 13,1 | 5,2 | 1,0 | 0,7 | 0,5 | 0,4 | 0,3 | 0,3 | 0,2 |
| Zimmer: Vibrato | 1,00 | 1,00 | 1,01 | 1,03 | 1,03 | 0,87 | 0,70 | 0,55 | 0,39 | 0,24 |

Auf jeder Stufe 0 Klicks, Pegel innerhalb ±1,5 dB (I16). Der Rest bei 100 % (0,2-mal) ist die Grenze der Messung, nicht
Vibrato: Effekt lässt höchstens 4,7 Cent Wackeln (I4). Bei 0 % ist das Ergebnis Abtastwert für Abtastwert der Eingang,
bei 100 % dasselbe wie der Stil Effekt (I17). Ein Ausschnitt, gestimmt über die Nachricht der Vorschau, unterscheidet
sich von derselben Stelle im ganzen Lied um −178 bis −182 dB, also nur um die Rundung der Zahlen; kein Abtastwert weicht
um mehr als 0,0001 ab (I18). Die Zahl für die Anzeige stand vorher beim Effekt zu hoch (8,7 statt 0,3 Cent): Sie verglich
die geglättete Tonhöhe mit einer Korrektur, die das Vibrato schon herausnimmt.

Runde vom 23. Dezember 2026 (die Regeln für echte Stimmen, I33): Am Messgesang ändert sich wenig, alle I1 bis I18
bestehen weiter. Natürlich 3,7 bis 7,3 Cent im Mittel (höchstens 11,4), Pop 0,4 bis 0,6 (höchstens 1,9), Effekt 0,1 bis
0,2 (höchstens 0,8); schnelle Läufe bei Pop 2,0 / 7,3 statt 2,7 / 9,0. Anschleifen bleibt zu 94 bis 101 % (vorher 86 bis
96 %), weil die Korrektur des Wanderns ruht, solange die Stimme unterwegs ist. Abfallen am Ende: Natürlich 0,8, 6,8 und
3,4 Cent zurückgezogen, Pop 2,0, 8,2 und 2,5 (vorher 2,5, 12,5 und 10,1). Fis und B in C-Dur 0,7 und −0,3 Cent daneben,
Zweitstimme höchstens 2,2. Der eine Halbtonschritt im Messgesang, dessen Mitten unter 75 Cent auseinander liegen (Fis
8 Cent zu hoch, danach G 20 Cent zu tief), bleibt zwei Töne: Beide Teile sind lang. Der Knack am Ende eines Tons fiel
hier auf: Mit den neuen Regeln lagen die Marken im Bass-Lied um Bruchteile anders, und I8 zählte einen Klick, bis der
Tonhöhenwandler stetig überging.

### Gesang hören (`tools/smoke/gesang-hoeren.mjs`, Chrome)

Gemessen am 23. Dezember 2026, alle I19 bis I29, I36 und I37 bestanden (der Lauf dauert gut zehn Minuten, davon fünf für
das zweimalige Berechnen des Videos; die Zeiten aus drei Läufen). Die Werte unten sind die der zweiten Runde; wo sie
sich durch die Regeln für echte Stimmen geändert haben, steht der Wert davor dabei.

- **Öffnen** (I19): Vorschau bereit nach 0,7 bis 0,9 s (Stelle 10,7 s, gestimmt in 0,6 s); „Deine Töne liegen im Mittel
  28 Cent neben dem Ton, gestimmt 2 Cent.“
- **Abspielen und umschalten** (I20): Original und Bearbeitet je −14,0 LUFS, Spitze 0,61; das Original läuft mit der
  gelesenen Aufnahme gleich (1,000).
- **Regler** (I21): bewegt auf 92 %: Zahl, Name und Bild nach höchstens 0,2 s (die Linie im Bild im Mittel 9,6 Cent
  anders, ihr Weg auf und ab 3546 statt 5041 Cent); losgelassen: mit genau 92 % gestimmt nach 0,8 bis 1,4 s, spielt weiter.
- **Der Ton folgt dem Regler** (I36, gezogen ohne loszulassen, es läuft dabei): auf 55 % zu hören nach 0,9 s, auf 30 % nach
  0,5 s (aus drei Läufen: 0,2 bis 1,2 s; am längsten, wenn die Vorschau gerade für den Vorrat stimmt); zurück auf 55 %
  nach 4 ms. Ruht der Regler, sind die Nachbarn (50 und 60 %) nach 2,2 s bereit; auf 60 % und auf 52 % danach je 1 bis
  2 ms. Zwölf Werte quer über den Regler in 0,4 s, am Ende 70 %: zu hören nach 0,4 s. Vorrat 9 Fassungen; das Projekt
  blieb bei 75 %.
- **Genauigkeit in der App** (I22, die gestimmte Stimme vor der Mischung, im Mittel / höchstens): gesungen 32,0 / 49,4
  Cent; 40 % 7,1 / 11,5; 75 % 0,5 / 2,4; 90 % 0,3 / 1,3 mit Vibrato 0,55-mal; 100 % 0,2 / 0,8 mit 0,22-mal. Das sind die
  Werte des Arbeiters allein (I16), obwohl der Ton hier einmal als AAC verpackt und wieder gelesen ist.
- **Vorschau gegen fertiges Video** (I23, bei 90 %): Gleichlauf der Wellenform 0,9997, Pegel 0,01 dB anders, kein Ton mehr
  als 2,4 Cent anders (vor dieser Runde 0,6; die Wellenform gleicht sich wie vorher, die Grenze ist 3), Vibrato 0,51 und
  0,51. Beim Berechnen stehen da: „Stimmen erkennen“, „Aufnahmen übereinanderlegen“, „Gesang stimmen und abmischen“,
  „Farbe und Schnitt“, „Prüfen und Video fertig machen“.
- **Zurück, Etwas ändern, von Hand** (I24 bis I26): wie verlangt; das Sprechvideo wird „gesang“ mit den gemerkten 90 % und
  wieder „sprache“. „Gesang stimmen“ steht bei Gesang als erste Zeile (vor der Bildbearbeitung), beim Sprechvideo als
  letzte (nach Bildbearbeitung, Ton am Schnitt, Untertitel prüfen).
- **Regler vor der Vorschau** (I27): geöffnet bei 90 %, im selben Augenblick auf 40 % gestellt (die Vorschau hat noch
  nichts gerechnet): Die Vorschau kommt mit 40 %, „… gestimmt 7 Cent“. Vorher blieb sie bei 90 %, während Regler und
  Projekt 40 % sagten, bis man den Regler noch einmal bewegte.
- **Stimme gilt als gesprochen** (I28): „Gesang nicht gestimmt · Die App hat keinen Gesang erkannt.“ → „Trotzdem stimmen“
  → Regler 90 %, Tonart und Stimmung wie nach „Als Gesang bearbeiten“, 82 von 100 Bildern mit Stimme (je 10 ms) gestimmt.
  Das Sprechvideo hat keine gehaltenen Töne; statt einer Zahl steht da: „In dieser Aufnahme hört die App keine
  gehaltenen Töne. Darum kann sie nicht sagen, wie weit du neben dem Ton liegst.“ „Zurück“: wieder aus. Am gesungenen
  Video ergibt die Rechnung dieselbe Tonart wie die Planung (C-Dur, Sicherheit 0,854).
- **Echtes gesungenes Video** (I37, eine Stimme aus vocadito, 9 s): als Gesang erkannt (0,76), gestimmt, „Gesang
  gestimmt: 90 % (Deutlich)“ mit der gemerkten Stärke; die Vorschau spielt; bei 75 %: „Deine Töne liegen im Mittel 22 Cent
  neben dem Ton, gestimmt 6 Cent.“ Bis zu dieser Runde hielt die App dieselbe Aufnahme für gesprochen (0,23).
- **Bedienung** (I29): fertiges Video 1 gelber Knopf, 7 Bedienelemente; „Gesang stimmen“ mit Regler 1 und 6; „Etwas
  ändern“ bei Gesang 1 und 4; „Gesang stimmen“ beim Sprechvideo und bei der Stimme, die als gesprochen gilt, je 1 und 2;
  nirgends ein Fachwort, keine Tippfläche unter 48 × 48.

Verständlichkeit der Texte auf den neuen Bildschirmen, von Hand mit der Formel aus E5 gemessen (Wiener Sachtextformel,
Grenze dort 7): Einleitung −1,2, Hinweis zu „Original“ und „Bearbeitet“ 5,0 (vorher 10,5: „Original: wie aufgenommen.
Bearbeitet: wie im fertigen Video.“), die Stufen Aus 2,3, Natürlich 3,2, Pop 5,2, Deutlich 6,8, Effekt 3,6 (vorher 7,7),
die Zeile mit der Abweichung 0,5, ohne gehaltene Töne 1,9, die Bildschirme zum Einschalten von Hand höchstens 3,8. Der
Satz unter dem fertigen Video („Als Gesang erkannt: gestimmt und abgemischt.“) hat 8,8: fünf Wörter, drei davon lang.

Mit eigenen Proben dazu gemessen (nicht im Lauf): ein Lied von 63 s: öffnen 0,6 s, andere Stärke 0,5 s, andere Stelle
0,6 s, das Ziel allein (für das Bild beim Bewegen) 23 ms; dasselbe Lied mit Rauschen (die App entrauscht): öffnen 1,8 s,
danach 0,5 s; zwei Stimmen (A cappella aus zwei Videos): öffnen 1,1 s, andere Stärke 0,8 bis 1,0 s. Alles auf zwei Kernen
ohne Grafikkarte.

### Gesang, echte Stimmen (`tools/smoke/gesang-echt.mjs`, Node)

Gemessen am 23. Dezember 2026, alle I30 bis I35 bestanden (der Lauf dauert eine halbe Minute). Drei Stimmen aus vocadito:
Nummer 1 (33 s, Tagalog, mit den Noten zweier Musiker: 59 und 64 Töne), Nummer 10 und Nummer 14 (9 und 12 s, Englisch).
„Hauptversion“ ist 2.0.100, von Hand mit denselben Maßen gemessen.

- **Erkennen** (I30, I31): die drei Sänger 1,00, 0,76 und 0,84 (Gesang ab 0,5); in Ausschnitten von 8 s mindestens 0,83;
  mit Rauschen, Telefonklang, Hall oder langsamer abgespielt mindestens 0,65. Echte Sprache 0,04 und 0,00, die vier
  künstlichen Stimmen 0,00; mit Hall und langsamer höchstens 0,04.
- **Gegenprobe** (I32): Die Regel davor gibt den drei Sängern 0,78, 0,23 und 0,27 und hält zwei für Sprecher. Von allen
  sieben echten Aufnahmen (vier davon nicht im Repo) waren es drei.
- **Keine erfundenen Tonschritte** (I33): Bei 40 und 75 % keine Stelle, an der sich die Korrektur schneller ändert als
  die Stimme (größte Änderung dort, wo die Stimme sich kaum bewegt: 32 Cent in 80 ms; Grenze 50), und kein Ton mit
  Schritt (größte Änderung in einem gehörten Ton: 33 Cent in 100 ms; Grenze 40). Hauptversion bei 75 %: 6 Stellen, und
  8 von 59 Tönen mit Schritt; bei 40 %: 2 Stellen und 4 Töne.
- **Wo die Töne landen** (I33): Gesungen liegen 27 von 59 Tönen höchstens 25 Cent neben dem Ton, den der erste Musiker
  gehört hat (46 %), gestimmt mit 75 % sind es 50 (85 %), mit 40 % 48. Am zweiten Musiker gemessen: 32 von 64, gestimmt
  56 und 55. Fünf Töne liegen danach weiter weg als gesungen: Sie sind fast genau zwischen zwei Halbtönen gesungen, die
  Tonart entscheidet, und der Musiker hat den anderen Nachbarn gehört. Die Hauptversion trifft gleich viele Töne (50 und
  57); die Runde macht das Stimmen nicht genauer, sondern natürlicher.
- **Gegenprobe** (I34): Ohne die drei Regeln 5 Stellen und 7 Töne mit Schritt.
- **Klang** (I35, bei 75, 90 und 100 %): Der Tonhöhenwandler trifft im Mittel auf 1,6 bis 3,5 Cent, was er soll; 0
  Klicks; Pegel im Mittel −0,1 bis 0,0 dB (äußerste −1,7 und +0,6); Perioden um 0,003 gleichmäßiger; Klangfarbe im Mittel
  höchstens 2,3 dB anders. Die Abweichung, die die App anzeigt, bei 75 %: 21 → 4 Cent, 22 → 6 und 31 → 6.

Mit eigenen Proben dazu gemessen (nicht im Lauf), alle sieben echten Aufnahmen bei 75 %: Stellen, an denen sich die
Korrektur schneller ändert als die Stimme, bei drei Schwellen (50 Cent, wo die Stimme höchstens 30 geht; 35 und 20; 25
und 15): Hauptversion 6, 9 und 16; jetzt 0, 1 und 1. Die Tonhöhe der App selbst stimmt an allen sieben mit einem
unabhängigen Messer überein (99 bis 100 % der Bilder auf 50 Cent, im Mittel 1 bis 5 Cent Unterschied, keine Oktavfehler).

### Ändern und Rückfragen der Regie (`tools/smoke/aendern.mjs`, Chrome mit Handy-Maßen)

Gemessen am 31. Dezember 2026 hier (Chrome 158 ohne Grafikkarte, 412 × 915), alle 48 Prüfungen bestanden; auf GitHub ebenso (Läufe 119 und 121; dort folgt das Bild nach 245 bis 288 ms, die Zeile bei „Raus“ nach 27 ms). Das Video macht der Lauf selbst: Eine künstliche
Stimme (espeak-ng) spricht elf Sätze mit 0,7 s Pause dazwischen, als Bild ein Testbild; 29,1 s. In der Mitschrift stehen
fünf Ansagen: „Regie: mach das irgendwie lila.“ (nicht verstanden), „Das war nichts.“ und „Das kommt wieder raus.“
(vielleicht eine Ansage), „Regie: Zeitlupe.“ (kann die App noch nicht), „Regie: das eben raus.“ (verstanden).

| Nr. | Ergebnis |
| --- | --- |
| RF1 | Unter dem fertigen Clip steht als Erstes „Die Regie hat vier Fragen“; die Karte ist gelb, „Video sichern“ grau. Bis zur Antwort sind „Das war nichts.“ und „Das kommt wieder raus.“ im Video, die nicht verstandene und die verstandene Ansage heraus |
| RF2 | „Frage 1 von 4“, „Nicht verstanden“, das Gehörte wörtlich. Die Ansage steht von 2,96 bis 5,05 s in der Aufnahme, gespielt wird von 2,36 bis 5,55 s, dann hält es an. Der Knopf im Bild spielt noch einmal; solange es läuft, ist er ausgeblendet |
| RF3 | „Rausschneiden“ bei „Das war nichts.“: Nach dem neuen Rechnen fehlen die Ansage und der Satz davor. „Drin lassen“ bei „Das kommt wieder raus.“: Der Satz bleibt |
| RF4 | „Nicht verstanden“ bietet „Zurück ins Video“, „Raus lassen“ und „Selbst schneiden“ |
| RF5 | „Raus lassen“, dann Zurück: keine Rückfrage, das fertige Video gilt weiter, die Karte nennt noch drei Fragen. Neu gerechnet wird erst nach „Rausschneiden“ |
| RF6 | Nach dem neuen Rechnen 0 Fragen, unter dem Clip steht „Deine 5 Ansagen: 2 umgesetzt und 3 nicht“, „Video sichern“ ist wieder gelb; drei Antworten sind für dieses Video gemerkt |
| RF7 | Fertig mit Karte: 1 gelber Knopf, 6 Bedienelemente; die Frage: 1 gelber Knopf, 5 Bedienelemente; keine Fachwörter, alles mindestens 48 × 48 |
| AE1, AE2 | Schnitt, Text, Bild, Ton, Mehr; der Schnitt ist offen. Das Bild ist 163 × 290 Punkte und endet bei 360, das Blatt beginnt bei 374 |
| AE3 | 11 Zeilen für 11 Sätze, in der Reihenfolge der Aufnahme: fünf mit Zeit und „Raus“, sechs durchgestrichen („Ansage an die Regie“ viermal, „Auf deine Ansage“ zweimal) |
| AE4 | Satz von 10,54 bis 12,87 s; gespielt von 10,46 bis 13,00 s; der zweite Tipp hält bei 10,79 s an |
| AE5 | „Raus“ beim letzten Satz: nach 315 ms durchgestrichen, 11,47 → 9,23 s (der Satz allein dauert 1,87 s), das Video endet 0,16 s nach dem letzten Wort. „Zurück“: wieder 11,47 s. Mitten im Video bleibt zwischen den Nachbarn 0,25 s; größte Lücke im ganzen Video 0,3 s. Der letzte Satz bleibt: „Ein Satz muss im Video bleiben.“ |
| AE6 | Der auf die Ansage hin geschnittene Satz kommt mit „Zurück“ wieder; ein selbst herausgenommener steht als „Von dir rausgenommen“ da |
| AE7 | Platz „Oben“ nach 167 bis 196 ms im Bild (0,739 → 0,2), „Groß“ nach 190 bis 194 ms (68 → 82); zwei Läufe |
| AE8 | „Mein Garten“ steht sofort im Projekt, unter den Untertiteln bei 0,4 |
| AE9 | „Ganz nah“: 1,34-fach, Höhe 0,42, nach 162 bis 217 ms im Bild |
| AE10 | Beitrag 1080 × 1350 (Bild 277 × 346), Quadrat 1080 × 1080 (346 × 346), Quer 1920 × 1080 (380 × 214), Hochkant 1080 × 1920 (195 × 347); das Bild bleibt über dem Blatt |
| AE11 | „Rauschen entfernen: Stark“ setzt die Stärke 0,85 |
| AE12 | Neuer Stil (TikTok), die Automatik rechnet neu: Der zurückgeholte Satz ist drin, der herausgenommene heraus, die Antworten an die Regie gelten; Untertitel bei 0,2, Ausschnitt 1,34, Überschrift „Mein Garten“, Rauschen 0,85; das Video ist 1080 × 1920 und 10,57 s lang wie die Zeitleiste |
| AE13 | Ohne Änderung geht Zurück ohne Frage. Mit Änderung: „Änderungen verwerfen?“ mit „Weiter ändern“ (bleibt) und „Verwerfen“ (Projekt wie vorher) |
| AE14 | Bedienelemente: Schnitt 4, Text 7, Bild 6, Ton 7, Mehr 6; je 1 gelber Knopf. Mit offener Tastatur (Höhe 560) steht das Feld bei 377 bis 425 im sichtbaren Bereich 326 bis 476, der Knopf endet bei 538. Handy quer (915 × 412): Bild 185 × 329 links, Blatt daneben ab 403, „Übernehmen“ endet bei 390 |
| AE15 | „Das ist mein“ → „Probewort ist mein“, mit „Fertig“ statt Haken: gilt |
| AE16 | zwei Wörter mehr in einer Zeile über einem Schnitt: alle im Video, das herausgeschnittene „ist“ bleibt zurückholbar |
| AE17 | 10,57 → 8,00 → 10,57 s mit einem Tipp; unter dem Clip „0:08“ bei einer Datei von 8,00 s und „Zwei Sätze hast du rausgenommen.“ |
| AE18 | zurückgeholt und wieder heraus: 10,57 → 10,57 s, der Satz daneben bleibt |
| AE19 | abgebrochen: Stil Doku und „Normal“ bleiben gewählt, „Neu berechnen“ startet die Automatik damit |
| GS6, GS7 | Kein Knopf über 18 Zeichen; Abstände in den Bereichen 0, 2, 8 und 16 |
| GS17 | Finger auf einem Reiter: nach 150 ms heller (1,12-fach) und kleiner (0,94-fach); ohne Finger wieder wie vorher |
| GS22 | 96 Punkte am Anfang der Liste gezogen, der Inhalt gibt 18 nach und federt zurück |

### Ungewöhnliche Videos (`tools/smoke/eingaben.mjs`, Chrome)

Gemessen am 19. Dezember 2026, alle J1 bis J8 bestanden. Gelesen wie gefilmt: gedreht 720 × 1280 (Drehung 270°), quer
1920 × 1080, 60 Bilder/s, wechselnde Bildrate, Ton mono mit 44,1 kHz, Bildschirmaufnahme 1080 × 2400, 4K 2160 × 3840,
0,8 s kurz und ohne Ton, jeweils Länge und Ton höchstens 0,1 s daneben (J1). Gedreht steht das fertige Video richtig herum
(J2), quer wird es 1080 × 1920 (J3), ohne Ton „Es musste nichts raus.“ (J4). Abgeschnittene Datei: Der Kopf verspricht 10 s,
lesbar sind 3,10 s, die App nimmt 3,09 s, der Ton reicht bis 3,2 s, und die Meldung sagt „ist nur bis 0:03 vollständig“
(J5; vorher ein Video von 1,1 s). Ohne Index nach 1 s ein eigener Bildschirm (seit dem 1. Januar 2027: „Das Video geht nicht auf“; „Weitermachen“ am Start öffnet das Video von vorher, und was ohne Video liegen blieb, liegt auch nach einem Neustart nicht unter dem nächsten). Tondatei: „Das ist eine Tondatei, kein Video.“, das nächste Video beginnt ohne Musik (J6).
HEVC: nach 1 s „Das Bild in „hevc.mp4“ kann dieses Gerät nicht lesen. MP4 (H.264) geht immer.“ (J7). Gesang über den
einfachen Weg: „Als Gesang geschnitten, Ton abgemischt.“ (J8; seit dem 23. Dezember 2026 heißt der Satz „Als Gesang
erkannt: gestimmt und abgemischt.“).

### Zweiter Rechner (dieselbe Fassung von Chrome, Intel Xeon mit AVX-512, ohne Grafikkarte)

Alles wie oben, nur B2 **verfehlt**: 9 von 255, Blau kommt als 0, 0, 182 statt 0, 0, 191 heraus. Siehe unten.

### Handy

Offen, das sind die Tests. Die App lief noch auf keinem Gerät unter Messung. Gebraucht werden: die beiden Dateien aus dem Messlauf,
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

### Fassung 3.0: was offen bleibt

- **Am Handy noch nicht gesehen** (H34 bis H36). Gemessen ist in Chrome am Rechner, ohne Grafikkarte. Wie schnell das Bild beim
  Ändern auf einem echten Handy folgt und wie sich „Raus“ und „Zurück“ anfühlen, kann nur jemand mit Handy sagen. Das Zeichen
  ist als Bild geprüft und im Bau der App übersetzt, auf einem Startbildschirm hat es noch niemand gesehen.
- **Die Stimme im Test ist künstlich** (espeak-ng), und die Mitschrift ist vorgegeben. Geprüft wird, was die App mit der
  Mitschrift macht. Ob die Spracherkennung am Handy einen Satz wie „Das war nichts.“ so hört, misst H35.
- **Das Bild beim Ändern ist ein Standbild** aus dem Video, kein laufender Film. Den ganzen Clip sieht man nach „Übernehmen“.
  Einen neuen Stil zeigt das Bild erst nach „Übernehmen“ (die Automatik rechnet dafür neu); das steht dort.
- **Im Schnitt als Text stehen Sätze, keine Pausen.** Wie viel Stille bleibt, regelt weiter „Wie viel rausschneiden?“ unter
  „Mehr“. Eine stille Strecke über 1,5 s nimmt „Raus“ nicht mit (dort wird meist etwas gezeigt).
- **Der letzte Satz eines Videos bleibt.** Wer ein ganzes von mehreren Videos loswerden will, entfernt es in Schritt 2 (M4).
- **Ein Lied hat keinen Schnitt als Text** und keine Rückfragen der Regie (bei Gesang hört die Regie nicht zu).
- **Solange Fragen offen sind, steht unter dem fertigen Clip die gelbe Karte mit den Fragen statt „Deine Ansagen“.** Die Liste mit
  allen Schaltern kommt wieder, sobald jede Frage beantwortet ist (ein Tipp je Frage, ohne Wartezeit, wenn sich nichts ändert).
- **Sieben Regeln der Gestaltung sind am Bild geprüft, nicht gemessen** (GS9, GS12, GS20, GS21, GS24 ganz; GS19 und GS23 zum
  Teil). Eine Messung dafür wäre mehr Aufwand, als die Regel wert ist.
- **Gemerkt wird am Gerät,** je Video, für die letzten zwölf Videos. Wer die Daten der App löscht, wird zu einem alten Video
  wieder gefragt.
- **Musik und Bilder in Schritt 2: am Handy noch nicht gesehen** (H37, M5). Welche Auswahl sich öffnet, bestimmt das Handy. Verlangt
  eine App allein Bilder, übernimmt auf neueren Handys Androids Fotoauswahl die Anfrage (Android Developers Blog, 24. April 2023,
  „GET_CONTENT takeover“); andere Handys bieten ihre Galerie an. Für „Musik“ bleibt es bei der allgemeinen Dateiliste, auf
  Tondateien eingegrenzt. Der Lauf am Emulator macht von beiden ein Bild (nur zum Nachsehen, keine Prüfung). Nachgesehen am
  1. Januar 2027 (Android 15, Lauf 19): „Bilder“ öffnet Androids Fotoauswahl (`PhotoPickerGetContentActivity`), „Musik“ die
  allgemeine Dateiliste (`documentsui`, Ansicht „Zuletzt“). Ein Tipp auf „Zurück“ führt aus beiden in Schritt 2 zurück.
- **In einem Lied blendet die App keine Bilder ein.** Bei Gesang legt die Automatik die Aufnahmen als Spuren übereinander, und
  die Regie hört nicht zu; Bilder haben dort keinen Platz. Der fertige Clip sagt es (M7).
- **Bei mehreren Clips wird die Musik für jeden Clip neu gelesen** (jeder Clip ist ein eigenes Projekt, M6). Bei einem langen Lied
  und vielen Clips kostet das je Clip ein paar Sekunden. Die Musik beginnt in jedem Clip von vorn.
- **Ein Satz, zweimal aufgenommen mit einem anderen Haupt- oder Zahlwort**, bleibt zweimal im Video („Die meisten Leute …“, „Die meisten
  Menschen …“): Er sieht aus wie eine gewollte Gegenüberstellung. Ein Tipp auf „Raus“ nimmt einen davon weg.
- **HEIC ist auf einem echten Handy noch nicht gesehen** (M8). Am Emulator (Android 15, Lauf 24, 1. Januar 2027) ging ein HEIC-Foto durch
  Androids Fotoauswahl und stand danach als JPG mit 1200 × 1600 Punkten im Projekt; solange stand oben „Wird hinzugefügt …“.
- **Ein Videoschreiber, der stehen bleibt** (G6), ist am Rechner nachgestellt, nicht an einem Handy erlebt.

### Hintergrund: am Handy noch nicht gemessen (G1, H8)

Dass die App im Hintergrund weiterrechnet, hängt an drei Dingen, die sich hier nicht prüfen lassen: am Dienst im
Vordergrund, an der Sperre für den Prozessor und daran, dass die Ansicht für die Seite sichtbar bleibt. Gebaut ist es
nach den Regeln von Android; ob es auf einem Gerät trägt, zeigt erst H8. Zwei Dinge sind dabei offen:

- **Bild im Hintergrund.** Das Berechnen des Videos zeichnet jedes Bild und kodiert es über die Grafikeinheit. Ob
  Android der Ansicht diese im Hintergrund lässt, ist je Gerät verschieden. Die Seite merkt einen gestörten Kodierer
  und rechnet dann über den Prozessor weiter (langsamer, aber fertig).
- **Strenges Akku-Sparen.** Manche Hersteller (Xiaomi, Huawei, ältere Samsung) beenden Apps im Hintergrund trotz
  Dienst. Dann ist das Projekt gemerkt, der Vorgang beginnt von vorn.

Gemessen ist der schlechteste Fall für die Seite (G2): Sie läuft auch dann durch, wenn sie verdeckt ist. Vor dieser
Runde tat sie das nur zum Teil: Das Laden eines Videos von zwei Minuten dauerte verdeckt 79,4 s statt 1,1 s, weil die
Seite zwischen den Tonstücken mit Zeitgebern wartete (L2).

### Laden: am Handy noch nicht gemessen (H9)

Gemessen ist in Chrome am Rechner, wie viel die Seite liest, wie sie wartet und wie schnell sie den Ton liest (L1, L2,
L4). Wie schnell ein Handy das tut, zeigt erst das Gerät.

Ehrlich zum Tempo: Dass weniger gelesen wird (L1), hat das Laden am Rechner **nicht** schneller gemacht. Die Zeit steckt
im Schritt „Ton lesen“, und dort nicht im Lesen der Datei und kaum im Rechnen, sondern im Weg der Tonstücke durch den
Decoder: Jedes läuft einmal über den Hauptfaden der Seite (drei Minuten Ton: 1,0 s, davon 0,19 s Arbeit). Mehrere
Decoder nebeneinander teilen sich dieses Warten (L4). Das ganze Laden mit vierfach gebremstem Prozessor, auf einem
Rechner mit zwei Kernen (zwei Decoder):

| Video | vorher | jetzt |
| --- | --- | --- |
| 3 Minuten, wie vom Handy | 7,3 s | 6,2 s |
| 10 Minuten, wie vom Handy | 21,2 s | 17,2 s |
| 3 Minuten, Ton nach jedem Bild | 9,9 s | 7,5 s |

Ein Handy hat meist acht Kerne und nimmt vier Decoder; wie viel das dort bringt, ist offen. Was sicher hilft: Niemand
muss mehr auf das Laden warten, „Los geht’s“ ist sofort da (L3), und im Hintergrund kriecht das Laden nicht mehr (L2).
Bleibt es am Handy zu lang, ist der nächste Schritt, den Ton in einem eigenen Arbeiter zu lesen, ganz ohne Hauptfaden.

### Laden: Ton mit Rauschersatz ist nicht Probe für Probe gleich (L4)

Manche Tonspuren (wenig Datenrate, Rauschen, 5.1) lassen den Decoder Rauschen selbst würfeln, statt es zu speichern.
Zwei Decoder würfeln verschieden. Mit mehreren Decodern nebeneinander ist so ein Ton deshalb ab dem zweiten Abschnitt
nicht mehr Probe für Probe derselbe wie mit einem, aber gleich laut und gleich im Klang. Gemessen an rosa Rauschen in
5.1: Abweichung gleichmäßig 20 dB unter dem Ton, an den Grenzen der Abschnitte nicht größer als dazwischen, im ersten
Abschnitt null. Aufnahmen mit Sprache aus einer Kamera sind davon nicht betroffen (gemessen: null).

Daran scheiterte der Bau auf `main` nach dem Zusammenführen (Lauf 33), obwohl derselbe Code in Lauf 32 bestanden
hatte: Die Vergleichsdatei für das Laden enthielt Rauschen mit zufälligem Anfangswert, und der Kodierer von ffmpeg
ersetzte davon mal etwas, mal nichts. Nachgemessen mit sechs Anfangswerten: zweimal Abweichung null, viermal 45 bis
55 dB unter dem Ton, verteilt auf einzelne Stellen, an den Grenzen der Abschnitte null, kein Loch. Die Vergleichsdatei
hat jetzt einen festen Anfangswert und keinen Rauschersatz; dort ist die Abweichung in jedem Lauf null. Was bleibt:
Bei Ton mit Rauschersatz weicht das Laden mit mehreren Decodern um diese Größe von einem Decoder ab. Hörbar ist das
nicht, es ist Rauschen gegen anderes Rauschen gleicher Stärke getauscht.

### Lange Videos: Arbeitsspeicher (H10)

Das fertige Video entsteht im Arbeitsspeicher und wird erst am Ende zur Datei. Dazu kommen der Ton des Rohmaterials
und das Sprachmodell. Wie viel ein Handy davon verträgt, ist nicht gemessen, weder für kurze noch für lange Videos;
je länger das fertige Video, desto mehr. Reicht der Speicher nicht, lädt Android die Ansicht neu („Der Arbeitsspeicher war voll“), das Projekt
ist gemerkt. Abhilfe, falls H10 scheitert: die kodierten Bilder laufend auf den Speicher des Handys schreiben statt
sie im Arbeitsspeicher zu sammeln.

### Hintergrund, Laden, Platz: beim ersten Messen

Erste Messung dieser Runde, vor den Korrekturen, mit dem Stand von `main` (Regie per Ansage):

| Nr. | Erste Messung | Jetzt |
| --- | --- | --- |
| L1 | 31,2 MB gelesen für 2,9 MB Ton (Datei 93 MB): je Tonstück mindestens 256 KB, meist Bild. Liegt der Ton nach jedem Bild (so schreibt es ffmpeg), waren es 335 MB von 389 MB | 2,9 MB |
| L2 | 79,4 s verdeckt, 1,1 s sichtbar | 0,9 s und 0,9 s |
| L3 | „Los geht’s“ gesperrt, bis das Video gelesen war; davor stand rund eine Zehntelsekunde „Dieses Video ließ sich nicht öffnen“ | sofort tippbar, keine falsche Meldung |
| P1 | 5 Kopien nach fünf Videos, ohne Grenze | 3 |
| L4 | (neu) beim ersten Messen an zusammengefügten Videos falsch: Ton verschoben und Löcher von 20 ms an den Grenzen der Abschnitte, weil die Zeitangaben solcher Dateien springen und ein Decoder allein das übergeht | solche Dateien liest ein Decoder allein; sonst Probe für Probe gleich |
| G3 | (neu) Der Fortschritt lief beim ersten Messen einmal zurück: zwischen Lesen und Zuhören von 2 % auf 0 % | läuft nie zurück |

### Ganze Sätze: was offen bleibt

- **Gemessen mit künstlicher Stimme.** espeak-ng spricht „bla bla bla“ gleichförmiger als ein Mensch. Ob Whisper bei Ibos
  Stimme in eine Schleife gerät, zeigt erst das Handy (H24). Die Rücknahme greift bei jeder Schleife, gleich wodurch.
- **Whisper schreibt Wiederholungen nicht immer vollständig.** Aus sechs „bla“ wurden fünf. Das sechste bleibt trotzdem im
  Video, weil es im selben Stück Sprache liegt wie die anderen; nur im Untertitel fehlt es.
- **Ein doppeltes Wort nach einem Zögern** („Das Video … Video ist fertig“) gilt weiter als Versprecher, auch wenn es gewollt
  war; ebenso ein doppeltes kleines Wort („ich, ich, ich“). Im fertigen Clip lässt sich jede Stelle einzeln zurückholen (E7).
- **Eine kurze Wendung, nach langer Pause wiederholt** („Das ist neu. … Das ist neu, und …“), gilt als neuer Anlauf; der
  erste Satz fliegt raus.
- **Leise Wörter, deren Grenzen Vosk nicht hört,** schützt der Pausenschnitt weiter nicht (dort sind die Grenzen nur
  geschätzt). Gemessen: Satzenden bis 26 dB leiser hört Vosk. Fällt Vosk aus (zu wenig Speicher), bleibt es wie vorher.
- **Andere Ursachen für fehlende Wörter,** die hier nicht nachzustellen waren, findet erst ein Test mit echten Aufnahmen
  (H24).

### Belichtung: was offen bleibt

- **Dunkle Haut oder Gegenlicht?** Aus dem Bild allein nicht zu unterscheiden: Ein Gesicht bei 0,31 kann dunkle Haut sein,
  richtig belichtet, oder helle Haut im Schatten. Die Automatik hebt deshalb höchstens 0,9 Blenden. Dunkle Haut bleibt so
  dunkel genug (0,31 → 0,40), ein Gesicht im starken Gegenlicht kommt dafür nicht ganz ans Ziel (0,35 → 0,46 statt 0,52).
- **Das Gesicht wird über die Hautfarbe gefunden,** nicht mit einer Gesichtserkennung: Haut im Hauptmotiv zählt, wenn sie
  dort deutlich häufiger ist als im übrigen Bild. Vor einer hautfarbenen Wand (Holz, Ziegel) wird ein Gesicht deshalb
  womöglich nicht erkannt; das Bild wird dann wie ohne Person behandelt (nur ein zu dunkles wird heller).
- **Eine Kurve für das ganze Bild.** Gesicht und Wand trennt nur die Kurve: Die Wand darf höchstens 0,03 heller werden.
  Nur das Gesicht aufhellen wie ein Colorist mit einer Maske geht nicht. Vor einer sehr hellen Wand bleibt das Gesicht
  deshalb etwas dunkler, als es mit Maske ginge.
- **Weißabgleich: die Messung wie bisher (K4).** Neu ist nur, dass er Weiß weiß lässt (B16). Ein Bild mit wenig grauen
  Flächen (das blaustichige Testbild zu A1) korrigiert er weiter nicht.
- **Gewollt:** Die Looks mit Fade (Doku, Matt, Retro, Pastell, S/W weich) heben Schwarz weiter an; das ist ihr Stil.
- **Gemessen an gezeichneten Bildern und zwei echten Clips.** Wie es am Handy an neuen Aufnahmen aussieht, zeigt H26.

### Aus langen Videos kurze Clips: was offen bleibt

- **Am Handy noch nicht gemessen:** wie lange das Durchhören einer Stunde dort dauert. Hier am Rechner (zwei Kerne) dauerte es für
  ein Video von 62 Minuten und 1,9 GB **8 Minuten**; es stand nach 0,4 s da, und der Speicher blieb bei rund 450 MB je Spur stehen,
  statt mit der Länge zu wachsen. Die App nimmt je nach Handy eine bis drei Spuren.
- **Wer spricht, liest die App am Mund ab,** nicht an der Stimme. Dreht sich jemand weg, hält sich die Hand vor den Mund oder ist im
  Bild sehr klein (Gesicht unter 9 % der Bildhöhe), bleibt der Ausschnitt beim letzten oder zeigt das ganze Bild. Gemessen ist es an
  gezeichneten Köpfen und an zwei echten Aufnahmen nebeneinander, noch nicht an einem echten Gespräch.
- **Nur MP4 und MOV.** WebM und MKV gehen weiter den gewohnten Weg als ein Video.

### Leichter Einstieg und mattes Glas: was offen bleibt

- **Am Handy noch nicht gesehen** (H31 bis H33). Gemessen ist in Chrome am Rechner und auf einem Android-Emulator (Android 15,
  Web-Ansicht 124), beide ohne Grafikkarte. Wie flüssig es sich auf einem echten Handy anfühlt, kann nur jemand mit Handy sagen.
- **Android 10:** Dort bleibt der Abstand zu Statusleiste und Knopfleiste wie bisher; das Bild reicht nicht dahinter.
- **Kameras, die Ton in AMR schreiben** (sehr alte Handys, Video „für MMS“, der Emulator): Den liest keine Web-Ansicht. Die App sagt
  „Der Ton in … ließ sich nicht lesen“ und schneidet das Video ohne Ton.
- **Das Glas folgt einem laufenden Clip vier- bis fünfmal je Sekunde,** nicht bei jedem Bild. Bei einem harten Schnitt wechselt die
  Farbe des Glases bis zu eine Viertelsekunde später.

### Gesang: was offen bleibt

- **Echte Stimmen: sieben Aufnahmen, eine davon mit Noten.** Seit dem 23. Dezember 2026 misst `tools/smoke/gesang-echt.mjs`
  an drei echten Stimmen (I30 bis I35). Vier weitere Aufnahmen und Ibos eigene Sprechclips wurden von Hand gemessen und
  liegen nicht im Repo: Die Clips sind privat, bei einer Aufnahme ist die Herkunft unklar, und ohne Noten zeigen die
  übrigen nichts, was die drei nicht zeigen. Die Sammlung, aus der die drei stammen, hat 40 Aufnahmen mit Noten; sie liegt
  auf Zenodo und war von hier aus nicht zu erreichen. Mehr Stimmen mit Noten wären die nächste Messung. Wie es an der
  eigenen Stimme klingt, zeigen H28 und H29 am Handy.
- **Töne genau zwischen zwei Halbtönen.** In der Aufnahme mit Noten liegen 5 von 59 Tönen so (45 bis 50 Cent neben beiden
  Nachbarn). Dort entscheidet die Tonart; die Musiker haben in diesen Fällen teils den anderen Nachbarn gehört. Das kann
  keine Korrektur wissen. Ob ein Ton außerhalb der Tonart „klar getroffen“ ist, entscheidet weiter die Grenze von 40 Cent;
  eine strengere Grenze (30 oder 35) änderte an dieser Aufnahme nichts.
- **Ein eng gesungener Halbtonschritt** (die Mitten höchstens 55 Cent auseinander) wird zu einem Ton. Das ist selten; ein
  Ton, der so weit wandert, ist es nicht. Bei 55 bis 75 Cent bleibt der Abstand, wie gesungen, wenn einer der beiden Teile
  kurz ist: Die Korrektur macht dort nichts besser, aber auch nichts falsch.
- **Kurze Silben, die nur gleiten** (unter 350 ms, nirgends 80 ms ruhig), gelten als gesprochen und bleiben, wie sie sind
  (I13). In echtem Gesang trifft das auch gesungene Silben; in der Aufnahme mit Noten sind es zwei Töne.
- **Musik im Raum.** Läuft beim Singen Musik mit, 12 dB leiser als die Stimme, erkennt die App 4 bis 6 der 7 Sänger; bei
  6 dB nur wenige. Dann hilft „Als Gesang bearbeiten“ unter „Gesang stimmen“ (I26). Lücken in der Tonhöhe zu überbrücken
  oder die Regel zu lockern, brachte mehr Sprache, die als Gesang gilt, und blieb darum draußen.
- **Sehr kurze Aufnahmen** (unter drei gehaltenen Stellen, etwa 3 s) gelten nicht als Lied, auch wenn gesungen wird.
- **Sprache, die als Gesang gilt:** In den Messungen nur gedehnte, gefühlvolle Sätze von wenigen Sekunden mit langem Hall
  (1,4 s) oder in Zeitlupe (0,7-fach), und einzelne Wörter über einem Soloinstrument. Dort hilft „Hier wird gesprochen,
  nicht gesungen“.
- **Wie schnell der Ton dem Regler am Handy folgt,** ist nicht gemessen (H30). Auf dem Messrechner ist eine neue Stärke
  nach rund einer halben Sekunde zu hören; ein Handy rechnet langsamer. Was schon dran war, kommt überall sofort.
- **Zwei Töne einen Halbton auseinander, gegeneinander verstimmt** (etwa C 45 Cent zu tief und danach H 40 Cent zu hoch),
  sind fast derselbe Ton; das kann keine Korrektur trennen. Die Messlieder sind darum nie so verstimmt.
- **Die Stimmung kommt aus dem Gesang, nicht aus der Musik.** Singt jemand sehr genau zu Musik in 432 Hz, erkennt die App
  das; singt jemand ungenau dazu, stimmt sie auf 440 Hz.
- **Musik im Mikrofon ist ein gehaltener Klang in C-Dur** (C3, E3, G3, C4), 15 und 10 dB unter der Stimme. Schlagzeug,
  eine Basslinie oder eine zweite Stimme in der Musik sind nicht gemessen; singt in der Musik jemand mit, kann die App die
  beiden Stimmen nicht trennen.
- **Wo die Musik lauter klingt als die Stimme,** findet die App die Stimme nicht und lässt den Ton, wie er gesungen ist
  (im Messlied ein „i“ auf H4, 22 Cent daneben). Schlechter wird kein Ton.
- **Gesprochenes erkennt die App an der Silbe:** kurz, gleitend, nirgends 80 ms ruhig. Eine gesprochene Silbe, die ruhig
  liegt, wird wie ein Ton gestimmt (höchstens bis zum nächsten Halbton). Effekt stimmt auch Gesprochenes; das ist Absicht.
- **Konsonanten setzen im Messgesang in 12 ms ab und wieder ein.** Eine Stimme, die in einem Abtastwert abbricht, gibt es
  so nicht; dort knackte schon der Eingang.
- **Die Vorschau ist eine Stelle, nicht das ganze Lied.** Sie bringt die Stelle für sich auf die Lautheit des Videos; in
  einem langen Lied gilt die Lautheit dem ganzen Lied, dieselbe Stelle kann dort etwas leiser oder lauter sein. Am Klang
  ändert das nichts.
- **„Original“ ist die Aufnahme ohne alles,** auch ohne Entrauschen, Klang und Hall. Der Unterschied zu „Bearbeitet“ ist
  darum mehr als das Stimmen: Bei 0 % bleiben die Töne, abgemischt wird trotzdem. Der Bildschirm sagt es.
- **Mit Hall lassen sich die Töne der Vorschau nicht einzeln messen** (der Nachhall des Tons davor verschiebt die Messung
  um bis zu 30 Cent). Gemessen wird darum die gestimmte Stimme vor der Mischung (I22) und, dass Vorschau und Video gleich
  klingen (I23).
- **Zwischen 75 und 100 % mischt die App die harte Korrektur anteilig dazu.** Das ist einfacher als die
  „Geschwindigkeit“ bekannter Autotune-Geräte und wirkt ähnlich: je höher, desto ruhiger das Vibrato und desto kantiger
  die Übergänge. Ob 85 oder 90 % an einer echten Stimme schon „bearbeitet“ klingt, entscheidet das Ohr (H29).
- **Von Hand als Gesang:** Die Tonart kommt dann aus derselben Stimme. Hat sie zu wenige gehaltene Töne (unter 4 s),
  stimmt die App auf den nächsten Halbton. Gesprochene Silben lässt sie bei unter 100 % weiter in Ruhe (I13).
- **Die Wahl von Hand kommt nach dem ersten Fertigmachen und gilt für dieses Video, solange die App offen ist.** Die App
  hört erst selbst hinein; hält sie Gesang für gesprochen, rechnet sie nach „Als Gesang bearbeiten“ ein zweites Mal. Eine
  Wahl vor „Los geht’s“ gibt es nicht (der Bildschirm dort soll einfach bleiben). Nach einem Neustart der App hört sie bei
  demselben Video wieder selbst hinein. Kommt das bei echten Stimmen öfter vor, wäre eine Wahl vorab der nächste Schritt.
- **Ein Musikvideo mit eigener Tonaufnahme** hat keine Stimme zum Stimmen (die Tonaufnahme bleibt, wie sie ist); dort gibt
  es die Zeile nicht.
- **Eine verrauschte Aufnahme entrauscht die Vorschau beim ersten Öffnen noch einmal** (ganz, nicht nur die Stelle; so
  gleicht sie dem fertigen Video). Das dauert hier rund 2 % der Länge des Lieds (1,2 s bei 63 s), am Handy länger; so lange
  steht da „Die Stelle wird vorbereitet …“. Danach ist jede Stärke so schnell da wie sonst.
- **Die Zahl „… Cent neben dem Ton“ gibt es nur mit gehaltenen Tönen.** Ein Sprechvideo, das von Hand als Gesang gilt, hat
  keine; der Bildschirm sagt das. Gestimmt wird dort trotzdem, zum nächsten Halbton: alles mit Stimme außer kurzen Silben,
  deren Tonhöhe nur gleitet (I13; im Messvideo 82 von 100 Bildern). Ob das gut klingt, entscheidet das Ohr.

### Zurück zum Kern: was offen bleibt

- **„Wörter oder Satzenden fehlen“ ist nur an Ibos Testvideo geprüft,** und dort erklärt die Regie es. Ob die Pausen-Schnitte seiner Aufnahmen auch ohne Ansagen Wörter kappen, ist nicht gemessen: Die Originalaufnahmen fehlen, und die Spracherkennung läuft nur auf GitHub (dorthin gehören seine Videos nicht). H24 prüft es am Handy.
- **Versprecher schneidet die Automatik weiter** (gestockt, neu angesetzt, doppelt gesagt). Das kann mitten im Satz schneiden; in Ibos Video war es ein wiederholtes „bla“. Seit dem 18. Dezember 2026 geklärt: Das gekürzte „bla“ kam aus der Mitschrift (W2), und gewollte Wiederholungen bleiben (W4).
- **Die Regie ist wieder an (Ibos Entscheidung).** Was sein Testvideo zeigte, gilt damit weiter: Freie Ansagen kann die App nicht; sie bleiben ganz oder als Rest im Video, und wo ein Teil erkannt wird, fehlt ein Stück mitten im Satz. Wer das nicht will, schaltet auf der Regie-Karte aus.
- **In den Profi-Werkzeugen hört die Automatik weiter auf Ansagen.**
- **Die Reihenfolge ist eine Abfolge.** Ein Video mitten in ein anderes zu setzen, geht am Bildschirm nicht (mit eingeschalteter Regie: „Video zwei reinschneiden“).
- **Die Liste zeigt bei Namen vom Handy die Zeit der Aufnahme** („17.12., 15:45“ statt „VID_20…“), sonst den Dateinamen, dazu das erste Bild des Videos. Ob man seine Videos daran erkennt, zeigt H23. Namen anderer Apps („VID-20261217-WA0003“ von WhatsApp, ohne Uhrzeit) bleiben, wie sie sind.

### Ton ohne Sprecher: was offen bleibt

- **Ibos Störgeräusche sind damit nicht behoben.** Sein fertiges Video vom 14. Dezember (108 s) ist ein einzelnes Video mit seiner Stimme; T4 greift dort nicht. Gemessen an diesem Video: In den Sprechpausen liegt durchgehend ein gleichmäßiges Geräusch bis etwa 2,8 kHz, leise Stellen bei rund −35 dBFS, Sprache bei −15 dBFS, also nur etwa 20 dB Abstand, in allen zehn 10-Sekunden-Abschnitten. Ein durchgehendes Geräusch kann die Regie nicht erzeugen, sie schneidet nur. Offen ist, ob es so laut in der Aufnahme steckt oder ob die Stimmbearbeitung es anhebt (bei Ibos erstem Testclip hob sie die leisen Stellen um etwa 7 dB). Dazu fehlt die Originalaufnahme.
- **Was Stufe 0,75 beim Entrauschen mit einer echten Handy-Aufnahme macht, ist nicht gemessen.** An der sauberen Vergleichsaufnahme änderte sie fast nichts (Unterschied 60 dB unter der Stimme). In einem Raum mit Grundrauschen greift sie stärker ein.
- **Ohne Mitschrift erkennt die App nur gleichmäßiges Geräusch.** Musik oder Brandung in einem Video ohne Sprache gilt dann weiter als Sprecher (Untertitel aus, oder das Sprachmodell fehlt). Mit Mitschrift ist der Fall gedeckt.
- **Sehr kurze Aufnahmen mit weniger als acht Wörtern** gelten neben einem längeren Video als „ohne Sprecher“: Sie werden nicht angeglichen und nicht als Stimme bearbeitet. Das ist die sichere Seite; der umgekehrte Fehler dreht Geräusche auf.
- **Die Spracherkennung kann in Geräuschen Wörter hören.** Bekannte Floskeln filtert die App. Acht oder mehr erfundene Wörter in einem Video mit unruhigem Geräusch würden es wieder zum Sprecher machen.
- **Der letzte Schritt hebt jedes Video auf −14 LUFS,** auch eines, in dem niemand spricht: Leise Umgebung wird dann laut (bis +24 dB). Das ist die übliche Ziel-Lautheit und unverändert.
- **Projekte mit Stimme und Musik auf mehreren Spuren** (Profi-Werkzeuge) gehen einen eigenen Weg und sind hier nicht untersucht.

### Ton am Schnitt: was offen bleibt

- **Gehört hat die Töne noch niemand.** Gemessen sind Lautstärke, Anfang, Ende und Lage am Schnitt. Ob sie gefallen, zeigt H18.
- **Ohne Übergang kein Ton.** Ein Video mit nur harten Schnitten bleibt still; der Bildschirm sagt das.
- **Kein eigener Ton aus einer Datei.**

### Härtung: was offen bleibt

- **Die Test-APK ist mit einem öffentlichen Schlüssel signiert.** Datei und Kennwort stehen im Repo ([SECURITY.md](../SECURITY.md)). Für Tests ist das gewollt. Geht die App an andere Leute, braucht die APK am Release einen privaten Schlüssel; der Wechsel verlangt einmal neu installieren (Projekte auf dem Handy gehen dabei verloren).
- **Einstellungen am Repo** ändert kein Skript: Schutz für `main` (kein Überschreiben, kein Löschen), vertrauliches Melden von Lücken, zusammengeführte Zweige löschen. Stand 13. Dezember 2026: alle drei aus.
- **Die Regeln der Seite (CSP) erlauben `unsafe-inline` und `unsafe-eval`.** Die Seite ist eine einzige Datei mit eingebettetem Skript, die Spracherkennung braucht WebAssembly. Enger ließe sich das nur am Handy prüfen. Der Schutz kommt von der Web-Ansicht: Sie lädt nichts aus dem Netz (C4, C8).
- **[IMPRESSUM.md](../IMPRESSUM.md) und [PRIVACY.md](../PRIVACY.md) haben noch Platzhalter** für Name, Anschrift, E-Mail und Telefon. Vor Google Play ausfüllen; bis dahin hängt am Release keine Fassung für Play (`tools/ci/rechtstexte.py --play`).
- **npm und Gradle** hebt niemand automatisch an. Gradle steht auf 8.14.7 (Sicherheitskorrekturen seit 8.14.3).

### Abschluss: was offen bleibt (14. Dezember 2026)

Gebaut wird nichts Neues mehr. Offen ist, was sich nur am Handy oder nur durch Ibo klären lässt:

- **Echte Stimme am Handy (H20, dazu H7, H15, H16, H19).** Der Hörtest mit künstlicher Stimme zeigt, dass die Kette aus Ton, Mitschrift, Pausen und Umsetzen trägt, wenn die Wörter stimmen. Wie oft Whisper „Regie“ und „raus“ bei Ibos Stimme richtig schreibt, misst er nicht.
- **Die übrigen Handy-Tests (H1 bis H19)** sind beschrieben, aber nicht protokolliert. Ibo nutzt die App am Handy; ein Protokoll nach dieser Liste gibt es nicht.
- **Schnell gesprochen bleibt die Regie unsicherer als ruhig gesprochen.** Die Erkennung schreibt „Regie“ dann jedes Mal anders („Red“, „Preghi“, „Redie“). Seit V18 hängt der Auslöser nicht mehr an der Schreibweise, solange das Wort mit „Re…“ oder „Pre…“ beginnt. Was bleibt: Ansagen, die selbst verhört sind („Will 2“ für „Bild zwei“, „Zeh' Kunden“ für „zehn Sekunden“), ein Auslöser, den die Erkennung ganz verschluckt, und Schreibweisen mit anderem Anfang. Nicht geprüft: ob ein zweites Auslösewort, das Whisper sicher schreibt, mehr brächte.
- **Ein Wort mit „Re…“ am Anfang einer Äußerung kann ein Name sein** („Reni, das eben raus.“ gilt jetzt als Ansage). Verlangt bleibt die ganze Ansage dahinter; „Deine Ansagen“ zeigt es, „War keine Ansage“ holt die Wörter zurück.
- **Der Hörtest mit natürlicher Stimme (O4) ist eine Stimme, kein Mensch am Handy:** ein Sprecher, kein Raum, kein Handy-Mikrofon, keine Nebengeräusche, Hochdeutsch. Er zeigt, was Whisper bei klarer Sprache schreibt; H20 bleibt nötig.
- **Andere Ansagen als der Kern brauchen das Wort richtig geschrieben.** „Reggie, mehr Kontrast“ geht (die Schreibweise stand schon in der Liste), „Regdie, mehr Kontrast“ oder „Regis, näher ran“ nicht: Ein Wort, das nur wie „Regie“ klingt, gilt allein für Schneiden und Einblenden.
- **Ein „ab hier raus“ ohne „wieder“ schneidet bis zum Ende der Aufnahme.** Das „wieder“ wird jetzt großzügig erkannt (V17). Hört die Spracherkennung es gar nicht, fehlt der Rest weiterhin; „Deine Ansagen“ zeigt es („bis zum Ende dieser Aufnahme“), „Ausschalten“ holt ihn zurück.
- **Sätze zum Schneiden ganz ohne Auslöser** („Das eben raus.“ allein) bleiben unbeachtet, auch wenn die Spracherkennung nur das Wort „Regie“ verschluckt hat. Zu alltäglich, um sie ohne Auslöser zu nehmen.
- **Ein Wort, das wie „Regie“ klingt, kann ein Name sein** („Peggy, Bild zwei.“ würde als Ansage gelten). Verlangt sind Absetzen und eine ganze Ansage aus dem Kern dahinter; „Deine Ansagen“ zeigt es, „War keine Ansage“ holt die Wörter zurück.
- **Entscheidungen von Ibo:** die Hauptversion auf GitHub schützen (Settings → Branches), ein eigener Schlüssel statt des öffentlichen Test-Schlüssels (kostet einmal neu installieren), die Platzhalter in PRIVACY.md, das Löschen der alten Zweige. Nichts davon kann diese Sitzung selbst tun.
- **Unverändert aus früheren Runden:** die Regeln der Seite erlauben eingebettete Skripte (CSP), Einblendungen lassen sich nicht ziehen, nur Videos ohne Sprache zählen als Zusatzvideo, niemand hat die Töne am Schnitt am Handy gehört (H18).

### Regie ohne „Danke“: was offen bleibt

- **Ibos Stimme ist nicht gemessen.** Gemessen ist an Mitschriften in vielen Schreibweisen, an den echten Mitschriften früherer Messläufe (O2) und an der künstlichen Stimme (E, F). Ob es mit seiner Stimme ohne „Danke“ glatt geht, zeigt H25.
- **Zwei Ansagen in einem Atemzug** („Regie, Bild zwei und mehr Kontrast“) werden zusammen gelesen wie bisher; die zweite gehört nicht mehr zum Kern.
- **Ein Wort zu viel oder zu wenig an der Grenze bleibt möglich,** wo es auch ein Mensch nicht hören kann: „Regie, Bild drei bitte abonniert meinen Kanal“ ohne Komma (das „bitte“ bleibt im Video), „… Bild zwei zehn Sekunden später …“ ohne Satzzeichen (die zehn Sekunden gehören zum nächsten Satz). Mit Komma oder Punkt dazwischen ist es eindeutig.
- **„Regie“ mitten im Satz** gilt nur mit einer Ansage aus dem Kern ohne freien Namen: „… aus Regie Bild Kater“ bleibt im Video. Mit Satzzeichen oder einer kurzen Pause davor gilt der Name wie bisher.
- **Andere Ansagen** (Kamera, Farbe, Text, Ton) enden wie bisher an Punkt oder Pause; sie sind eingefroren. „Regie, blende die Musik ein“ wird wie bisher ein Übergang.
- **Orte außer „oben rechts“** („unten links“, „links“) gehören zur Ansage und fliegen mit heraus, das Bild kommt aber wie sonst: Die App kennt nur die Ecke oben rechts und die Mitte. Ohne jedes Satzzeichen danach („Regie Bild zwei oben rechts die Tomaten …“) bleibt der Ort im Video, weil er dann auch den nächsten Satz beginnen könnte.
- **Nicht verstanden** werden weiter „Regie, wieder an“ und „Regie-Bild 2“ mit Bindestrich (in keiner echten Mitschrift gesehen).
- **Die Fallen sind ausgedacht.** 41 Sätze mit „Regie“ im gewöhnlichen Satz schneiden nichts; wer viel über die App selbst spricht, findet vielleicht einen Satz, der doch geschnitten wird. „Deine Ansagen“ zeigt ihn, „War keine Ansage“ holt ihn zurück.

### Regie: der Kern, was offen bleibt

- **Echte Sprache ist weiter nicht gemessen.** Alles oben prüft, was die App mit der Mitschrift macht. Die Schreibweisen in V12 sind solche, die eine Spracherkennung erfahrungsgemäß liefert, nicht mitgeschnittene. Ob Whisper „Regie“, „Bild zwei“ und „rausschneiden“ an Ibos Stimme richtig schreibt, zeigt erst H20. Die zehn Sätze: 1 „Regie: das eben raus.“ 2 „Regie: den letzten Satz raus.“ 3 „Regie: die letzten zehn Sekunden raus.“ 4 „Regie: ab hier raus.“ 5 „Regie: ab hier wieder.“ 6 „Regie: bitte die letzten fünf Sekunden rausschneiden.“ 7 „Regie: nächstes Video einblenden.“ 8 „Regie: zurück.“ 9 „Regie: Bild zwei.“ 10 „Jetzt wird mein Kater eingeblendet.“ Fällt das Ergebnis schlecht aus, ist der nächste Schritt ein Hörtest in der Messsuite (künstliche Stimme, echtes Whisper); gebaut ist er nicht.
- **„Bild Kater“ geht nur, wenn die Datei so heißt.** Handys nennen Bilder meist „IMG_2041.jpg“. Verlässlich ist die Nummer. Die Nummern stehen in Schritt 2; ändern lässt sich die Reihenfolge dort nicht.
- **Nummern der Videos stehen nirgends vor dem Rechnen.** Ob in einem Video gesprochen wird, weiß die App erst nach der Mitschrift. „Deine Ansagen“ nennt danach, welches Video es war.
- **Ein Bild höchstens 30 Sekunden**, auch mit „zurück“. Zwei angesagte Bilder in weniger als 1,7 Sekunden: Das zweite findet keinen Platz und steht mit „ging hier nicht“ in der Liste.
- **„Regie: das nächste Kapitel handelt vom Einblenden …“** (Doppelpunkt, dann ein normaler Satz mit einem Wort aus den Regeln) wird weiter als Ansage geschnitten. Unverändert seit 2.0.56; „Deine Ansagen“ zeigt es, „War keine Ansage“ holt die Wörter zurück.
- **Der Rest ist eingefroren, nicht entfernt.** Kamera, Farbe, Text, Ton und Stil per Ansage laufen weiter durch dieselben Prüfungen (R1 bis R10), stehen aber nicht mehr auf der Karte.

### Regie, dritte Runde: was noch nicht gemessen oder gebaut ist

- **Echte Sprache.** Gemessen ist, was die App mit der Mitschrift macht. Ob Whisper „eingeblendet“ oder „rausschneiden“ an deiner Stimme richtig schreibt, zeigen erst H15 und H16.
- **Fotos kommen im zweiten Schritt dazu.** „Video auswählen“ lädt Videos. Fotos lädst du danach unter „Bilder“ (bis 3.0.123: „Musik, Bilder“; oder in den Werkzeugen für Profis); für sie gelten die Ansagen für Fotos (V8). Berichtigt am 13. Dezember: Vorher stand hier, Fotos gingen nur über die Profi-Werkzeuge. Das war falsch.
- **Einblendungen verschiebt man nicht von Hand.** Die Zeitleiste zeigt sie, anfassen lässt sich das Feld nicht. Ausschalten geht unter „Deine Ansagen“.
- **Zusatzvideo heißt: darin wird (fast) nicht gesprochen** (weniger als 8 Wörter oder weniger als 12 % der Zeit). Ein zweites Video, in dem du sprichst, bleibt in der Reihe und lässt sich nicht per Ansage einblenden.
- **Reihenfolge der Aufnahme** kommt aus der Zeit, die das Handy zur Datei liefert. Liefert es keine, gilt die Reihenfolge der Auswahl.
- **Drei Videoelemente in der Vorschau** (Hauptvideo, nächstes Stück, Einblendung). Schafft ein Handy das bei sehr großen Videos nicht, zeigt die Vorschau während der Einblendung Standbilder; das fertige Video ist davon nicht betroffen (H16).

### Regie: echte Sprache noch nicht gemessen

Gemessen ist, was die App mit der Mitschrift macht. Ob Whisper „Regie“ an deiner Stimme hört, zeigt erst H7. Neue
Vergleichsaufnahmen mit gesprochenen Ansagen (wie A, B und C mit espeak-ng) gab es in dieser Runde nicht: espeak-ng ließ
sich in der Umgebung, in der gebaut wurde, nicht installieren. In `tools/smoke/regie.mjs` sagt der Ton an den Stellen der
Ansagen deshalb weiter den alten Satz.

### Regie: Review-Runde beim ersten Messen 40 %

Review vor dem Zusammenführen (10. Dezember 2026), wieder mit neuen Sätzen, diesmal nur solchen, bei denen ein falscher
Griff schadet: 52 Ansagen (je drei Auslöser) und 20 Fallen, vor jeder Änderung geschrieben und einmal gemessen.
Erlaubt sind genau die Aktionen, die der Satz meint (oft: keine), und außerhalb der Ansage darf nichts geschnitten
werden. Ergebnis: **63 von 156 (40 %)**, **11 von 20 Fallen geschnitten**. Was dahinter stand:

- Satz davor weggeschnitten, obwohl etwas anderes gemeint war: „nochmal näher ran“, „noch mal etwas heller“,
  „Hintergrund weg“, „Brille weg“, „raus aus dem Bild“, „weg vom Gesicht“, „das nicht vergessen“, „Anfang raus“.
- Look aus einem Alltagswort: „alles klar“ färbte das ganze Video im Look „Klar“; „ja natürlich“ setzte die Farbe
  zurück; „Film ab“, „Gold wert“, „frisch ans Werk“ setzten Looks. So fielen auch normale Sätze („Regie klar, Kamera
  klar, Ton läuft.“, „Regie, natürlich mache ich das selbst.“) als Ansage heraus.
- Verneinung bei Musik und Untertiteln: „Musik nicht leiser“ machte leiser, „Untertitel nicht größer“ größer, „Musik
  nicht mehr“ lauter.
- Falsch herum: „weniger Zoom“ und „weg mit dem Zoom“ zoomten näher, „Blende weg“ setzte eine Blende, „heller, aber
  nicht zu hell“ hob sich selbst auf, „nicht zu warm“ machte kälter, „Kontrast wie vorher“ gab mehr Kontrast.
- „Kamera.“ und „Schnitt.“ vor einem normalen Satz: „Schnitt. Ich war zu dunkel angezogen.“ hellte auf. Nach „Regie:
  Schnitt.“ oder „Regie, Kamera.“ galt der nächste Satz als Anweisung.
- Unscharfes Vergleichen: „Schritt“ galt als „Schnitt“ („Und jetzt für den Schritt danach brauchst du mehr Licht.“
  wurde geschnitten und aufgehellt), „Nachtaufnahme“ als „Nahaufnahme“.
- Ohne Pause weitergeredet (8 Sätze, 3 richtig): Der ganze Satz fiel heraus oder die Ansage wurde gar nicht erkannt.
- In der App: „näher ran“, Text oder Blende als Letztes in einer Aufnahme wirkten nicht in der nächsten („ging hier
  nicht“), nur die Farbe tat es. „Musik leiser“ ohne Musik im Projekt stand als „umgesetzt“ in der Liste.
- Bekannte Wörter kamen auch aus Kommentaren und Namen im Code der Regeln; so galten Wörter als bekannt, die in keiner
  Regel stehen.

Danach: 189 von 189 (elf Ansagen und drei Fallen kamen beim weiteren Probieren dazu), keine Falle geschnitten, ohne
Pause 8 von 8. Korpus und beide Kontrollen blieben bei 100 %, die Stichprobe unverändert bei 56 von 62: An ihr wurde
nichts eingestellt. Auch diese Sätze sind jetzt nicht mehr unabhängig. Drei weitere Runden mit frischen Sätzen (je rund
30) brachten zuletzt noch zwei falsche Griffe beim Umfang („ab hier alles in Schwarzweiß“ galt fürs ganze Video, „Zoom
rein, aber nur kurz“ galt ab hier), beide behoben. Dass damit alles gefunden ist, lässt sich so nicht zeigen; was
übrig ist, zeigt H7 an echter Sprache.

### Regie: zweite Kontrolle beim ersten Messen 59 %, Stichprobe 84 %

Revisionsrunde vom 10. Dezember 2026, von einer anderen Sitzung als der, die gebaut hat. Vor jeder Regeländerung
geschrieben und einmal gemessen: 62 anders gesagte Ansagen (je zwei von zwölf Auslösern, vier davon neu: „Und Regie:“,
„So, Regie:“, „Kurze Regieanweisung:“, „Okay, Regie:“) und 40 neue Fallen, nichts davon aus dem Korpus. Wer sie schrieb,
hatte die Regeln schon gelesen; ganz blind ist auch diese Kontrolle nicht.

Erstes Messen: **73 von 124 (59 %)**, **1 von 40 Fallen geschnitten**, 4 „Vielleicht?“ (10 %). Was dahinter stand:

- 39 der 51 Fehler fielen auf die vier neuen Auslöser: Mit „Und“ oder „Kurze“ davor wurde die Ansage gar nicht
  gefunden, bei „So,“ und „Okay,“ blieb das kleine Wort im Video stehen. Bei einigen davon war zusätzlich der Inhalt
  falsch (nächste Punkte).
- Falsch herum oder falsch verstanden, also schlimmer als nicht verstanden: „den Kontrast ein wenig rausnehmen“ schnitt
  den Satz davor heraus. „Zoom wieder raus“ zoomte näher ran. „schreib hier hin: Das ist wichtig“ blendete „Hin: Das ist
  wichtig.“ ein. „freundlicher und heller“ hellte doppelt auf.
- Nicht verstanden: „das Gesicht größer“, „nicht mehr so nah“, „die Farben etwas zurücknehmen“, „die Musik ist zu laut,
  leiser bitte“, „schneid das im TikTok-Stil“, „mach daraus einen Podcast-Stil“.
- Die geschnittene Falle: „Regie? Brauche ich nicht, ich mach das allein.“ Das Fragezeichen galt als Absetzen, „mach“
  als Befehl.

Beim Nachsehen mit eigenen Sätzen kam dieselbe Art Fehler noch öfter vor, jeweils vor der Korrektur nachgestellt: „das
ist zu warm“ machte wärmer, „Kontrast bitte runter“ gab mehr Kontrast, „kein Schwarzweiß“ schaltete Schwarzweiß ein,
„hier keine Blende“ setzte eine Blende, „nicht näher ran“ zoomte, „Zoom aus“ zoomte, „Titel raus“ setzte den Titel
„Raus.“, „Kontrast raus“ und „Kinolook raus“ schnitten den Satz davor weg. Das ist behoben (siehe „Behoben“) und steht
als feste Prüfung im Korpus-Lauf (23 Sätze zu Richtung und Verneinung).

Danach: zweite Kontrolle 124 von 124, keine Falle geschnitten, 2 „Vielleicht?“. Damit ist auch sie nicht mehr
unabhängig. Deshalb gibt es eine **Stichprobe**, an der nie eingestellt wird: 31 neue Ansagen und 20 neue Fallen, nach
dem Verbessern geschrieben, einmal gemessen. Ergebnis: **52 von 62 verstanden (84 %)**, 0 von 20 Fallen geschnitten,
3 „Vielleicht?“ (15 %). Von den fünf nicht verstandenen Sätzen waren zwei falsch herum („Schwarzweiß wieder aus“
schaltete Schwarzweiß ein, „die Untertitel sind zu klein, bitte größer“ machte sie kleiner). Diese beiden sind behoben,
weil falsch herum mehr schadet; danach 56 von 62 (90 %). Die anderen drei bleiben mit Absicht, wie sie sind, und stehen
in der Liste statt umgesetzt zu werden: „den Look wieder rausnehmen“, „das eben auf jeden Fall behalten“ (beide
„Vielleicht?“, bleiben im Video), „schneid das bitte etwas lockerer“ (nicht verstanden, herausgeschnitten und wörtlich
gelistet).

Was das heißt: Die Sätze der Regie-Karte sitzen. Von frei gesagten Sätzen versteht die App ohne Internet etwa fünf von
sechs; den Rest listet sie, statt zu raten. Für R1 gilt weiter die Grenze von 95 % am Korpus; die 84 % der Stichprobe
sind eine Angabe und kein Kriterium, die Grenze wurde nicht geändert. Wie es an echter Sprache aussieht, misst H7.

### Regie: was eine Ansage nicht überstimmt

- Stellst du im einfachen Modus die Untertitel aus, bleiben sie aus, auch wenn eine Ansage „Untertitel an“ sagt.
- „Regie: Musik aus“ nimmt die Musik aus dem Video. Fügst du danach neue Musik hinzu, nimmt die Ansage sie beim nächsten
  Rechnen wieder weg, bis du die Ansage ausschaltest.
- Hat Claude schon einen Einstieg nach vorne gestellt und eine Ansage sagt „das eben als Einstieg“, stehen beide vorn.
- Mehrere Ansagen zur Farbe addieren sich, aber nur bis zum Ende des Reglers.
- Blitz, Schwarzblende und Lichtleck gibt es höchstens einmal je Sekunde (Ü6). Fällt eine Ansage deshalb weg, steht
  „ging hier nicht“ in der Liste.

### Regie: erste Kontrolle beim ersten Messen 69 %

Die Kontrolle (55 anders gesagte Ansagen, acht weitere Auslöser, 40 Fallen) lag beim ersten Messen bei 69 % (76 von 110),
und zwei Fallen wurden geschnitten: „Regie: Christopher Nolan.“ und „Regie: der Film ist von zwanzig zwölf.“ Die Lücken
waren allgemein: „Jetzt zur Kamera“, Wortformen („warmes Licht“, „harten Schnitt“, „ausschalten“, „mehr Sättigung“),
Satzbau („blende den Text ein“, „am Ende einblenden“, „Stil wie eine Doku“, „schneid enger“) und „Regie:“ vor einem Namen
(jetzt nur „Vielleicht?“, wenn kein Befehlswort dabei ist). Danach 100 % und keine Falle geschnitten. Damit ist die
Kontrolle nicht mehr unabhängig; siehe die zweite Kontrolle und die Stichprobe oben, und H7.

### Vorschau: Griff nur, wenn Zeit zum Bereitlegen bleibt

Auch die Vorschau lässt das alte Bild im Übergang weiterlaufen. Der Smoke-Test liest dazu den Zähler in jedem Bild, das
die Vorschau im Übergang zeichnet, und braucht dafür mindestens zwei: Hier am Rechner sind es 18. Auf GitHub zeichnet
die Vorschau unter Last nur rund drei Bilder je Sekunde, dort bleibt es bei einem Hinweis; den Export prüft GitHub voll. Sie spielt je Quelle zwei Videos im Wechsel; im Griff läuft das zweite noch für das alte Bild. Braucht der
nächste Schnitt dieselbe Quelle, und kommt er früher als 0,9 s nach dem Schnitt (0,3 s Übergang, 0,6 s zum
Bereitlegen), zeigt die Vorschau das alte Bild stehend wie früher, damit sie am nächsten Schnitt nicht hängt. Springt
die Vorschau beim Abspielen neu an (etwa wenn nach dem Laden eine Tonanalyse fertig wird), bleibt das zuletzt gezeigte
alte Bild stehen, statt zurückzuspringen. Der Export ist davon nicht betroffen. Geprüft auch mit dem eigenen Decoder der
Vorschau (für Geräte, deren Video-Element die Datei nicht abspielt). Angehalten zeigt die Vorschau im Überblenden,
Schieben und Wisch das neue Bild ohne Übergang (vorher beim Schieben und Wisch den leeren Grund).

### Wisch: Zähler verwischt

Im Wisch sind die Zähler nicht lesbar, Ü3 wird dort nicht an Zählern gemessen. Das alte Bild kommt dort aus demselben
Griff wie beim Überblenden und Schieben (eine Stelle im Code), und Ü1, Ü2 und Ü5 sind auch für den Wisch gemessen.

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

## Behoben

### Der Schwarm: zwölf Prüfer und eine Handprobe über die ganze App (1. Januar 2027)

Ibo: „Habub fucking SWAAAAARM ITTTTTT“ und „again swarm the fuck out of it“. Sieben Prüfer lasen je einen Teil der App, einer bediente sie
in Chrome wie jemand, der noch nie ein Video geschnitten hat, und fünf weitere lasen danach nur, was dabei geändert wurde. Was jemand
am Video oder an seiner Arbeit gemerkt hätte:

- **Worte, die bleiben müssen.** „Rührt die Butter um, bis sie weich ist“ verlor das „um“, „Falsch!“ als Stilmittel nahm den Satz davor
  mit, zwei Gegenüberstellungen hintereinander galten als zweite Aufnahme. Die Regeln kennen jetzt den Unterschied (W4), und die
  Sammlung ist von 90 auf 329 Sätze gewachsen.
- **Nie das Gegenteil.** „Regie, Bild zwei ausblenden“ blendete Bild zwei ein. Jetzt endet die Einblendung, oder die Regie fragt (V21).
- **Arbeit, die weg war.** Eine getippte Berichtigung ohne Haken, die Wahl nach „Abbrechen“, ein Schnitt von Hand in den Werkzeugen für
  Profis, ein zurückgeholtes Füllwort, das beim nächsten „Raus“ den ganzen Satz mitnahm (N3, AE15 bis AE19).
- **Der Clip aus der Tasche.** Bei gesperrtem Handy fertig geworden, lag der Clip nur im Arbeitsspeicher, und er fing bei dunklem
  Bildschirm an zu spielen. Er liegt jetzt in der Galerie und wartet (G7).
- **Stehen geblieben.** Hing der Videoschreiber des Handys, stand die Prozentzahl für immer. Jetzt fängt die App einmal neu an (G6).
- **Ein Lied mit Musik** lief nach dem Video schwarz weiter, bis die Musik zu Ende war, und eine zweite Musik legte sich dazu (I38).
- **Fotos vom iPhone und Galaxy** (HEIC) nahm die App nicht (M8).
- **Aus der Handprobe:** falsche Länge unter dem Clip nach „Ändern“ (0:05 bei 2,6 s), Doppeltipps trafen „Abbrechen“ (E16), ein falsches
  Bild ließ sich in Schritt 2 nicht herausnehmen (M9), quer war „Ändern“ nicht zu bedienen (AE14), die Überschrift überlebte ihren Satz
  (AE8), Untertitel „Oben“ und „Mitte“ lagen auf dem eingeblendeten Bild (das Bild weicht jetzt aus).
- **Was die Änderungen selbst kaputt machten,** fand die dritte Gruppe, bevor es jemand bekam: gut zwei Dutzend Stellen, darunter ein Hinweis „liegt schon
  in deiner Galerie“, obwohl das Sichern gescheitert war, ein Wächter, der nach dem Auftauen der App bei gesundem Kodierer anschlug,
  und ein Projekt, das ein gerade gewähltes Video überschrieb.


### Ein heiler Clip mit dunklem Video wurde verworfen (1. Januar 2027, abends)

Lauf 134 war an einer Stelle rot: die Gegenprobe „ein wirklich dunkles Video“ (D9). Es war kein Fehler des Tests. Die Kontrolle am Ende des
Ersatzwegs verglich den mittleren Punkt des Bildes. Über dem dunklen Beispiel liegt ein helles Bild, das gut ein Drittel der Fläche deckt;
dort springt der mittlere Punkt je nach Gerät von Hell auf Dunkel (gezeichnet 36, in der Datei 5, 5 und 7). Die App hielt die heile Datei
für schwarz, und der Clip war weg. Jetzt zählt der hellste Punkt, und wo es dunkel ist, sieht sie eine halbe und eine ganze Sekunde später
noch einmal nach (auf einem langsamen Gerät steht in der Datei noch das Bild davor).

Fünf Prüfer haben den ganzen Ersatzweg danach gelesen und vermessen, auch mit echten dunklen Videos (Nacht, fast schwarz, schwarze Balken): keine
falsche Meldung mehr. Behoben, das meiste mit eigener Prüfung in D9:

- **App verlassen:** Ohne Bildtakt liefen Ton und Aufnahme weiter, im Clip stand das Bild. Jetzt hält die Aufnahme an und läuft danach weiter.
  Auf dem Bildschirm steht „Lass die App offen, bis der Clip fertig ist.“, in der Benachrichtigung „Öffne die App, dann geht es weiter“.
- **„Regie: Video zwei einblenden“** zeigte das Hauptvideo, und die App behauptete das Gegenteil.
- **Lippen zu spät:** Das Bild kam nach einem Schnitt 130 bis 180 ms nach dem Ton. Jetzt 40 bis 105 ms; das Video läuft dafür kurz etwas schneller.
- **Langsames Springen:** Dauerte ein Sprung länger als eine Viertelsekunde, sprang die App immer wieder, ohne je ein Bild zu lesen.
- **Abgebrochene Aufnahme:** Nahm das Handy der App den Videoschreiber weg, lief der Balken weiter, und der halbe Clip galt als fertig.
- **Bild bleibt stehen:** Auf einem überlasteten Rechner hörte die Datei nach drei Sekunden auf, Bilder zu bekommen, der Ton lief weiter, und der
  Clip galt als fertig. Jetzt fragt die App, bis wann Bilder kommen, und sagt ab vier Sekunden ohne neues Bild, dass das Handy nicht mitkam.
- **Am Android-Emulator** kommt auf diesem Weg zum ersten Mal ein Bild an (hellster Punkt 246 von 255, vorher immer Schwarz): Lauf 27 zeigt einen
  fertigen Clip, überall hell. Der Emulator schafft nur ein Bild in knapp zwei Sekunden; in Lauf 26 stand das letzte bei 6,7 von 10,8 s, da lehnt
  die App den Clip mit dieser Meldung ab.
- **„Du kannst die App verlassen“** stand auch da, wo es auf diesem Weg nicht stimmt.
- **Schwarzer Anfang:** Ein schwarzes Stück, zu dem es kein Vorschaubild gibt (die ersten Sekunden eines langen Videos), zählte als Fehler des Handys.

Nicht am Gerät belegt: wie oft ein Handy diesen Weg braucht und ob sein Bildtakt beim Sperren wirklich ausbleibt. Ibos Handy nutzt ihn nicht.

An der Messung selbst: Ein roter Schritt hält die übrigen nicht mehr auf (vorher zeigte ein Lauf von zwei Stunden nur die erste Schwachstelle;
ein Release gibt es weiter nur, wenn alle grün sind), der Lauf darf fünf Stunden dauern, und die Zeit bis zur Vorschau (AE2, AE9) zählt nicht mehr
das Zurücklesen des Tests mit. Die Grenzen für das, was man am Handy merkt, sind dieselben; nur L7 wartet jetzt auf den Bildschirm (bis 3 s)
statt fest eine halbe Sekunde.

An der Quelle zu den Bildern (M10 bis M13, am selben Abend gebaut) fand die Gegenprobe, bevor es jemand bekam: Sie lag bei Hochkant-Fotos hinter
der Leiste von TikTok und bei manchen Querfotos unter den Untertiteln; ein Stichwort ganz am Ende des Clips landete an einem anderen Satz.

### Der Ersatzweg ohne H.264 ließ einen Clip ohne Bild durchgehen (1. Januar 2027)

Gesehen am Android-Emulator (Lauf 20, erster Versuch): Das Beispiel kam schwarz heraus, nur die Untertitel waren zu sehen, und
die App zeigte es als fertigen Clip. Die Probe aus 3.0 (D9) hätte das melden sollen. Sie zählte jeden 15. Durchlauf ihrer Schleife
und entschied erst ab fünf Blicken. Gedacht waren zwei Blicke je Sekunde. Auf einem langsamen Gerät läuft die Schleife aber nur
wenige Male je Sekunde: Im Messlauf ohne Grafikkarte kamen in 10,8 Sekunden zwei Blicke zusammen, und entschieden wurde nie. Vorher
fiel das nicht auf, weil das Bild im Messlauf immer da war.

Jetzt richtet sich der Blick nach der Zeit des Clips (alle 0,5 Sekunden), und „schwarz“ wird am Video selbst gemessen: kein Punkt
heller als 8, obwohl die Vorschaubilder kurz davor und danach hell sind. Ein dunkles Video oder eine dunkle Strecke gilt damit nicht
als Fehler des Handys. Die erste Fassung dieser Korrektur entschied weiter erst ab vier Blicken; am Emulator kamen auch so nur drei
zusammen (Lauf 22, alle drei schwarz), und die Meldung stand nur da, weil sich die Datei dort nicht öffnen ließ. Das Gegenlesen hat
es gefunden: Sind alle Blicke ohne Bild, reichen jetzt zwei. Ebenfalls von dort: „Abbrechen“ wirkt auch während der Nachprüfung.
Dazu sieht die App in die aufgenommene Datei: Ist sie schwarz, wo das fertige Bild hell war, gilt sie nicht als Clip. Was die
Probe gezählt hat, steht im Ergebnis und in der Zeile des Emulator-Laufs; der nächste schwarze Lauf dort sagt also, wo das Bild
blieb.

Ibos Handy betrifft das nicht: Es hat den H.264-Kodierer, der Ersatzweg kommt dort nicht zum Zug.

### Clips nahmen Musik und Bilder nicht mit; ein Lied verschwieg, dass Bilder draußen bleiben (1. Januar 2027)

Beide Lücken hat das Gegenlesen von M5 gefunden (vier Prüfer parallel), beide sind älter als M5.

**Mehrere Clips aus einem langen Video.** Schritt 2 bietet auch dort Musik und Bilder an. Nach „Los geht’s“ lädt die App
jeden Clip als eigenes Projekt neu, auch den ersten, und was in Schritt 2 dazukam, fiel dabei weg: Kein Clip hatte die
Musik, und „Regie: Bild zwei“ fand in den Clips kein Bild. Jetzt merkt sich die Reihe die Dateien beim ersten „Los geht’s“
und gibt sie jedem Clip wieder mit; öffnet man einen fertigen Clip später unter „Ändern“, sind sie auch dort wieder da (M6).

**Ein Lied mit Bildern.** In einem Lied blendet die App keine Bilder ein. Der Satz dafür stand nur in den Werkzeugen für
Profis und kam auch dort nie (er fragte nach eingesetzten Bildern, nachdem die Automatik sie gerade geleert hatte). Jetzt
steht unter dem fertigen Clip: „Deine Bilder bleiben draußen: In einem Lied blendet die App keine ein.“ (M7)

### Musik und Bilder ließen sich am Handy nicht in einem Griff laden (31. Dezember 2026, nach 3.0.123)

Ibo am Handy mit 3.0.123: „Scheint so als ob musik und bilder nicht gleichzeitig geladen werden können“. In Schritt 2 gab es
einen Knopf für beides, „Musik, Bilder“. Er verlangte von Android Tondateien und Bilder zugleich (`ACTION_GET_CONTENT` mit
`*/*` und beiden Sorten), und dafür öffnet Android die allgemeine Dateiauswahl. Dort liegen Musik und Bilder in getrennten
Ansichten (Audio, Bilder); mehrere Dateien wählt man nur innerhalb einer Ansicht. Beides in einem Griff geht also nur, wenn
es zufällig in derselben Ansicht liegt (zuletzt verwendet, Downloads). Nacheinander ging es (den Knopf ein zweites Mal
antippen), aber das sah man dem Knopf mit dem Haken nicht an. In Chrome am Rechner fiel es nicht auf: Dort nimmt die Auswahl
beides in einem Griff. Der Messlauf lud über den Knopf bisher nur Bilder (`hintergrund.mjs`), nie Musik und Bilder
zusammen. Auf Ibos Handy nachgestellt ist das nicht (hier gibt es kein Gerät); die Erklärung folgt aus dem, was die App
von Android verlangt.

Jetzt gibt es zwei Knöpfe, „Musik“ und „Bilder“ (M5). „Bilder“ verlangt nur Bilder, mehrere auf einmal. Verlangt eine App
allein Bilder, übernimmt auf neueren Handys Androids Fotoauswahl die Anfrage (Android Developers Blog, 24. April 2023,
„GET_CONTENT takeover“); andere Handys bieten ihre Galerie an. Jeder Knopf zeigt für sich, was geladen ist („Musik“ mit
Haken, „3 Bilder“). Am Handy prüft es H37.

### Fassung 3.0: ein schwarzer Clip galt als fertig (31. Dezember 2026)

Gefunden auf dem Android-Emulator (Läufe 14 und 15): Ohne H.264-Kodierer nimmt die App das Video in Echtzeit auf. Dort meldet
das Videoelement ein Bild, gezeichnet kommt aber reines Schwarz. Der Clip war schwarz, ließ sich öffnen und galt als fertig.
Jetzt sieht die App zweimal je Sekunde nach, ob im gelesenen Bild etwas zu sehen ist; ist das in weniger als 80 % der Proben
so, sagt sie „Dieses Handy kann das Video nicht schreiben“ und bleibt in Schritt 2 (D9). Handys mit H.264-Kodierer gehen
diesen Weg nicht. Die Prüfung auf dem Emulator nimmt bei K1 jetzt acht statt vier Sekunden auf, weil seine Kamera oft erst
Sekunden nach dem Tipp beginnt. Lauf 16 mit beidem: alle zwölf Prüfungen auf dem Emulator bestanden.

### Beim Bau der Fassung 3.0 (31. Dezember 2026)

Gefunden beim Messen und an Bildschirmfotos, bevor jemand es sehen konnte:

- **Der Inhalt des Blatts stand zehn Punkte neben seinem Glas.** Eine Fläche, die nur abschneidet (`overflow: hidden`), lässt
  sich vom Browser trotzdem verschieben: wenn ein Feld den Fokus bekommt oder etwas in den Blick gerollt wird. Dann rückte der
  ganze Inhalt nach links oben, und rechts und unten blieb ein leerer Rand aus Glas. Den Fehler gab es schon in 2.0 (bei offener
  Tastatur konnte er auftreten); jetzt schneiden Blatt, Bühne und Glas mit `overflow: clip` ab, das sich nicht rollen lässt
  (AE14 prüft es in jedem Bereich).
- **„Raus“ ließ die Pausen stehen.** Mit dem Satz gingen nur seine Wörter; die Stille davor und danach blieb, und am Anfang des
  Videos standen über eine Sekunde ohne Ton. Jetzt schließt sich die Lücke bis auf eine Atempause (AE5: 0,25 s).
- **Der Druckzustand kam bei einer Berührung nicht sicher.** `:active` setzt der Browser im Test bei einem Finger gar nicht.
  Die App setzt den Zustand jetzt selbst, sobald der Finger aufliegt, und nimmt ihn weg, wenn daraus ein Wisch wird (GS17).
- **Der Knopf zum Anhören lag mitten im Gesicht,** solange die Stelle einer Rückfrage lief. Jetzt geht er aus dem Bild (RF2).
- **„Drin lassen“ rechnete das Video neu,** obwohl sich nichts ändert. Die Antwort ist jetzt sofort gemerkt (RF5).
- **Die Automatik brachte ihre eigene Überschrift zurück,** wenn man das Feld geleert hatte. Die eigene Wahl bleibt (AE8).
- **Zwei Sätze, die man nacheinander herausnahm, wurden eine Zeile** und ließen sich nur gemeinsam zurückholen. Jeder
  herausgenommene Satz bleibt jetzt seine eigene Zeile.
- **Die Vorschau war ohne Grafikkarte zu langsam** (bis 320 ms je Änderung). Dauert ein Bild länger als 110 ms, rechnet sie
  kleiner (640 statt 960 Punkte) und folgt dem Finger wieder (AE7, AE9: 162 bis 190 ms).

### Beim Umbau auf mattes Glas (24. und 25. Dezember 2026)

Gefunden beim Messen, bevor jemand es sehen konnte:

- **Vor kräftigen Farben war die Schrift zu schwach.** Das Glas begrenzte seine Helligkeit so, wie man Grau misst; ein volles Rot
  zählte als dunkel und war es nicht (2,7 : 1 statt 4,5 : 1). Jetzt gilt die Leuchtdichte, mit der auch der Kontrast gerechnet
  wird (Z2: neun Bilder, kleinster Wert 4,8 : 1).
- **Auf Android fehlten die vier kleinen Bilder der Stile.** Nur dort, in der Web-Ansicht 124: Knöpfe richten ihren Inhalt in
  älteren Fassungen links aus, statt ihn zu strecken, und die Bilder wurden null Punkte breit. Gefunden auf dem Android-Emulator;
  die Prüfung dort misst jetzt auch, wie hoch die Bilder zu sehen sind.
- **Uhr und Akku standen dunkel auf dunklem Grund,** solange ein Video gelesen wurde und noch kein Bild da war.
- **Die Linie der Schnittkante lief dem Bild voraus.** Zwei getrennte Animationen bleiben nicht im selben Takt; jetzt rechnet
  ein Ablauf beide (Z4: 0 px auseinander).
- **Schritt 2 baute sich beim Lesen dutzendfach neu auf,** bei jedem fertigen Vorschaubild einmal, und brach dabei eine laufende
  Blende ab. Jetzt entsteht er nur neu, wenn sich etwas ändert, das dort zu sehen ist.
- **Ohne den H.264-Kodierer des Handys wurde das Video schwarz** (D9). Kann die Web-Ansicht ihn nicht nutzen, nimmt die App das
  Video in Echtzeit auf; das steckt seit der ersten Fassung darin und war nie gemessen. Solange das Videoelement dabei an eine
  andere Stelle springt, hat es kein Bild: hier am Rechner waren so die ersten zwei Sekunden schwarz, auf dem Emulator alles. Jetzt
  bleibt das letzte Bild stehen. Und eine leere Datei galt als fertiges Video; jetzt kommt eine Meldung. Normale Handys
  haben diesen Kodierer, Ibos auch. Gefunden auf dem Android-Emulator, der keinen hat.
- **Im Beispiel stand der Titel über dem eingeblendeten Bild.** Der einfache Weg zeigt das Beispiel jetzt ohne Titelzeile, eigene
  Videos bekommen dort auch keine.
- **Untertitel lugten halb hinter der Scheibe hervor,** wenn sie hoch ist („Jetzt filmen“). Jetzt sind sie ganz zu lesen oder ganz
  dahinter, und das Gesicht steht in der freien Fläche.
- **Ein Testvideo war auf GitHub zu lang** (J8, Lauf 111): Das Testbild unter dem Gesang hatte kein festes Ende, und ffmpeg schrieb je
  nach Rechner bis zu einer Sekunde zu viel. An der App lag es nicht.
- **Der Android-Emulator stürzte beim Prüfen ab,** sobald die Web-Ansicht ein Video entschlüsselte (kein Fehler der App: Das ganze
  Gerät war weg). Mit einem anderen Rechenweg für die Grafik (`swangle_indirect`) hält er durch; `geraet.yml` probiert der Reihe
  nach mehrere.

### In dieser Runde: echte Stimmen, und der Ton folgt dem Regler (23. Dezember 2026, zweite Runde)

Ibo: „Ich vertrau dir, das geht noch besser.“ Gemessen wurde zum ersten Mal an echten Stimmen statt am Messgesang.

- **Echter Gesang galt als Sprache.** Drei von sieben echten Sängern hielt die App für Sprecher und stimmte nichts. Sie
  suchte gehaltene Töne ohne Wackeln; echte Stimmen wackeln. Jetzt entscheiden lange Stücke mit Stimme und Stellen, an
  denen die Tonhöhe auf einer flachen Geraden liegt (I30 bis I32).
- **Ein Ton zwischen zwei Halbtönen wurde zu zwei Tönen.** Wackelt ein Ton um die Grenze, setzt zu tief an oder sackt ab,
  bekam jeder Teil seinen Halbton: ein Schritt mitten im Ton. Jetzt: ein gesungener Ton, ein Ziel (Mitten höchstens 55 Cent
  auseinander); im Zweifel (bis 75 Cent, ein Teil kurz) bleibt der Abstand, wie gesungen (I33, I34).
- **Ein Schleifer am Ende eines kurzen Tons bestimmte dessen Ziel.** Die Mitte kam aus Ton und Schleifer zusammen; der Ton
  rückte auf eine Höhe, auf der die Stimme nie lag. Jetzt kommt sie aus dem Kern.
- **Langes Anschleifen schoss über das Ziel hinaus.** Die Korrektur des Wanderns rechnet mit einem Mittel über 190 ms. Am
  Ende eines Anschleifens hinkt es hinterher, und die Korrektur schob den Ton, der schon angekommen war, bis 40 Cent
  weiter. Jetzt ruht sie, solange die Stimme unterwegs ist.
- **Knack am Ende eines Tons.** Der Tonhöhenwandler sprang in der Blende zum Original, wenn die Summe seiner Fenster unter
  0,05 fiel. Beim Messen fiel es erst auf, als eine andere Änderung die Marken in einem Lied mit tiefer Stimme um
  Bruchteile verschob (I8: ein Klick). Jetzt mischt er unter einer Fenstersumme von 0,25 stetig zum Original.
- **Der Ton folgte dem Regler erst nach dem Loslassen.** Jetzt folgt er beim Ziehen, mit Vorrat (I36).
- **Die Stärke unter dem Finger** merkte sich die Vorschau nur über das Ziel für das Bild. Seit der Ton beim Ziehen neu
  gestimmt wird, wäre der Regler bei einem Neuaufbau des Bildschirms auf die zuletzt gewählte Stärke zurückgesprungen,
  sobald die gestimmte Fassung dieselbe Stärke hatte. Die Vorschau merkt sich den Finger jetzt eigens (gefunden von I36).
- **Die Messung der Töne an echten Stimmen** zählte bei tiefer Stimme Klicks, die keine sind (der Stoß jeder Periode in
  den Höhen, um Bruchteile verschoben). Für echte Stimmen vergleicht sie darum mit jedem Block des Eingangs im Umkreis
  von 7,5 ms (I35); der Messgesang wird weiter streng gemessen (I8).

### Runde davor: Gesang stimmen mit Regler, sofort hören (23. Dezember 2026)

Ibo: „Du musst einem schon die Möglichkeit geben, eine Funktion zu aktivieren und dann gleich den Unterschied zu sehen
… wie bei dem Bildbearbeitungsregler“, und: „… so einen Regler, wie stark die Stimme angepasst werden soll.“

- **Der einfache Weg hatte keinen Zugang zum Autotune.** Er stimmte fest mit 75 %; sehen, vergleichen oder ändern ging
  nur in den Werkzeugen für Profis. Jetzt steht unter dem fertigen Video „Gesang gestimmt: 75 % (Pop)“, und der
  Bildschirm „Gesang stimmen“ hat einen Regler von 0 bis 100 % (I19, I21).
- **Sofort hören statt neu berechnen.** Eine Stelle des Lieds spielt in der Schleife, „Original“ und „Bearbeitet“ im
  Wechsel und gleich laut; eine neue Stärke klingt nach unter einer Sekunde. Das fertige Video klingt an der Stelle wie
  die Vorschau (I20, I21, I23).
- **Die Stärke ist stufenlos und oben hörbar.** Bisher gab es zwischen „Pop“ (kaum zu hören) und „Effekt“ nichts. Jetzt
  werden von 75 bis 100 % Vibrato und Übergänge gleichmäßig ruhiger (I16).
- **Sehen, was geschieht:** das Bild der Tonhöhe (gesungen und gestimmt) und die Abweichung in Cent vorher und nachher.
  Die Zahl stand beim Effekt bisher zu hoch.
- **Von Hand einschalten:** Ein Video, das die App für gesprochen hält, lässt sich als Gesang bearbeiten, und umgekehrt
  (I26).
- **Die Stärke bleibt gemerkt** für die nächsten Videos (I23, I26).
- **„Neu berechnen“ ohne Grund:** Wer etwas änderte und mit „Zurück“ verwarf, sollte neu berechnen, obwohl nichts anders
  war. Das galt auch für die Bildbearbeitung und die Ansagen (I24).
- **„Etwas ändern“ bei Gesang** zeigt nur noch, was dort wirkt (I25). Unter dem fertigen Video steht die Länge einmal
  statt „0:11 wird zu 0:11“, und der Satz sagt, was geschah: „Als Gesang erkannt: gestimmt und abgemischt.“
- **In der App so genau wie im Arbeiter allein** (I22): Bisher maß der Test den Arbeiter ohne die App; jetzt auch die
  Stimme, wie die App sie liest (einmal als AAC verpackt), stimmt und ins Video schreibt.
- **Beim neuen Berechnen eines Lieds standen die Schritte des Sprechvideos da** („Zuhören und mitschreiben“,
  „Versprecher, Ähms und Pausen raus“), auch nach der Bildbearbeitung. Mit „Gesang stimmen“ sähe man das bei jedem
  Übernehmen; jetzt stehen dort die Schritte des Lieds (I23), und wer von Hand „Als Gesang bearbeiten“ wählt, sieht sie von
  Anfang an (I26).
- **In der Prüfrunde gefunden und behoben:** Wer den Regler in den ersten Augenblicken bewegte, bevor die Vorschau bereit
  war, hörte danach die alte Stärke, obwohl Regler und Projekt die neue zeigten (I27). „Trotzdem stimmen“ (ein Projekt als
  Gesang, dessen Stimme der App als gesprochen gilt) schaltete das Stimmen ein, ließ das Projekt aber ohne Tonart; jetzt
  rechnet es Tonart und Stimmung wie die Automatik, mit derselben Funktion (I28). Ohne gehaltene Töne blieb die Zeile mit
  der Abweichung leer; jetzt steht da, warum (I28).
- **Die Regeln der Bedienung gelten auch auf den neuen Bildschirmen** (I29): Der Test der Bedienung erreicht sie nicht
  (er nimmt ein Sprechvideo); darum misst sie der Test mit dem gesungenen Video, mit denselben Regeln
  (`tools/smoke/bedien-mass.mjs`).

### Runde davor: Härten und schärfen, Schwerpunkt Gesang (19. Dezember 2026)

Ibo: „Nicht neu erfinden, sondern härten und schärfen das, was wir schon haben“, dann: „Besonderen Fokus auf
Gesangs-Autotune.“ Keine neue Funktion.

- **Musik im Mikrofon.** Lag die Stimme auf einem Oberton eines Tons der Musik, hörte die App den tiefen Ton der Musik
  (bei Musik 15 dB unter der Stimme in 16 % der gesungenen Zeit, bei 10 dB in 67 %). Jetzt nie (I14); die Stimme wird so
  genau gestimmt wie ohne Musik, kein Ton schlechter als gesungen, wo nur Musik klingt, bleibt alles, wie es war.
- **Hohe Stimmen genauer.** Bei Sopran und einem „i“ las die App die Tonhöhe bis 4 Cent zu hoch, gestimmt kam der Ton
  darum zu tief an. Jetzt unter 1 Cent (I1 mit Sopran und Bass).
- **Abfallen am Ende bleibt** (I12): vorher bis 65 Cent zurück zum Ton gezogen, jetzt höchstens 13.
- **Gesprochenes im Lied bleibt** bei Natürlich und Pop (I13): vorher wurde aus einem gesprochenen Satz eine Melodie.
- **Liedtext, hauchige Einsätze, raue Enden und drei Minuten lange Aufnahmen** gemessen: ohne Fehler (I11, I15).
- **Eine abgeschnittene Videodatei** (Übertragung abgebrochen) gab ein Video von 1,1 s; jetzt zählt der lesbare Teil, Bild
  und Ton bis ans Ende, und eine Meldung sagt es (J5).
- **Eine Tondatei statt eines Videos** blieb als Musik liegen; jetzt sagt der Bildschirm, was es ist, und das nächste Video
  beginnt ohne sie (J6).
- **Endkontrolle ohne falschen Alarm:** Bei feinen Mustern meldete sie „Bild weicht von der Vorlage ab“, obwohl das Bild
  stimmte (J2).
- **Neue Messung für ungewöhnliche Videos vom Handy** (J1 bis J8, bei jedem Lauf).

### Runde davor: Vorbereitet für Google Play (18. Dezember 2026)

Ibo will die App für 1,99 € in Google Play anbieten („Genau bereite bitte alles vor“). Vorbereitet, ohne neue Funktion im
Schneiden:

- **Impressum und Datenschutzerklärung in der App.** Zahnrad → Impressum, Datenschutz, Lizenzen (bisher stand dort nur
  „Lizenzen und Datenschutz“ mit drei Sätzen). Die App zeigt dieselben Texte wie [IMPRESSUM.md](../IMPRESSUM.md) und
  [PRIVACY.md](../PRIVACY.md); `tools/prepare_assets.py` macht beim Bau Text daraus. Die Datenschutzerklärung nennt jetzt
  auch den Kauf über Google Play, Absturzberichte, E-Mails, die Rechte der Nutzer und die Beschwerde bei einer Behörde.
- **Prüfung der Rechtstexte** (`tools/ci/rechtstexte.py`, bei jedem Lauf): Name und Anschrift, E-Mail und Telefon im
  Impressum, derselbe Verantwortliche in der Datenschutzerklärung, kein Hinweis auf die abgeschaltete EU-Plattform zur
  Streitbeilegung. Offene Platzhalter sind für Test-APKs nur ein Hinweis; die mit dem Upload-Schlüssel signierte Fassung
  für Play (`.aab`) hängt erst am Release, wenn keiner mehr offen ist. Die APK muss beide Texte enthalten.
- **Anleitung für den Verkauf** ([docs/PLAY_STORE.md](PLAY_STORE.md)): Gewerbe und Steuern, welche Anschrift öffentlich
  wird (Händlerstatus, ab 1. März 2027 weltweit), Markenprüfung, App von Anfang an kostenpflichtig (später nicht mehr
  umstellbar), Promo-Codes für den geschlossenen Test, Gebühren, Rückgabe, Updates. Store-Texte und Einladung für die
  Tester in [docs/play/store-eintrag.md](play/store-eintrag.md).

Offen: Ibos Angaben für Impressum und Datenschutz (Name, Anschrift, E-Mail, Telefon), seine Entscheidung über die
Anschrift, Gewerbe, Konto, Screenshots. Keine Rechtsberatung; die Texte sollte eine Anwältin oder ein Anwalt prüfen.

### Runde davor: Ganze Sätze (18. Dezember 2026)

Ibo auf die Frage, was als Nächstes käme: „Lets go“ für Punkt 1, keine Schnitte mehr mitten im Satz. Gesucht, wo die
Automatik gesprochene Wörter wegnimmt, mit derselben Spracherkennung wie auf GitHub (die Modelle kamen aus der APK). Drei
Ursachen gefunden; jede ist jetzt gemessen (W2 bis W5) und hat eine Gegenprobe, die den alten Fehler zeigt:

- **Die Mitschrift brach bei Wiederholungen ab** (W2, W3). Bei „bla bla bla, bla bla bla“ schreibt Whisper „bla“ immer
  weiter. Der Arbeiter erkannte die Schleife, hörte dann aber ganz auf: Alles danach im selben Abschnitt (bis zu 28 s)
  fehlte in der Mitschrift, also auch in den Untertiteln, und die Automatik hielt die Sprache dort für Geräusche und schnitt
  sie heraus. Von Aufnahme W blieben so 11 von 25 s. Das erklärt das gekürzte „bla bla bla“ in Ibos Video vom 14. Dezember.
  Jetzt nimmt der Arbeiter die Schleife zurück, verbietet das Wort, mit dem sie wieder anfinge, und schreibt weiter
  (höchstens dreimal je Abschnitt und nicht in dessen letzten 1,5 s; dann wie bisher Schluss, und die Seite versucht es mit
  einem anderen Vorspann).
- **Gewollte Wiederholungen galten als Versprecher** (W4). „Komm, komm, komm“, „wirklich, wirklich“, „Hallo hallo“, „Ich
  weiß, ich weiß“, „und so weiter, und so weiter“: Die Suche schnitt den ersten Teil heraus, mitten im Satz. Bei „Er hat
  gesagt, bla bla bla. Und ich so, bla bla bla.“ fehlte ein halber Satz. Jetzt gilt als Stottern ein doppeltes kleines Wort
  („ich ich“) oder ein anderes Wort, das nach einem Zögern (ab 0,2 s, ohne Komma) genau zweimal kommt. Ein neuer Anlauf ist
  keine Folge aus immer demselben Wort und keine kurze Wendung (bis drei Wörter), die ohne Zögern ganz wiederholt wird und
  dort endet. Die echten Versprecher im Korpus fliegen wie vorher raus, genau die gemeinten Wörter.
- **Leise Satzenden fielen dem Pausenschnitt zum Opfer** (W5). Wer am Satzende leiser wird, liegt dort unter der Schwelle für
  Sprache, und der Pausenschnitt begann im Wort. Wörter aus der Mitschrift schützte er nicht, nur Wörter aus einer Datei.
  Jetzt beginnt eine Pause erst nach dem Ende, das Vosk gehört hat, mit derselben Luft wie nach lauter Sprache, und endet vor
  einem gehörten Anfang; ebenso der Schnitt um einen Versprecher daneben.

Unverändert: W1 an Aufnahme B liegt weiter genau an der Grenze (90 %). Ein größerer Suchbereich für den Schnitt (±30 und
±45 ms statt ±15 ms) machte B schlechter (88 % und 70 %): Die Abweichung kommt aus den Grenzen, die Vosk hört, nicht aus
dem Schnitt. Neu ist Aufnahme W (`tools/quality/make_speech.py --aufnahme w`, espeak-ng 1.51, Stimme de, 160 Wörter je
Minute); `make_speech.py` überspringt dafür ein leeres Wort, das espeak-ng 1.51 am Satzende meldet.

### Runde davor: Politur ohne neue Funktionen (17. Dezember 2026)

Ibo: „Jetzt deep polish no new features“. Durchgespielt am Rechner in Handy-Maßen (412 × 915 und 360 × 640): mehrere Videos mit Namen vom Handy, Umstellen, Entfernen und „Rückgängig“, bis eins übrig ist; „Los geht’s“ während ein Video von zwei Minuten noch gelesen wird; Abbrechen mitten im Rechnen und neu starten; Video ohne Ton, 0,6 s kurz, quer; Regie-Karte, Ergebnis, „Etwas ändern“, „Herausgeschnitten“ auf dem kleinen Handy (kein Element ragt über den Rand); alle Texte des einfachen Modus. Gefunden und behoben:

- **Namen in der Reihenfolge waren auf schmalen Handys nutzlos.** Bei 360 px Breite blieben vom Namen sechs Zeichen: Drei Videos vom Handy hießen alle „VID_20…“. Jetzt steht bei Namen vom Handy die Zeit der Aufnahme („17.12., 15:45“, mit Sekunden, wenn zwei in derselben Minute liegen), und jeder Name darf zwei Zeilen haben (M1). Ebenso der Knopf auf dem Startbildschirm: „Weiter mit deinem Clip vom 17.12., 15:45“ statt „Weiter mit „VID_20261217_154512345 – Clip““.
- **Ein fertiger Clip ging mit einem Tipp verloren.** Die Zurück-Taste des Handys und „Neues Video“ führten ohne Frage zum Anfang; der Clip war dann nur noch neu zu berechnen. Jetzt fragen beide, solange er nicht gesichert ist (E7). Gesichert, geteilt oder beim Beispiel: keine Frage. Ein zweites Zurück schließt die Frage; ihre Knöpfe sind im einfachen Modus 48 px hoch wie alle dort (E6).
- **Vorschaubilder wurden mehrfach aus der Grafikeinheit gelesen.** Farbe und Person lasen jedes Vorschaubild für sich, Chrome warnte dabei einmal je Bild (27-mal bei zwei Videos). Jetzt wird jedes Bild einmal gelesen und gemerkt; keine Warnung mehr.
- **Die Regie-Karte versprach mehr, als die App kann:** „sag „Regie“ und dann, was du willst“. Jetzt: „… und dann eine Ansage von dieser Karte“. Darunter stand schon, dass sie anderes nicht kann.

Geprüft und in Ordnung gefunden (kein Eingriff): Entfernen und „Rückgängig“ in der Reihenfolge (zurück an dieselbe Stelle), „Los geht’s“ während des Lesens, Abbrechen und neu starten, Video ohne Ton, sehr kurz und quer, Teilen sichert vorher, die Texte des einfachen Modus.

### Runde davor: Ansagen enden ohne „Danke“ (17. Dezember 2026)

Ibo nach seinem Test mit 2.0.81: „Das mit der Regie hat sehr gut geklappt. Ich wusste bloß nicht, dass ich am Ende Danke sagen muss.“ Nachgemessen: Eine Ansage endete nur an einem Punkt in der Mitschrift oder an einer Pause ab 0,7 s. „Danke.“ schreibt die Spracherkennung als eigenen Satz mit Punkt; deshalb ging es damit. Ohne „Danke“ und ohne lange Pause scheiterte gut jede zweite Ansage: Sie blieb im Video und wurde nicht umgesetzt, oder der Satz danach flog mit heraus. Die Regie-Karte riet zu „kurz Pause oder Danke“; eine kurze Pause reichte aber nicht (0,7 s), und in einem lauten Raum hört die App Pausen ohnehin schlecht.

- **Die Ansage endet an ihrem Befehl** (V19): am Tätigkeitswort oder an der kurzen Form, dazu nur, was sie ergänzt (Dauer, „groß“, „bitte“, „danke“). Ein „Danke“ oder eine Pause braucht es nicht mehr. Die alte Regel dafür (nur nach einem Tätigkeitswort oder einer Nummer, und nur, wenn danach weder eine Zahl noch „bitte“, „für“, „als“ kam) ist ersetzt.
- **„Regie“ mitten im Satz** gilt jetzt auch, wenn die Spracherkennung davor weder Punkt noch Komma setzt („… so sieht das aus Regie Bild zwei …“, wie in Ibos Video vom 14. Dezember), aber nur mit einer ganz verstandenen Ansage aus dem Kern und einem deutlichen Schluss danach.
- **Ein Punkt mitten in der Ansage** („Regie, Bild 2. 10 Sekunden.“): Ein kurzer Satz danach, der nur ergänzt, gehört dazu.
- **Die Regie-Karte** sagt jetzt: „Danach redest du einfach weiter. Ein „Danke“ brauchst du nicht.“
- **Hörtest E und F** mit echter Spracherkennung im Messlauf: kurze Pause vor der Ansage, danach sofort weiter, F mit Raumgeräusch (O4, Bericht).
- **Natürliche Formen** (V20, zweite Politur derselben Runde): Ohne „Danke“ endet eine Ansage an ihrem Befehl; was danach noch dazugehört, muss die App kennen, sonst bleibt es im Video. Durchgespielt mit gut 70 Formen, wie man sie frei sagt: „Bild zwei rein“, „zeig mal Bild zwei“, „blende Bild zwei ein“ (war ein Übergang statt des Bildes), „… ganz groß“, „… im Vollbild“, „… klein“ und „… oben rechts“ (jetzt klein in der Ecke), „Video zwei mit Ton“ (wie reinschneiden), „äh“ mitten in der Ansage, „Bild Nr. 2“, „Regie, Bild, 2“, „das muss raus“, „Bild weg“. Und: Ist ein „ab hier raus“ offen, reicht „Regie, weiter“; vorher fiel dann der ganze Rest der Aufnahme weg. In der Revision gefunden: Seit V19 las die App „Regie, Bild zwei, und so weiter“ als zwei Ansagen und ließ beide im Video; behoben.
- **Messlauf 82 hat die Aufnahmen ohne „Danke“ mit echter Spracherkennung gehört** (E und F, F mit Raumgeräusch): je 9 von 10, kein Schaden. Die eine fehlende Ansage war in C, E und F dieselbe: Whisper schreibt „Bild 2“ als „Wild 2“ oder „will 2“. Das gilt jetzt als „Bild 2“, wenn es das erste Wort der Ansage ist. Die vier Mitschriften sind als feste Prüfung gespeichert (O2): C 10, D 10, E 9, F 10.
- **In der Revisionsrunde gefunden und behoben:** „Regie: raus aus dem Bild“ und „weg vom Gesicht“ wären als „das eben raus“ gelesen worden (ein einzelnes Wort ist jetzt zu wenig); „Danke an alle“, „Bitte abonniert …“, „Groß ist …“, „Zehn Minuten später …“ nach einer Ansage gehören zum nächsten Satz; fünf neue Fallen mit „Regie“ mitten im Satz („Er hat Regie das eben raus genannt“, „Im Fach Regie Video zwei reinschneiden lernt man früh“ …) schneiden nichts.

### Runde davor: der Auslöser nach der Stelle (14. Dezember 2026)

Messlauf 69 bestätigte die Härtung für ruhiges Sprechen (C: 9 von 10) und widerlegte sie für schnelles (D: 3 von 10): Whisper schrieb „Regie“ dort als „Red“, „Redie“ und „Preghi“, im Lauf davor als „Reggie“. Eine Liste von Schreibweisen läuft dem hinterher.

- **Der Auslöser hängt nicht mehr an der Schreibweise** (V18): Ein einzelnes Wort mit „Re…“ oder „Pre…“ am Anfang einer Äußerung, abgesetzt, vor einer ganzen Ansage zum Schneiden oder mit Tätigkeitswort. Dieselbe Mitschrift danach: D 9 von 10 statt 3.
- **„Ab hier wieder“ ohne Pause weiter** wird jetzt immer als Ansage herausgenommen, auch wenn das „ab hier raus“ davor nicht erkannt wurde (vorher blieb sie hörbar im Video).
- **In der Revisionsrunde gefunden:** „Regie: ab hier wieder mehr Kontrast.“ wurde seit der Kern-Runde als „wieder rein“ gelesen, und „mehr Kontrast.“ blieb hörbar im Video; die neue Regel hätte das auf „Regie, …“ mit Komma ausgedehnt. Jetzt endet die Ansage nur dann nach „ab hier wieder“, wenn danach ein gewöhnlicher Satz von mindestens vier Wörtern weitergeht und der Rest selbst keine Ansage ist. Fünf Prüfungen dazu.
- **Das Nachspiel kennt mehrere Mitschriften je Aufnahme** (C und D aus den Messläufen 68 und 69): Jede neue Schreibweise, die ein Messlauf zeigt, bleibt als feste Prüfung erhalten.

### Runde davor: Hörtest mit natürlicher Stimme (14. Dezember 2026)

Ibo fragte, ob sich die Regie nicht ohne ihn testen lässt. Mit seiner Stimme nicht; mit einer Stimme, die wie ein Mensch klingt, schon (O4). Der erste Lauf (Messlauf 68) ergab 3 und 4 von 10 und zeigte drei echte Schwächen:

- **Whisper schreibt „Regie“ fast nie richtig.** Mit der natürlichen Stimme kein einziges Mal in 18 Ansagen: „Reggie“, „Regdie“, „Regis“, „Predi“. „Reggie“ kannte die App schon; die anderen jetzt auch, als Wörter, die wie „Regie“ klingen (V17).
- **Ein nicht erkanntes „ab hier wieder“ löschte den Rest der Aufnahme.** Whisper schrieb „Reggie, ab hier wieder, ge gossen wird bei mir …“ ohne Satzende, die Pause war kürzer als 0,7 s, die App fand die Ansage nicht. Jetzt wird geschlossen, was offen ist: mit Komma, ohne deutliche Pause, sogar ohne Auslöser. Ebenso „Zurück.“, solange eine Einblendung läuft.
- **Komma statt Punkt nach der Ansage:** Ein Wort, das nur wie „Regie“ klingt, galt bisher nur, wenn die Ansage bis zur Pause oder zum Satzende reichte. Jetzt darf danach ohne Pause weitergeredet werden; die Ansage endet am Tätigkeitswort oder an der Nummer („Predi, Bild 2 und das ist mein Kater …“).
- **Kleineres:** „zehn Sekunden raus“ ohne „letzten“; „eingeblend.“ mit verschlucktem Ende.
- **Am Test selbst:** Der Bericht für C und D meldete „nicht bestanden“, obwohl er keine Grenze hat (die Grenze fehlte in der Liste). Behoben. „Die letzten zehn Sekunden“ wertet jetzt die Sätze, die ganz im Fenster liegen. Der Bericht speichert die Wörter mit Zeiten.
- **Am Messlauf:** Der erste Versuch (Messlauf 67) scheiterte am Einrichten: Die Maschine hat Python 3.14, die Prüfsummen galten für 3.12. Jetzt Prüfsummen für 3.12 bis 3.14, und die Stimme spricht gleich zu Beginn des Laufs einen Satz zur Probe.

### Runde davor: Hörtest und Abschluss (14. Dezember 2026)

- **Die Regie verlangte „Regie“ buchstabengenau.** Im Hörtest schrieb Whisper sechsmal von neun etwas anderes („Egi“, „Beggy“, in B „Engie“), und die App fand keine Ansage. Jetzt gilt ein Wort, das wie „Regie“ klingt, wenn dahinter eine ganze Ansage aus dem Kern steht (V16).
- **Die Regie verlangte „raus“ buchstabengenau.** Whisper schrieb jedes Mal „aus“; „Regie, die letzten zehn Sekunden aus.“ blieb unverstanden, obwohl das Wort „Regie“ stimmte. Jetzt gilt „aus“ dort als „raus“, wo die Ansage sonst nichts enthält.
- **Unter dem fertigen Video stand „Es musste nichts raus“**, direkt unter „0:38 → 0:23“, wenn nur die Ansagen etwas herausgeschnitten hatten. Der Satz entfällt jetzt, sobald Ansagen umgesetzt sind (Prüfung in `tools/smoke/regie.mjs`).
- **Regie-Karte:** Der Hinweis zu Bildern und Videos war ein Absatz mit sieben Sätzen; jetzt zwei kurze. Der Satz über „Jetzt für die Kamera: …“ steht nicht mehr auf der Karte (die Ansagen gelten weiter).
- **Rundgang:** Start, Regie-Karte, Schritt 2 mit Bildern, Arbeit, Fertig und „Deine Ansagen“ in Handy-Größe angesehen (412 × 915), mit einem Video, drei Bildern und sechs Ansagen. Außer den zwei Punkten oben nichts gefunden.

### Runde davor: Regie, der Kern (13. Dezember 2026)

Vor dem Bauen nachgemessen, was der Kern heute versteht, wenn die Mitschrift nicht wie im Lehrbuch aussieht. Gefunden und behoben:

- **„Video zwei rein schneiden“ (getrennt geschrieben) wurde nicht verstanden.** Jetzt fügt die App solche Wörter zusammen („rein schneiden“, „ein blenden“, „raus nehmen“).
- **„Regie, dass eben raus.“ und „Regie, das eben heraus.“ wurden nicht verstanden** (nur „Vielleicht?“ oder gar nicht gefunden). Jetzt gelten „dass“ und „heraus“ in einer Ansage wie „das“ und „raus“.
- **Ein Punkt mitten in der Ansage** („Regie, die letzten zehn Sekunden. Raus.“): nicht gefunden. Jetzt gehört ein ganz kurzer Satz mit dem Tätigkeitswort noch dazu.
- **Ohne Pause weitergeredet** („Regie, nächstes Video einblenden und so geht es weiter …“): Die App machte daraus einen Text und schnitt den ganzen folgenden Satz heraus. Jetzt endet die Ansage am Tätigkeitswort.
- **Ein Satz ohne „Regie“ konnte in jedem Video schneiden**, auch bei jemandem, der nie Regie führt. Jetzt nur noch in Videos mit mindestens einer Ansage mit „Regie“ (V13).
- **Zwei angesagte Bilder kurz nacheinander:** Das erste stand vier Sekunden, das zweite fand keinen Platz („ging hier nicht“). Jetzt beendet das nächste Bild das vorige.
- **Angesagte Bilder standen höchstens 4,5 Sekunden**, auch mit „zehn Sekunden“; „Regie: zurück“ beendete nur Videos; jedes Bild konnte nur einmal kommen. Alle drei Grenzen sind für angesagte Bilder aufgehoben.
- **In der Revisionsrunde gefunden:** „regie nächstes video ein blenden und so geht es weiter“ (getrennt geschrieben und ohne Pause) ließ „blenden und so geht es weiter“ im Video stehen, weil „ein“ als Zahl galt. Behoben, mit Prüfung und Gegenprobe (ohne die Korrektur schlägt sie fehl).
- **Wortwahl:** Überall heißt es jetzt „Bild“ (vorher teils „Foto“), so wie in „Musik oder Bilder dazu“.

### Runde davor: Härtung und Ton am Schnitt (13. Dezember 2026)

Lauf 57 (Härtungsrunde, an der App nichts geändert) scheiterte an zwei Prüfungen, die vorher und danach bestanden. Beides waren echte Schwächen, die nur unter Last auffallen:

- **Studio-Look: falscher Schnitt mitten in einem langsamen Wechsel (A4).** Beim Suchen der Schnitte holte die App ein Bild, das Videoelement zeigte aber noch das vorige. Zwei Nachbarbilder sahen dadurch grundverschieden aus, und die App teilte die Szene. Am Handy hätte das einen Farbsprung mitten in einer Szene gegeben. Jetzt wartet die App auf das wirklich neue Bild, und jeder Schnitt muss eine Gegenprobe bestehen: dieselben zwei Bilder noch einmal frisch geholt, derselbe Sprung (A8). Eine erste Fassung der Gegenprobe verlangte ein ruhiges Bild vor und nach dem Schnitt; sie verwarf am ersten Testclip den echten Schnitt bei 17,767 s (dort bewegt sich das Bild) und wurde ersetzt. Die neue Prüfung lässt absichtlich jeden vierten Sprung ausbleiben: Der alte Stand setzt dabei einen falschen Schnitt und einen an falscher Stelle, der neue keinen.
- **Studio-Look: Ein Schnitt hinter dem letzten Vorschaubild blieb unentdeckt.** Gesucht wurde nur zwischen den Vorschaubildern. Waren noch nicht alle da, lag das Ende des Videos im Dunkeln (am ersten Testclip mit 8 statt 24 Vorschaubildern: der Schnitt bei 27,6 s fehlte). Jetzt gehören Anfang und Ende des Videos immer dazu. Nachgerechnet am ersten Testclip: Mit 8 wie mit 24 Vorschaubildern werden beide Schnitte gefunden und bestehen die Gegenprobe.
- **Vorschau: Das eingeblendete Video lief der Vorschau davon (V10; Lauf 57: 0,32 s, Lauf 59: 0,72 s statt höchstens 0,3 s).** Die Uhr der Vorschau ist die Uhr des Tons; das Zusatzvideo läuft nach der Wanduhr. Nachgestellt wurde es nur, wenn die Vorschau ein Bild zeichnet. Zeichnet sie unter Last selten, lief es in der Zwischenzeit ungebremst. Erster Versuch (Lauf 59): anhalten, sobald es 0,1 s voraus ist. Das reichte nicht, weil auch das nur beim Zeichnen geschah. Jetzt sieht zusätzlich ein Wächter alle 80 ms nach, mit der Uhr von jetzt. Nachgestellt mit einer Vorschau, die nur alle 0,6 s zeichnet, und mit vier Dauerläufern auf zwei Kernen: höchstens 0,07 s daneben. Die Prüfung misst jetzt sechsmal gegen die Uhr von genau diesem Augenblick (vorher gegen die Zeit des letzten gezeichneten Bildes, die unter Last selbst veraltet ist).
- **Berichtigt: Fotos im einfachen Modus.** Siehe „Regie, dritte Runde: was noch nicht gemessen oder gebaut ist“.

### Runde davor: Regie, schneiden und Videos per Ansage (Revisionsrunde vom 12. Dezember 2026)

Vor dem Zusammenführen gefunden und behoben:

- „im ganzen Video kräftigere Farben“ und „Kinolook für das ganze Video“ wurden als Einblendung verstanden. Jetzt braucht eine Einblendung ein Tätigkeitswort oder die knappe Form („Video zwei“).
- „Jetzt wird die Zwiebel reingeschnitten.“ galt als Ansage. Ohne „Regie“ reichen nur noch Sätze mit „einblenden“ oder mit dem Wort „Video“.
- Eine Einblendung lief über das eingefügte Video hinweg. Sie endet jetzt mit ihrer Aufnahme.
- Zusatzvideos, die nur noch als Einblendung vorkamen, fielen beim Speichern aus dem Projekt.
- In der Vorschau stand während der Einblendung ein Standbild. Jetzt läuft das Zusatzvideo mit (V10).
- Schneiden nach der Uhr nahm nur Wörter heraus; war die Stelle still, meldete die Liste „ging hier nicht“ (V9).
- Ein geladenes Foto wurde bei „Jetzt wird mein Kater eingeblendet.“ irgendwo verteilt, die Liste meldete „kein Video“ (V8).
- Ein verteiltes Foto lag auf der Einblendung.
- An einem Schnitt mit Überblendung mitten in der Einblendung kam für 0,3 s das Hauptvideo durch (V11).
- Ein Look per Ansage („ab hier Schwarzweiß“) galt für die Einblendung nur, wenn ihr Video in der Reihe hinter der Ansage stand (V11).
- In der Liste stand „4 Sekunden“, auch wenn die Einblendung früher endete. Jetzt steht die wirkliche Dauer.
- „Regie: zurück“ beendete nur Einblendungen ohne Dauer, nicht „zehn Sekunden einblenden“.
- Ein eingefügtes Video und eine Einblendung füllten das Bild immer; jetzt gilt die Bildlage, die das Video vorher in der Reihe hatte.
- Die Kriterien hießen zuerst R9 bis R19; R9 und R10 gibt es schon. Sie heißen V1 bis V11.

### Runde davor: Hintergrund, Laden und Prüfrunde über die ganze App (10. Dezember 2026)

| Was | Ursache | Wirkung |
| --- | --- | --- |
| Im Hintergrund blieb die Arbeit stehen oder die App wurde abgeräumt | kein Dienst im Vordergrund, keine Sperre für den Prozessor; die Seite galt als verdeckt | `WorkService` mit Benachrichtigung und Fortschritt, Prozessor bleibt wach, die Ansicht bleibt während der Arbeit für die Seite sichtbar; am Ende „Dein Video ist fertig“ (G1 bis G5, am Handy H8) |
| Laden bei verdeckter Seite 79 s statt 1 s | die Seite wartete zwischen den Tonstücken mit Zeitgebern, und die laufen verdeckt höchstens einmal je Sekunde | Warten über das Ereignis des Decoders; die kurzen Pausen der Seite laufen verdeckt über einen eigenen Arbeiter (`web/app/hintergrund.js`) |
| Laden las bis zum Zehnfachen des Tons aus der Datei (bei manchen Dateien fast die ganze) | je Tonstück wurden mindestens 256 KB geholt, auch wenn es 20 KB sind | nur der Ton wird gelesen, gebündelt und fünf Bündel im Voraus (L1) |
| Laden wurde durch weniger Lesen nicht schneller (7,3 s blieben 7,1 s) | die Zeit steckt im Weg jedes Tonstücks durch den Decoder, nicht im Lesen | mehrere Decoder nebeneinander (L4): 7,3 s werden 6,2 s auf zwei Kernen; am Handy offen (H9) |
| „Los geht’s“ erst nach dem Laden | der Knopf war gesperrt, solange gelesen wurde | sofort tippbar; das Lesen ist der erste Schritt im Fortschritt (L3) |
| Kurz „Dieses Video ließ sich nicht öffnen“ nach jeder Auswahl | zwischen Auswahl und Beginn des Lesens galt das Projekt als leer | die Auswahl selbst zählt schon als Laden |
| Speicher des Handys füllte sich Video für Video | zu jedem Projekt blieb eine Kopie des Videos, bis jemand das Projekt in den Profi-Werkzeugen löschte | Kopien nur für die drei zuletzt bearbeiteten Projekte (P1) |
| „Video gesichert“, obwohl das Abschließen der Datei scheiterte | die Seite wertete nur das Schreiben, nicht das Abschließen | gesichert heißt es erst, wenn die App den Ort meldet; die halbe Datei wird gelöscht |
| „Rückgängig“ nahm nach der Automatik nur den letzten Teil zurück, wenn die Seite zwischendurch verdeckt war | das Sichern beim Verdecken schloss den offenen Schritt im Verlauf | während die Automatik läuft, bleibt der Schritt offen |
| Hinweise „Lass die App offen“ und die Warnung bei Zurück | stammten aus der Zeit ohne Dienst | „Du kannst die App verlassen oder das Handy sperren. Schnittplatz arbeitet weiter und meldet sich.“ Zurück verlässt die App ohne Warnung |
| Vorschaubild des fertigen Videos fehlte, wenn die Seite beim Berechnen verdeckt war | es wurde nur mit der Anzeige des Fortschritts gezogen | es entsteht beim Berechnen selbst |
| Bau auf `main` scheiterte an L4 (Lauf 33), derselbe Code bestand in Lauf 32 | die Vergleichsdatei enthielt Zufallsrauschen, das der Kodierer mal ersetzte und mal nicht; ersetztes Rauschen würfelt jeder Decoder anders | Vergleichsdatei mit festem Anfangswert und ohne Rauschersatz; die App ist unverändert |
| Bau auf `main` scheiterte nach 25 s (Lauf 30) | die Paketquellen von GitHub antworteten nicht („Unable to locate package ffmpeg“) | bis zu drei Versuche; dazu wird der App-Teil gleich zu Beginn übersetzt, damit ein Fehler dort nach Minuten auffällt |

Geprüft und in Ordnung gefunden (kein Eingriff): gedrehte Aufnahmen (0°, 90°, 180°, 270°: die App dreht wie Chrome
selbst), Video ohne Tonspur und mit stummem Ton (laufen durch, ohne Untertitel), sehr kurzes Video (0,6 s), nur Ton
statt Video und ein Format, das das Gerät nicht lesen kann (klare Meldung und „Anderes Video wählen“), Neustart der App
(„Weiter mit …“ öffnet das gemerkte Projekt samt Video).

### Runde davor: Regie per Ansage (Review vor dem Zusammenführen, 10. Dezember 2026)

| Was | Ursache | Wirkung |
| --- | --- | --- |
| Satz davor weggeschnitten bei „nochmal näher ran“, „Brille weg“, „raus aus dem Bild“, „das nicht vergessen“, „Anfang raus“ | „raus“, „weg“, „nochmal“, „vergessen“ galten überall im Teil als „das eben raus“ | Geschnitten wird nur, wenn im Teil sonst nichts steht (enge Liste: „das“, „eben“, „Satz“, „Stück“ …) oder bei festen Sätzen („nochmal von vorne“). Verneintes schneidet nie |
| Look aus Alltagswörtern: „alles klar“, „ja natürlich“, „Film ab“, „Gold wert“ | „klar“, „Film“, „Gold“, „natürlich“ galten überall im Satz | Solche Wörter nur allein oder mit „Look“; „klar“ und „frisch“ nur mit „Look“; „natürlich“ nur mit Zusammenhang („wieder natürlich“) |
| „Musik nicht leiser“, „Untertitel nicht größer“, „Musik nicht mehr“ falsch herum | Musik und Untertitel waren von der Prüfung der Verneinung ausgenommen | Jede Regel sagt selbst, wann sie die Verneinung meint („keine Musik“, „nicht so laut“); sonst nicht verstanden |
| „weniger Zoom“, „weg mit dem Zoom“ zoomten näher; „Blende weg“ setzte eine Blende; „Kontrast wie vorher“ gab mehr Kontrast | „Zoom“, „Blende“, „Kontrast“ allein reichten | Richtung wird gelesen; „Kontrast“ heißt nur allein „mehr“ |
| „heller, aber nicht zu hell“ hob sich auf, „nicht zu warm“ machte kälter | „zu hell“ galt als Beschwerde, auch mit „nicht“ davor | „nicht zu …“ ist eine Grenze: die Anweisung davor wird „etwas“ |
| „ab hier alles in Schwarzweiß“ galt fürs ganze Video; „Zoom rein, aber nur kurz“ galt ab hier | „alles“ schlug „ab hier“; nachgeschobener Umfang wurde nicht gelesen | „ab hier“ gilt; „aber nur kurz“, „überall“, „aber nur ein bisschen“ ändern die Anweisung davor |
| „Schnitt. Ich war zu dunkel angezogen.“ hellte auf; nach „Regie: Schnitt.“ galt der nächste Satz als Anweisung | „Kamera.“ und „Schnitt.“ prüften nicht, ob jemand erzählt; das Ziel nach „Regie“ durfte am Satzende stehen | Wer erzählt („ich“, „war“ …), gibt nach „Kamera.“ oder „Schnitt.“ keine Anweisung; das Ziel gehört nur ohne Satzende zum Auslöser |
| „Schritt“ galt als „Schnitt“, „Nachtaufnahme“ als „Nahaufnahme“ | unscharfes Vergleichen mit einem oder zwei Fehlern | Ziele nur genau; zwei Fehler erst ab 12 Buchstaben |
| Ohne Pause weitergeredet: ganzer Satz weg oder Ansage nicht erkannt | Die Ansage reichte immer bis zum Satzende | Sie endet nach dem letzten verstandenen Teil, wenn danach nur erzählt wird |
| „näher ran“, Text und Blende als Letztes in einer Aufnahme wirkten nicht | Nur die Farbe ging in der nächsten Aufnahme weiter | Alle gehen dort weiter |
| „Musik leiser“ ohne Musik stand als „umgesetzt“ | wurde nicht geprüft | „ging hier nicht“ |
| Wörter galten als bekannt, die in keiner Regel stehen | Die Liste der bekannten Wörter las auch Kommentare und Namen im Code | Sie liest nur noch die Muster der Regeln und die Listen |
| „Etwas ändern“ mit Musik und Ansagen hätte 9 Bedienelemente gehabt (E2: höchstens 8) | „Deine Ansagen“ stand unter „Fertig“ und noch einmal unter „Etwas ändern“ | steht nur unter „Fertig“; Zurück verwirft dort die Schalter |

### Runde davor: Regie per Ansage (Revisionsrunde vom 10. Dezember 2026)

| Was | Ursache | Wirkung |
| --- | --- | --- |
| Falsch herum verstanden: „zu warm“ machte wärmer, „Kontrast bitte runter“ gab mehr Kontrast, „Zoom wieder raus“ und „Zoom aus“ zoomten näher, „Schwarzweiß wieder aus“ schaltete Schwarzweiß ein, „Untertitel sind zu klein“ machte sie kleiner | Die Regeln suchten das Stichwort („warm“, „Kontrast“, „Zoom“, „klein“) und sahen die Richtung nur direkt daneben | Beschwerden („zu …“, „nicht so …“) gelten als Gegenrichtung. Die Richtung zählt auch mit Abstand („Kontrast bitte runter“). Ein Look mit „aus“, „weg“ oder „raus“ endet |
| Verneintes umgesetzt: „kein Schwarzweiß“, „hier keine Blende“, „nicht näher ran“ | Verneinung wurde nur beim Schneiden geprüft („nicht raus“) | „kein Schwarzweiß“ → wieder Farbe, „keine Blende“ → harter Schnitt, „nicht mehr so nah“ → wieder weiter weg. Jede andere verneinte Anweisung zu Bild, Übergang, Stil und Einstieg bleibt unverstanden und steht in der Liste |
| Satz davor herausgeschnitten, obwohl es um Farbe ging: „Kontrast raus“, „den Kontrast ein wenig rausnehmen“, „Kinolook raus“ | „raus“ galt als „das eben raus“, außer bei Musik, Untertitel, Text, Titel, Ton | „raus“ ist kein Schnitt, sobald Kontrast, Farbe, Helligkeit, Wärme, Licht, Look, Filter, Effekt, Zoom oder Lautstärke genannt ist |
| „Titel raus“ setzte den Titel „Raus.“, „schreib hier hin: Das ist wichtig“ den Text „Hin: Das ist wichtig.“ | Alles nach dem Textwort galt als Inhalt | Nach einem Doppelpunkt beginnt der Inhalt. „raus“, „weg“, „aus“ allein sind kein Inhalt: Das bleibt unverstanden |
| Doppelte Wirkung: „freundlicher und heller“ hellte zweimal auf | zwei gleiche Aktionen aus einer Ansage | gleiche Aktionen zählen einmal |
| Normale Sätze geschnitten: „Regie? Brauche ich nicht, ich mach das allein.“, „Regie. Hier sitzen drei Leute.“ | Fragezeichen galt als Absetzen; „hier“, „ab“, „noch“, „dazu“, „etwas“ galten als Befehlswörter | Fragezeichen setzt nicht ab. Diese Wörter sind keine Befehlswörter mehr. Unverstandenes mit „ich“, „wir“, „ist“, „war“ … wird nie geschnitten. Nach Punkt oder Komma braucht es ein Befehlswort, sonst ist es ein normaler Satz |
| Ansage nicht gefunden oder das Wort davor blieb im Video: „Und Regie: …“, „So, Regie: …“, „Okay, Regie: …“, „Kurze Regieanweisung: …“ | „Regie“ musste das erste Wort nach einer Pause oder einem Satzzeichen sein | höchstens zwei kleine Wörter davor gehören zum Auslöser und werden mit herausgeschnitten |
| Nicht verstanden: „das Gesicht größer“, „die Farben etwas zurücknehmen“, „die Musik ist zu laut, leiser bitte“, „im TikTok-Stil“, „Podcast-Stil“ | fehlende Wortformen | ergänzt |
| Ausschalten holte nicht alles zurück: Musik-Lautstärke, weggenommene Musik, Untertitel an oder aus und ihre Größe, ein eigener Titel oder Schlusstext | Der nächste Lauf nahm nur Texte, Einstieg, Titel und Schlusstext der Ansagen weg. Mit ausgeschalteter Musik-Automatik wurde die Musik bei jedem Rechnen noch einmal leiser, ein eigener Titel war nach einer Titel-Ansage verloren | Die App merkt sich, was vor den Ansagen galt, und stellt genau das beim nächsten Lauf wieder her, außer du hast es seither von Hand geändert. Geprüft in `regie.mjs`, auch nach Speichern und Laden |
| Claude: frei erfundener Text möglich, Ausfall wurde gemerkt | Die Prüfung der Antwort ließ jeden Text bis 200 Zeichen zu. Lief die Zeit ab, galt die Ansage als „gedeutet, nichts gefunden“ und wurde nie wieder gefragt | Text, Titel und Schlusstext von Claude nur, wenn jedes Wort in der Ansage gesagt wurde. Ohne brauchbare Antwort wird nichts gemerkt, der nächste Lauf fragt wieder |
| Wirkung konnte ein paar Bilder zu spät einsetzen, ein Übergang den Schnitt verfehlen | Zone und Übergang hingen am Beginn des ersten behaltenen Stücks nach der Ansage. Verschiebt die Endkontrolle diesen Schnitt danach, passte es nicht mehr | Die Zone beginnt in der Mitte der Ansage (die ist herausgeschnitten), der Übergang gilt für den Abschnitt, der zwischen dort und kurz nach der Ansage beginnt |
| Liste sagte „umgesetzt“, obwohl nichts geschah | Farbe ohne Stelle danach (Ansage ganz am Ende); Blitz, den der Abstand der Blitze (Ü6) streicht | in beiden Fällen steht „ging hier nicht“ dabei |
| Mehrere Ansagen zur Farbe konnten über das Ende des Reglers hinaus addieren | Summe ohne Grenze | Summe je Regler begrenzt |

### Runde davor: Übergänge

| Was | Ursache | Wirkung |
| --- | --- | --- |
| Knacken an etwa jedem zweiten Schnitt (Ü7), jeder Export mit Schnitten, auch ohne Übergang | Jeder Abschnitt bekommt einen eigenen Verstärker, der im Web Audio auf 1 steht, bis sein erster Zeitpunkt kommt. Der Schnitt liegt durch Rundung manchmal einen Hauch nach dem Abtastwert, mit dem die Quelle anfängt: Dieser eine Wert ging mit voller Lautstärke durch, bis −14 dBFS über 4 kHz. Gefunden mit dem Dauerton des Übergangsmusters, in Chrome nachgestellt (12 von 23 Schnittzeiten betroffen) | Verstärker stehen von Anfang an auf 0, für Abschnitte, Spuren im Mehrspur-Modus und Musik. Am Schnitt jetzt höchstens −83,6 dBFS über 4 kHz |
| Altes Bild stand im Übergang (Ü3) | Überblenden, Schieben und Wisch zeigten das letzte Bild vor dem Schnitt, 0,3 s lang stehend, dazu ein Bild doppelt am Schnitt | Griff wie in Premiere: Das alte Bild läuft aus dem Material hinter seinem Schnitt weiter. Der Leser, der es bis zum Schnitt gelesen hat, liest weiter; das neue Bild bekommt einen eigenen (höchstens zwei zugleich). Es steht nur, wo kein Material mehr ist oder sein eigener Übergang noch lief |
| Lücke beim Wisch (Ü5) | Ab 62 % des Wegs zeichnete die Seite das alte Bild nicht mehr: links blieb für ein Bild ein dunkler Streifen von rund 60 Pixeln. Danach reichten die Kopien des neuen Bilds nicht bis an den rechten Rand, zwei Bilder lang ein Schatten | Erst beide Bilder deckend an ihrem Platz, darüber die Bewegungsspur. Gleich starke Kopien wie vorher (je ein Achtel) |
| Blitze ohne Abstand (Ü6) | Mit „auch an Schnitten im selben Video“ und schnellen Schnitten blitzte es bis zu viermal je Sekunde; ITU-R BT.1702-3 erlaubt drei | Blitz, Schwarzblende und Lichtleck höchstens einmal je Sekunde, dazwischen harter Schnitt. Unter „Bild → Übergänge“ steht es dabei |
| Vorschau: altes Bild stand beim Abspielen, angehalten zeigten Schieben und Wisch den leeren Grund | Die Vorschau hielt das Video des alten Abschnitts am Schnitt an. Ohne altes Bild schob die Seite das neue trotzdem ins Bild | Griff auch in der Vorschau: Das Video des alten Abschnitts läuft 0,3 s weiter (Ausnahme siehe „Bekannte Abweichungen“). Ohne altes Bild das neue Bild, wie schon beim Überblenden |

### Runde davor: Untertitel, Schnitt, Ton zu Bild (in `main`)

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

1. Zusammenführen in `main` (deine Freigabe): Hintergrund, Laden und die Prüfrunde. Dann baut GitHub die APK.
2. Tests am Handy, die größten zuerst:
   - **H8, im Hintergrund:** ein Video von mindestens 3 Minuten, „Los geht’s“, Handy sperren. Ist es nach der üblichen
     Zeit fertig? Zeigte die Benachrichtigung den Fortschritt?
   - **H9, Laden:** Wie schnell ist „Los geht’s“ da, wie lange liest ein Video von 10 Minuten?
   - **H7, Regie an deiner Stimme:** eine Aufnahme mit 10 Ansagen von der Regie-Karte, dazu ein paar normale Sätze mit
     „Kamera“ und „im Schnitt“.
   - **H10, langes Video:** 10 Minuten durch den einfachen Weg.
   - Danach: der einfache Weg bis „Teilen“ (öffnet WhatsApp oder Instagram das Video?), Praxistest mit drei Leuten
     (H6), Messlauf (beide Dateien), Selbsttest, Lautheit an einer echten Aufnahme, „Text zum Einlesen“ samt Dauer des
     Mitschreibens, Tempo und Standfestigkeit (H1 bis H5, U5).
3. Deine Aufnahme aus H7 (wenn du willst) als feste Vergleichsaufnahme mit gesprochenen Ansagen: Dann misst GitHub bei
   jedem Push auch, ob Whisper die Ansagen hört.
4. Studio-Look, dann die Lücken aus den Tests, die größte zuerst.
