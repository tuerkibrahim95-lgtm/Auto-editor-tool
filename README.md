# Schnittplatz

Kleines Instagram-Studio fürs Handy: Rohvideo rein, fertiges Hochkant-Video raus. Schnitt, Untertitel Wort für Wort, Bilder an der richtigen Stelle, Farbe, Studio-Ton, Export als MP4. Die Spracherkennung (Whisper) läuft direkt auf dem Gerät, ohne Internet; wo jedes Wort beginnt und endet, hört danach Vosk. Auf Wunsch führt Claude Regie: Titel, stärkster Einstieg, Kürzungen, Betonungen.

## Am Handy installieren

1. [Schnittplatz.apk](../../releases/latest/download/Schnittplatz.apk) am Handy herunterladen (rund 370 MB, am besten im WLAN). Der Link lädt immer die neueste Fassung; ältere stehen unter [Releases](../../releases).
2. Öffnen und installieren. Android fragt beim ersten Mal, ob der Browser oder die Dateien-App Apps installieren darf: erlauben.
3. Neue Fassungen installieren sich über die alte. Projekte bleiben erhalten, weil jede Test-APK mit demselben Test-Schlüssel signiert ist.

Voraussetzung: Android 10 oder neuer, aktuelle „Android System WebView“ (kommt über den Play Store).

### So geht's

Die App startet im einfachen Modus, gedacht für alle, die noch nie geschnitten haben:

1. **Video auswählen** oder **Jetzt filmen**: drei kurze Filmtipps, dann geht die Kamera deines Handys auf. Nach dem Haken ist die Aufnahme gleich da; sie liegt auch in deiner Galerie.
   Ist das Video länger als drei Minuten, macht die App auf Wunsch **mehrere kurze Clips** daraus: Sie hört es durch, schlägt die besten Stellen vor, du wählst aus, und alle entstehen in einem Rutsch. Musik und Bilder aus Schritt 2 gelten für jeden Clip. Bei Videos im Querformat folgt der Ausschnitt dem, der gerade spricht.
2. **Stil antippen** (Hollywood, TikTok, Podcast oder Doku) oder über das Bild wischen, dann **Los geht's**. Dein eigenes Video füllt den Bildschirm, in den Farben des Stils und mit seinen Untertiteln. Während du aussuchst, hört die App schon zu; danach nimmt sie Versprecher, Ähms und lange Pausen raus, setzt Untertitel, Farbe und Ton und rechnet das fertige Video. Dabei siehst du es entstehen: links der Linie fertig, rechts noch roh.
3. **Video sichern.** Der fertige Clip läuft von selbst los. Gesichert landet er in der Galerie im Ordner Schnittplatz. **Teilen** gibt es direkt an WhatsApp, Instagram, TikTok und Co.

Die Bedienung liegt als mattes Glas vor deinem Bild. Das Glas nimmt die Farben dahinter an und tönt sich selbst so, dass jede Schrift lesbar bleibt (`web/app/mattscheibe.js`, Kriterien Z1 bis Z9 in `docs/ABNAHME.md`).

**Ändern** zeigt oben dein Video und darunter fünf Bereiche: Schnitt, Text, Bild, Ton, Mehr. Was du änderst, siehst du sofort im Bild. Im **Schnitt** steht dein Video als Text, Satz für Satz: Ein Tipp spielt den Satz, „Raus“ nimmt ihn aus dem Video, „Rein“ holt ihn wieder. Was die App herausgeschnitten hat, steht durchgestrichen an seinem Platz, mit dem Grund, und kommt genauso zurück. Unter **Text**: Größe und Platz der Untertitel, eine eigene Überschrift, und „Ein Wort ist falsch“ (ein falsch erkanntes Wort richtig schreiben; mit „Ja, merken“ schreibt die App einen Namen künftig gleich richtig). Unter **Bild**: Stil, Ausschnitt (näher ran), Helligkeit und Farben. Unter **Ton**: Musik, Rauschen entfernen, das Geräusch am Schnitt. Unter **Mehr**: Format (Hochkant, Beitrag, Quadrat, Quer) und wie viel herausgeschnitten wird. Was du gewählt hast, bleibt, auch wenn die App neu rechnet. Kriterien AE1 bis AE14 in `docs/ABNAHME.md`. **Für Profis** (am Start) öffnet den vollen Schnittplatz: sechs Gruppen statt einzelner Reiter, jede Seite und jeder Bereich mit einem **?**, das in zwei Sätzen erklärt, was er tut. Oben links führt **Einfach** zurück, die Zurück-Taste des Handys auch.

