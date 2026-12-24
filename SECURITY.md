# Sicherheit

## Eine Lücke melden

Bitte schreibe keine Einzelheiten in ein öffentliches Issue. Öffne ein Issue mit dem Titel „Sicherheit“ und ohne Details; du bekommst dann einen Weg, die Einzelheiten vertraulich zu schicken.

## Was die App schützt

- Videos, Ton und Projekte bleiben auf dem Handy. Die Seite der App lädt nichts aus dem Netz und darf nichts dorthin schicken.
- Ins Netz geht nur der freiwillige Weg zu Claude (api.anthropic.com), mit deinem eigenen Schlüssel. Der Schlüssel liegt verschlüsselt im Schlüsselspeicher des Handys und steht nie auf der Seite.
- Die App verlangt keine Kamera, kein Mikrofon, keinen Standort und keinen Zugriff auf deine Dateien. Dateien wählst du über die Auswahl von Android. „Jetzt filmen“ öffnet die Kamera-App des Handys und gibt ihr einen einzigen leeren Eintrag in der Galerie zum Beschreiben; die Seite selbst bekommt weder Kamera noch Mikrofon.

## Was das Repo schützt

`python3 tools/ci/haertung.py` prüft das bei jedem Lauf auf GitHub (Kriterien C1 bis C8 in [docs/ABNAHME.md](docs/ABNAHME.md)):

- Fremde Schritte im Workflow stehen mit festem Commit da, Downloads werden gegen Prüfsummen geprüft.
- Der Workflow startet nur bei Push und von Hand. Schreiben darf nur der Bau selbst.
- Im Repo steht kein Zugangsschlüssel.

## Der Test-Schlüssel ist öffentlich

Die Test-APK am Release ist mit `android/keystore/test.jks` signiert. Datei und Kennwort stehen offen im Repo. Das ist für Tests gedacht: Jede neue Test-APK installiert sich über die alte.

Es heißt aber auch: Jeder kann eine eigene, veränderte APK mit demselben Schlüssel signieren. Android würde sie als Update der installierten App annehmen. Deshalb gilt:

- Installiere die Test-APK nur aus den Releases dieses Repos.
- Für Google Play gilt ein eigener Upload-Schlüssel, der nur als Secret hinterlegt ist ([docs/PLAY_STORE.md](docs/PLAY_STORE.md)). Der Test-Schlüssel kommt dort nie hin.
- Sobald die App an andere Leute geht, gehört auch die APK am Release mit einem privaten Schlüssel signiert.
