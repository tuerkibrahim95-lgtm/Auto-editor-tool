# Schnittplatz

Kleines Instagram-Studio fürs Handy: Rohvideo rein, fertiges Hochkant-Video raus. Schnitt, Untertitel Wort für Wort, Bilder an der richtigen Stelle, Farbe, Studio-Ton, Export als MP4. Die Spracherkennung (Whisper) läuft direkt auf dem Gerät, ohne Internet. Auf Wunsch führt Claude Regie: Titel, stärkster Einstieg, Kürzungen, Betonungen.

## Am Handy installieren

1. Unter [Releases](../../releases/latest) die neueste `Schnittplatz-1.0.….apk` am Handy herunterladen (rund 250 MB, am besten im WLAN).
2. Öffnen und installieren. Android fragt beim ersten Mal, ob der Browser oder die Dateien-App Apps installieren darf: erlauben.
3. Neue Fassungen installieren sich über die alte. Projekte bleiben erhalten, weil jede Test-APK mit demselben Test-Schlüssel signiert ist.

Voraussetzung: Android 10 oder neuer, aktuelle „Android System WebView“ (kommt über den Play Store).

### Claude (freiwillig)

Zahnrad oben rechts → API-Schlüssel von [console.anthropic.com](https://console.anthropic.com/settings/keys) eintragen, Modell wählen. Der Schlüssel liegt verschlüsselt im Android-Keystore. An Claude gehen nur der Text des Transkripts und ausgewählte Bilder, nie Video oder Ton. Ohne Schlüssel läuft alles andere genauso.

## Wie die App aufgebaut ist

```
web/schnittplatz.html      Der Schnittplatz selbst (eine Datei, genau wie das Artifact in Claude)
web/app/bridge.js          Brücke zur App: Sichern in Filme/Bilder/Downloads, Claude über eigenen Schlüssel,
                           Bildschirm an beim Export, Zurück-Taste, Zahnrad
web/fonts/                 Schriften lokal (statt Google Fonts), erzeugt mit tools/make_fonts.py
web/asr/                   Beschreibung des Sprachmodells (Whisper small, int8, ONNX)
tools/prepare_assets.py    Baut die Inhalte der App: passt die Seite für die App an, lädt das Modell (geprüft per SHA-256)
tools/smoke/smoke.mjs      Prüft die Seite in Chrome: Selbsttest, Sichern, Claude-Weg, Export, echtes Mitschreiben
android/                   Android-Projekt: eine Activity mit WebView, Inhalte aus der App selbst (kein Server, kein Netz)
android/model/             Asset Pack für Google Play: das Sprachmodell (Play erlaubt im Basis-Modul nur 200 MB)
.github/workflows/         GitHub baut bei jedem Push: prüft, baut Bundle (AAB) und Test-APK, auf main ein Release
```

Die Seite bleibt die eine Quelle. Was die App anders braucht, steht als Liste in `tools/prepare_assets.py` (`PATCHES`) und wird bei jedem Bau neu angewendet. Ändert sich die Seite so, dass eine Stelle nicht mehr passt, bricht der Bau mit einer klaren Meldung ab.

## Selbst bauen

GitHub baut automatisch. Lokal (Python 3, JDK 17, Android SDK):

```
python tools/prepare_assets.py      # Seite + Sprachmodell (einmal rund 260 MB Download)
cd android
./gradlew bundleRelease             # Windows: gradlew.bat bundleRelease
```

Das Ergebnis ist `android/app/build/outputs/bundle/release/app-release.aab`. Eine installierbare APK daraus macht [bundletool](https://github.com/google/bundletool) (`build-apks --mode=universal`), genau wie im Workflow.

Seite allein im Browser prüfen: `python tools/prepare_assets.py --no-model`, dann `npm ci --prefix tools/smoke && node tools/smoke/smoke.mjs`.

Schlägt ein Bau auf GitHub fehl, liegt das Protokoll zusätzlich im Zweig `ci-logs`.

## Google Play

Schritt für Schritt in [docs/PLAY_STORE.md](docs/PLAY_STORE.md), Datenschutzerklärung in [PRIVACY.md](PRIVACY.md).

## Lizenzen

Fremde Bestandteile (Whisper, ONNX Runtime, Schriften) stehen in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md); in der App unter Zahnrad → Lizenzen.