### Regie per Ansage

**Ausschalten:** Start → „Jetzt filmen“ → „Beim Filmen Regie führen“ → „Auf Ansagen hören: Aus“. Dann schneidet die App Pausen und Versprecher, und alles, was du sagst, bleibt im Video. Die App kann nur, was auf der Karte steht; freie Wünsche („Bild in meine Hand“, „Clips zusammenführen“) versteht sie nicht und lässt sie im Video stehen.

Beim Filmen sagst du einfach, was du willst. Der Kern sind zwei Dinge: **schneiden** und **einblenden**. Die Automatik findet die Ansage, schneidet sie aus Bild, Ton und Untertiteln und setzt sie genau an der Stelle um. Was geht, zeigt die **Regie-Karte** („Jetzt filmen“ → „Beim Filmen Regie führen“). Unter „Fertig“ steht **Deine Ansagen**: jede mit Schalter, Unverstandenes wörtlich, nichts verschwindet still.

**Die Regie fragt nach.** Hat die App eine Ansage nicht sicher verstanden, steht unter dem fertigen Clip als gelber Knopf „Die Regie hat eine Frage“. Jede Frage zeigt, was die App gehört hat, spielt die Stelle vor und lässt dich entscheiden: drin lassen oder rausschneiden. Bis dahin gilt das Sichere: Ein Satz, der eine Ansage sein könnte, bleibt im Video. Was beantwortet ist, fragt sie nicht noch einmal (RF1 bis RF7 in `docs/ABNAHME.md`).

Schneiden: **„Regie: das eben raus“**, **„Regie: die letzten 20 Sekunden raus“**, **„Regie: ab hier raus“** … **„Regie: ab hier wieder“**.

Nach der Ansage redest du einfach weiter: Die App erkennt ihr Ende am Befehl selbst. Ein „Danke“ oder eine lange Pause braucht es nicht (V19 in `docs/ABNAHME.md`). Freiere Formen wie „Bild zwei rein“, „blende Bild zwei ein“, „Bild zwei klein“ oder „Video zwei mit Ton“ versteht sie auch (V20).

Bilder und Videos: Bilder lädst du im zweiten Schritt mit dem Knopf „Bilder“ (Musik mit dem Knopf daneben); dort stehen sie mit ihren Nummern. **„Regie: Bild zwei“** setzt genau dieses Bild an diese Stelle (etwa vier Sekunden, mit „zehn Sekunden“ länger, mit „groß“ bildfüllend, oder bis **„Regie: zurück“**). **„Regie: nächstes Bild“** nimmt das nächste. Heißt eine Datei „kater.jpg“, geht auch „Regie: Bild Kater“. Ohne Ansage geht es auch: Sind die Bilder geladen, fragt die App gleich nach einem **Stichwort** (später öffnet ein Tipp auf das Bild die Felder wieder); fällt das Wort, kommt das Bild. Darunter trägst du die **Quelle** ein, sie steht dann ganz klein unten am Bild (M10 bis M14). Videos, in denen nicht gesprochen wird, genauso: **„Regie: nächstes Video einblenden“** (deine Stimme läuft weiter) und **„Regie: Video zwei reinschneiden“** (mit eigenem Ton).

Führst du in einem Video Regie, versteht die App dort auch klare Sätze ohne das Wort („Jetzt wird mein Kater eingeblendet.“, „Das schneiden wir später raus.“); unklare bleiben im Video und stehen nur als Vorschlag in der Liste. In einem Video ganz ohne „Regie“ schneidet kein Satz etwas heraus.

Die Spracherkennung schreibt nicht immer, was du sagst: Aus „Regie“ macht sie oft „Reggie“, „Regis“ oder „Regdie“. Deshalb achtet die App auf die Stelle, nicht auf die Schreibweise: Ein einzelnes Wort mit „Re…“ am Anfang einer Äußerung gilt als „Regie“, wenn dahinter eine klare Ansage zum Schneiden oder Einblenden steht. „aus“ gilt als „raus“. Ein „ab hier wieder“ wird besonders großzügig erkannt, damit nach einem „ab hier raus“ nicht der Rest fehlt. Ein Hörtest im Messlauf prüft das mit zwei künstlichen Stimmen (einer, die wie ein Mensch klingt) und echter Erkennung.

Weitere Ansagen gelten weiter, stehen aber nicht mehr auf der Karte und werden nicht ausgebaut: Kamera („näher ran“), Farbe („mehr Kontrast“), Text („Text: Drei Tipps“), Ton und Stil. Was die App noch nicht kann (Zeitlupe, Kapitel …), sagt sie. Mit eigenem Claude-Schlüssel und „Claude führt Regie“ versteht sie auch frei formulierte Ansagen.

### Ton am Schnitt

Welcher Ton an einem Übergang kommt, suchst du dir aus: Wisch, Sanfter Wisch, Klick, Kamera, Plopp, Wumms oder keiner. Unter „Fertig“ → „Ändern“ → Ton → **Geräusch am Schnitt** antippen, dann hörst du ihn. Die App merkt sich die Wahl für künftige Videos. In den Werkzeugen für Profis steht dasselbe unter Ton → Effekte.

### Gesang stimmen

Singst du in deinem Video, erkennt die App das, stimmt die Töne (Autotune) und mischt die Stimme ab. Unter dem fertigen Video steht dann **„Gesang gestimmt: 75 % (Pop)“**. Ein Tipp darauf öffnet **Gesang stimmen**: Eine Stelle deines Lieds spielt in der Schleife, und du schaltest beim Hören zwischen **Original** und **Bearbeitet** um, beide gleich laut. Der Regler stellt ein, wie stark gestimmt wird: „Aus“ (0 %), „Natürlich“, „Pop“ (die Töne sitzen, Vibrato und Schleifer bleiben), „Deutlich“ (ab 80 %, das Vibrato wird ruhiger) bis „Effekt“ (100 %, hart auf den Ton). Der Ton folgt dem Regler schon beim Ziehen: Eine neue Stärke hörst du nach etwa einer Sekunde, eine, die du schon gehört hast, sofort, ohne dass das Video neu berechnet wird; ein Bild zeigt deine Tonhöhe, wie gesungen und wie gestimmt. Mit „Übernehmen“ rechnet die App das Video neu und merkt sich die Stärke für die nächsten Videos.

Hält die App dein Lied für gesprochen, schaltest du das Stimmen selbst ein: „Ändern“ → Ton → **Hier wird gesungen** → „Als Gesang bearbeiten“. Umgekehrt führt dort „Hier wird gesprochen, nicht gesungen“ zurück zum Sprechvideo.

### Claude (freiwillig)

Zahnrad oben rechts → API-Schlüssel von [console.anthropic.com](https://console.anthropic.com/settings/keys) eintragen, Modell wählen. Der Schlüssel liegt verschlüsselt im Android-Keystore. An Claude gehen nur der Text des Transkripts und ausgewählte Bilder, nie Video oder Ton. Ohne Schlüssel läuft alles andere genauso; der Schalter „Claude führt Regie“ in der Automatik ist dann aus. Sobald ein Schlüssel gespeichert ist, schaltet er sich ein.

## Wie die App aufgebaut ist

```
web/schnittplatz.html      Der Schnittplatz selbst (eine Datei, genau wie das Artifact in Claude)
web/app/hintergrund.js     Arbeiten im Hintergrund: meldet der App, dass gerechnet wird (Dienst, Benachrichtigung),
                           und hält die kurzen Pausen der Seite pünktlich, wenn sie verdeckt ist
web/app/bridge.js          Brücke zur App: Sichern in Filme/Bilder/Downloads, Claude über eigenen Schlüssel,
                           Bildschirm an bei Export und Mitschreiben, Zurück-Taste, Platz beim Tippen, Zahnrad,
                           Kopien alter Videos aufräumen
web/app/wortgrenzen.js     Wortgrenzen hören: Vosk legt den Text (von Whisper oder eingefügt) auf die Sprache
web/app/einfach.js         Einfacher Modus (Video wählen, Stil, Sichern, Ändern mit Schnitt als Text, Rückfragen der Regie),
                           Gruppen der Werkzeuge, „?“ an jedem Bereich
web/app/mattscheibe.js     Mattes Glas über dem eigenen Bild (gerechnet, nicht gefiltert) und die schräge Schnittkante
web/app/clips.js           Aus langen Videos kurze Clips: durchhören, Stellen vorschlagen, Ausschnitt ohne neu zu rechnen
web/app/blick.js           Der Ausschnitt folgt dem, der spricht (Gesichter finden mit web/app/gesicht.onnx)
web/app/startbild.svg      Die Figur am Start, solange es noch keinen eigenen Clip gibt
web/app/erklaerungen.js    Die Texte hinter dem „?“ (je höchstens zwei Sätze, einfache Sprache)
web/app/regie.js           Regie per Ansage: Ansagen finden und verstehen, Zonen für Farbe und Zoom, „Deine Ansagen“
web/app/studio.js          Studio-Look: teilt ein Video an harten Schnitten mit anderem Licht und misst jede Szene einzeln
web/app/belichtung.js      Belichtung und Kontrast: Gesicht aufs Ziel, Schwarz und helle Flächen halten, flaue Bilder strecken
web/app/gesang.js          Gesang stimmen im einfachen Modus: Stufen der Stärke, Stelle im Lied, Vorschau (Original und
                           Bearbeitet, gleich laut), Bild der Tonhöhe
web/fonts/                 Schriften lokal (statt Google Fonts), erzeugt mit tools/make_fonts.py
web/asr/                   Beschreibung des Sprachmodells (Whisper small, int8, ONNX)
tools/prepare_assets.py    Baut die Inhalte der App: passt die Seite für die App an, lädt die Modelle (geprüft per SHA-256)
tools/smoke/smoke.mjs      Prüft die Seite in Chrome: Selbsttest, Sichern, Claude-Weg, Tippen, Export, echtes Mitschreiben
tools/smoke/bedienung.mjs  Misst die Bedienung: Taps bis zum fertigen Video, Fachwörter, Erklärungen, Tippflächen, Rückwege,
                           dazu auf jedem Bildschirm das matte Glas (Kontrast, eine Kartenart, keine Verläufe)
tools/smoke/hintergrund.mjs Misst Hintergrund und Laden: der einfache Weg bei verdeckter Seite, Meldungen an die App, Lesemenge
tools/smoke/belichtung.mjs Misst Belichtung und Kontrast an gezeichneten Bildern (Gegenlicht, zu dunkel, zu hell, flau, Looks)
tools/smoke/gesang.mjs     Misst das Stimmen von Gesang an künstlichem Gesang (Natürlich, Pop, Effekt; ohne Browser)
tools/smoke/gesang-echt.mjs  Misst Erkennen und Stimmen an echten Stimmen (tools/quality/referenz/gesang, ohne Browser)
tools/smoke/eingaben.mjs   Misst ungewöhnliche Videos vom Handy: gedreht, quer, abgeschnitten, Tondatei, HEVC, Gesang
tools/smoke/gesang-hoeren.mjs  Misst „Gesang stimmen“ im einfachen Weg: Regler, Vorschau, fertiges Video
tools/smoke/aendern.mjs    Misst „Ändern“ und die Rückfragen der Regie: Schnitt als Text, Vorschau, was nach neuem Rechnen bleibt
tools/logo.py              Das Zeichen der App aus einer Quelle: Symbol in allen Größen, Bilder für Google Play (--pruefen)
tools/smoke/ladezeit.mjs   Misst von Hand, wie lange ein Video lädt und womit die Zeit vergeht (nicht im Bau)
tools/ci/                  Für GitHub: ob ein Lauf misst (messplan.sh), gemessene Stände merken, Test-APKs im privaten Repo
android/                   Android-Projekt: eine Activity mit WebView, Inhalte aus der App selbst (kein Server, kein Netz),
                           dazu WorkService: der Dienst, der die App im Hintergrund am Arbeiten hält
android/model/             Asset Pack für Google Play: die Sprachmodelle, Whisper und Vosk (Play erlaubt im Basis-Modul nur 200 MB)
.github/workflows/         GitHub baut bei jedem Push Bundle (AAB) und Test-APK, auf main ein Release, und misst nach tools/ci/messplan.sh
```

Die Seite selbst kommt in der App nicht ins Netz: Die App liefert ihr nur die eigenen Inhalte, alles andere wird abgelehnt (Content-Security-Policy in `AssetServer`, zusätzlich `shouldInterceptRequest`). Nur die Anfrage an Claude geht hinaus, und die stellt die App, nicht die Seite.

Die Seite bleibt die eine Quelle. Was die App anders braucht, steht als Liste in `tools/prepare_assets.py` (`PATCHES`) und wird bei jedem Bau neu angewendet. Ändert sich die Seite so, dass eine Stelle nicht mehr passt, bricht der Bau mit einer klaren Meldung ab.

## Grenzen am Handy

- **Arbeitet im Hintergrund weiter.** Nach „Los geht's“ kannst du die App wechseln oder das Handy sperren: Ein Dienst mit Benachrichtigung („Schnittplatz arbeitet … 42 %“) hält die App am Laufen und den Prozessor wach, am Ende meldet sie „Dein Video ist fertig“. Beim ersten Mal fragt Android, ob die App Benachrichtigungen zeigen darf; ohne Erlaubnis rechnet sie trotzdem weiter, nur ohne Anzeige. Bleibt die App offen, bleibt der Bildschirm von selbst an. Manche Hersteller (Xiaomi, Huawei, ältere Samsung) beenden Apps im Hintergrund trotzdem, wenn ihr Akku-Sparen streng eingestellt ist; dann ist das Projekt gemerkt, und der Vorgang beginnt von vorn. Android 15 und neuer erlauben solche Dienste höchstens sechs Stunden am Tag.
- **Mitschreiben braucht Zeit und Speicher.** Whisper rechnet in der WebView auf einem Kern. Je nach Handy kann das länger dauern als das Video selbst. Das Modell belegt dabei mehrere hundert MB Arbeitsspeicher. Auf Geräten mit 4 GB oder weniger kann Android die Ansicht deshalb neu laden. Danach hört Vosk die Wortgrenzen (am Rechner rund ein Sechstel der Länge des Videos, 115 MB); Whisper hat seinen Speicher dann schon freigegeben.
- **Material liegt doppelt, aber nur für die letzten drei Projekte.** Die Seite merkt sich importierte Videos im Speicher der App, damit ein Projekt nach dem Schließen wieder aufgeht. Ein Video von 1 GB belegt also zusätzlich 1 GB. Behalten werden die Kopien der drei zuletzt bearbeiteten Projekte; ältere Projekte bleiben in der Liste, ihr Video wählst du beim Öffnen noch einmal aus. Die Originale in der Galerie bleiben unberührt.

## Qualität: woran gemessen wird

Die Grenzen mit Zahlen, ihre Herkunft und der letzte Stand stehen in [docs/ABNAHME.md](docs/ABNAHME.md). Kurz:

- **Am Handy:** Zahnrad → Messlauf. Die App rechnet zwei Prüfmuster und sichert sie in Filme/Schnittplatz: `schnittplatz-messung-<Datum>-<Uhrzeit>.mp4` (Farbfelder, Bildzähler, Blitz und Piepton) und `schnittplatz-uebergaenge-<Datum>-<Uhrzeit>.mp4` (jede Art Übergang an Schnitten, nach festem Plan). Das offene Projekt bleibt unter „Projekte“.
- **Auswerten:** `python3 tools/quality/measure.py schnittplatz-messung-….mp4 --muster --quelle web/app/muster.mp4 --ohne-ton` prüft Datei, Bildfolge, Farbtreue, Bildtreue und den Versatz von Ton zu Bild. `python3 tools/quality/measure_transitions.py schnittplatz-uebergaenge-….mp4` prüft die Übergänge: Lage am Schnitt, Verlauf, keine Standbilder, saubere Ränder, keine Lücken, Blitze nach ITU-R BT.1702-3, kein Knacken im Ton. Beide brauchen ffmpeg und numpy. Werkbank: `node tools/smoke/messlauf.mjs` (Messlauf in Chrome, danach gemessen).
- **Lautheit:** `python3 tools/quality/measure.py export.mp4` an einem Export mit Sprache.
- **Untertitel und Schnitt:** Drei Vergleichsaufnahmen mit bekannten Wortzeiten (`tools/quality/referenz`, verschiedene Texte, Stimmen, Tempi) werden mit der echten Spracherkennung mitgeschrieben, die Wortgrenzen hört Vosk. `tools/quality/measure_captions.py` misst Trefferquote, Einsatz der Wörter, die Untertitel-Datei nach Netflix, Karten im Bild und Schnitte an Wortgrenzen. Werkbank für Arbeiten an den Wortzeiten: `node tools/smoke/wortzeiten.mjs a b c` (Erkennung zwischengespeichert, danach Sekunden; `SP_TEXT=1` für eingefügten Text, `SP_OHNE_VOSK=1` zum Vergleich ohne Vosk).
- **Ganze Sätze:** `node tools/smoke/ganze-saetze.mjs` prüft, dass die Automatik kein gesprochenes, gewolltes Wort wegnimmt: gewollte Wiederholungen gegen echte Versprecher (am Text, `tools/smoke/versprecher-korpus.json`), eine Aufnahme voller Wiederholungen („bla bla bla, bla bla bla“, die Mitschrift darf dort nicht abbrechen) und eine mit leisen Satzenden, jeweils mit Gegenprobe. Ohne Sprachmodell nur der Text: `SP_NUR=korpus`.
- **Belichtung und Kontrast:** `node tools/smoke/belichtung.mjs` zeichnet einen Sprecher vor einer Wand, richtig belichtet und wie von einer Kamera verdorben (Gegenlicht, zu dunkel, zu hell, flau), dazu Bilder, die bleiben sollen (gut belichtet, hell gewollt, Nacht, dunkle Haut, ohne Person). Gemessen wird wie in der App: Gesicht, Wand, Schwarz und Weiß nach der Automatik, dazu die Looks der vier Stile. Gegenprobe im selben Lauf: derselbe Weg ohne `web/app/belichtung.js`. Dazu der Regler „Bildbearbeitung“: 0 % das Original, 100 % wie bisher, dazwischen die Mischung (B4 bis B17 in [docs/ABNAHME.md](docs/ABNAHME.md)).
- **Gesang stimmen:** `node tools/smoke/gesang.mjs` lädt den Rechen-Arbeiter für Stimme und Musik aus der gebauten Seite und stimmt künstlichen Gesang mit bekannter Wahrheit wie die App (zehn Lieder: Pop, tiefe Männerstimme, Töne außerhalb der Tonart, schnelle Läufe, Zimmer mit Hall, Sopran, Bass, Liedtext mit Konsonanten und rauen Enden, gesprochene Sätze im Lied, Musik im Mikrofon; dazu drei Minuten am Stück). Gemessen werden die Töne nachher (Mitte, Vibrato, Schleifer), Klicks, Pegel und Klang, dazu eine erzeugte Zweitstimme. Gegenprobe im selben Lauf mit dem Arbeiter aus `web/schnittplatz.html` (I1 bis I18 in [docs/ABNAHME.md](docs/ABNAHME.md); dazu die stufenlose Stärke von 0 bis 100 % und der Ausschnitt, den die Vorschau stimmt).
- **Gesang, echte Stimmen:** `node tools/smoke/gesang-echt.mjs` rechnet mit demselben Arbeiter an echten Aufnahmen: drei Stimmen aus der Sammlung vocadito (`tools/quality/referenz/gesang`, CC BY 4.0, Quelle und Namen in `QUELLEN.md` dort; zu einer gibt es die Noten, wie zwei Musiker sie gehört haben) und echte Sprache (`tools/quality/referenz/sprache-echt`, CC BY 4.0). Echter Gesang muss als Gesang gelten, auch mit Rauschen, Hall, Telefonklang und langsamer abgespielt; Sprache muss Sprache bleiben; das Stimmen darf keinen Tonschritt erfinden, den niemand gesungen hat, und die Töne müssen dort landen, wo die Musiker sie gehört haben. Zwei Gegenproben im selben Lauf (I30 bis I35). Die Aufnahmen stecken nicht in der App.
- **Gesang hören:** `node tools/smoke/gesang-hoeren.mjs` geht mit einem gesungenen Video (dem Messgesang) und einem Sprechvideo den einfachen Weg in Chrome: die Zeile „Gesang gestimmt“ unter dem fertigen Video, der Bildschirm „Gesang stimmen“ mit Vorschau („Original“ und „Bearbeitet“, gleich laut), Regler und Bild der Tonhöhe, „Übernehmen“ und „Zurück“. Der Test holt die Tonstücke der Vorschau und den Ton des fertigen Videos aus der Seite und misst sie gegen die bekannte Wahrheit; das fertige Video muss an der Stelle klingen wie die Vorschau. Die Bildschirme, die nur ein gesungenes Video zeigt, misst er nach denselben Regeln der Bedienung wie `bedienung.mjs`. Dazu zieht er den Regler, ohne loszulassen (der Ton muss folgen), und schickt ein echtes gesungenes Video durch den einfachen Weg (I19 bis I29, I36, I37 in [docs/ABNAHME.md](docs/ABNAHME.md)).
- **Ändern und Rückfragen:** `node tools/smoke/aendern.mjs` geht mit einem Sprechvideo und fester Mitschrift den einfachen Weg: die Rückfragen der Regie (jede mit ihrer Stelle zum Anhören, drin lassen oder rausschneiden, nicht zweimal fragen), der Schnitt als Text (anhören, „Raus“, „Zurück“, die Pause schließt sich), das Bild, das jeder Änderung in höchstens 400 ms folgt (Untertitel, Überschrift, Ausschnitt, Format), Verwerfen mit Rückfrage, und dass alles Gewählte nach neuem Rechnen mit anderem Stil weiter gilt. Dazu Regeln der Gestaltung: Druckzustand, Gummiband, kurze Beschriftungen, Abstände aus einem Raster.
- **Zeichen der App:** `python3 tools/logo.py --pruefen` prüft, dass Symbol, Bilder für Google Play und das Zeichen in den Profi-Werkzeugen aus derselben Quelle stammen; `python3 tools/logo.py` schreibt sie neu.
- **Gemeinsame Maße:** `tools/smoke/gesang-mass.mjs` (Tonhöhe, Vibrato, Klicks gegen die bekannte Wahrheit) und `tools/smoke/bedien-mass.mjs` (Bedienelemente, Fachwörter, Tippflächen) gehören zu den Tests, die sie laden.
- **Ungewöhnliche Videos:** `node tools/smoke/eingaben.mjs` macht mit ffmpeg Videos, wie Handys und Messenger sie liefern (gedreht, quer, 60 Bilder/s, wechselnde Bildrate, Bildschirmaufnahme, 4K, kurz, ohne Ton, abgeschnitten, eine Tondatei, HEVC, Gesang), und geht mit jedem den einfachen Weg in Chrome bis zum fertigen Video (J1 bis J8 in [docs/ABNAHME.md](docs/ABNAHME.md)).

Auf GitHub läuft das alles in Chrome und wird genauso ausgewertet: im öffentlichen Repo bei jedem Push, im privaten auf main, mit `[messen]` im Text des letzten Commits oder von Hand (siehe „Öffentliches oder privates Repo“). Die Messdateien des letzten Laufs liegen im Zweig `messdateien`.

## Selbst bauen

GitHub baut automatisch. Lokal (Python 3, JDK 17, Android SDK):

```
python tools/prepare_assets.py      # Seite + Sprachmodelle (einmal rund 310 MB Download)
cd android
./gradlew bundleRelease             # Windows: gradlew.bat bundleRelease
```

Das Ergebnis ist `android/app/build/outputs/bundle/release/app-release.aab`. Eine installierbare APK daraus macht [bundletool](https://github.com/google/bundletool) (`build-apks --mode=universal`), genau wie im Workflow.

Seite allein im Browser prüfen: `python tools/prepare_assets.py --no-model`, dann `npm ci --prefix tools/smoke && node tools/smoke/smoke.mjs`.

Schlägt ein Bau auf GitHub fehl, liegt das Protokoll zusätzlich im Zweig `ci-logs`.

Das Vosk-Modell kommt von alphacephei.com. Wo diese Seite nicht erreichbar ist, liegt dieselbe Datei (gleiche SHA-256) im Zweig `modell-vosk`: `git show origin/modell-vosk:vosk-model-small-de-0.15.zip > build/model-cache/vosk-model-small-de-0.15.zip`.

### Öffentliches oder privates Repo

Der Workflow merkt selbst, ob das Repo öffentlich oder privat ist (`tools/ci/messplan.sh`):

| | Öffentlich | Privat |
| --- | --- | --- |
| Kosten auf GitHub | keine | Gratis-Tarif: 2.000 Minuten im Monat, danach je Minute |
| Rechner | 4 Kerne | 2 Kerne |
| Bundle und Test-APK | bei jedem Push | bei jedem Push |
| Messsuite | bei jedem Push, 45 bis 80 Minuten (Stand Dezember 2026) | auf main, mit `[messen]` im Text des letzten Commits oder von Hand (Actions → Android-App → Run workflow; ohne Haken bei „Messsuite fahren“ wird nur gebaut). Auf 2 Kernen geschätzt anderthalb- bis zweimal so lang |
| Test-APK eines Zweigs | Ergebnis des Laufs (Actions, 14 Tage) | Vorab-Version „Test-APKs der Zweige“, je Zweig die neueste. Der Actions-Speicher hat im Gratis-Tarif nur 500 MB, eine APK über 300 MB |

In beiden Fällen wird ein Stand, der schon einmal vollständig gemessen wurde, nicht noch einmal gemessen (Zweig `gemessen`, eine Datei je Stand). Wird ein gemessener Zweig ohne weitere Änderung gemergt, baut main deshalb gleich das Release. Ein Release gibt es nur von einem gemessenen Stand.

Vor dem Umstellen auf privat (Settings → General → Danger Zone → Change visibility): die Datenschutzerklärung auf eine öffentliche Seite legen ([docs/PLAY_STORE.md](docs/PLAY_STORE.md), Schritt 3). Ausprobieren, solange das Repo öffentlich ist: `[als-privat]` im Commit-Text spielt ein privates Repo vor.

### Sicherheit

`python3 tools/ci/haertung.py` prüft bei jedem Lauf, was sich leise verschlechtern kann: fremde Schritte im Workflow ohne festen Commit, Downloads ohne Prüfsumme, neue Rechte der App, eine gelockerte Web-Ansicht, Schlüssel im Repo, eine Seite, die etwas aus dem Netz lädt (Kriterien C1 bis C8 in [docs/ABNAHME.md](docs/ABNAHME.md)). Was die App schützt, wie man eine Lücke meldet und was der öffentliche Test-Schlüssel bedeutet, steht in [SECURITY.md](SECURITY.md).

## Google Play

Schritt für Schritt in [docs/PLAY_STORE.md](docs/PLAY_STORE.md) (kostenpflichtig, mit Gewerbe, Steuern und Händlerstatus), Store-Texte in [docs/play/store-eintrag.md](docs/play/store-eintrag.md). Impressum in [IMPRESSUM.md](IMPRESSUM.md), Datenschutzerklärung in [PRIVACY.md](PRIVACY.md); die App zeigt beide unter Zahnrad → Impressum und Datenschutz. `python3 tools/ci/rechtstexte.py` prüft sie.

## Lizenzen

Fremde Bestandteile (Whisper, ONNX Runtime, Vosk, Schriften) stehen in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md); die echten Aufnahmen, an denen der Bau misst (nicht in der App), in `tools/quality/referenz/gesang/QUELLEN.md` und `tools/quality/referenz/sprache-echt/QUELLEN.md`; in der App unter Zahnrad → Lizenzen.
