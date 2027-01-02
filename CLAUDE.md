# Schnittplatz – Hinweise für Claude

- Arbeite auf einem eigenen Zweig und öffne einen Pull Request. Gemergt wird nur mit Ibos OK.
- GitHub baut bei jedem Push Bundle und Test-APK. Die Messsuite in Chrome (docs/ABNAHME.md) dauert 45 bis 80
  Minuten (im privaten Repo länger) und läuft nach `tools/ci/messplan.sh`: im öffentlichen Repo bei jedem Push, im
  privaten nur auf main, mit `[messen]` im Text des letzten Commits eines Pushes oder von Hand.
- Im privaten Repo: Zwischenstände ohne `[messen]` pushen. Bevor du Ibo um den Merge bittest, einmal mit `[messen]`
  pushen und das Ergebnis berichten.
- Ein Stand, der schon vollständig gemessen wurde, wird nicht noch einmal gemessen (Zweig `gemessen`). Ein Release
  auf main gibt es nur von einem gemessenen Stand. Reine Doku (`*.md`, `docs/`) zählt nicht zum Stand und löst
  keinen Lauf aus.
- Nachsehen: Protokoll eines Fehlers im Zweig `ci-logs`, Messdateien des letzten Laufs im Zweig `messdateien`,
  Läufe mit `gh api "repos/tuerkibrahim95-lgtm/auto-editor-tool/actions/runs?branch=<zweig>"`.
- Härtung: `python3 tools/ci/haertung.py` muss bestehen (Kriterien C1 bis C8 in docs/ABNAHME.md). Neue Schritte im
  Workflow mit festem Commit eintragen (`uses: name@<40 Zeichen> # vX.Y.Z`), Downloads mit Prüfsumme, Werte aus dem
  Ereignis nur über `env:`. Ein neues Recht der App oder eine Lockerung der Web-Ansicht ist eine Entscheidung von Ibo.
- Regie per Ansage: Ausgebaut wird nur der Kern (Schneiden; Videos und Bilder einblenden; `KARTE` mit `kern: true` in
  `web/app/regie.js`). Die übrigen Ansagen bleiben, wie sie sind (Entscheidung vom 13. Dezember 2026, docs/ABNAHME.md).
- Im einfachen Weg ist die Regie per Ansage an (Ibos Entscheidung vom 15. Dezember 2026) und lässt sich auf der Regie-Karte
  ausschalten (M2 in docs/ABNAHME.md). Mehrere Videos ordnet und entfernt man in Schritt 2 (M1, M4).
- In Schritt 2 haben Musik und Bilder je einen eigenen Knopf (M5). Nie zwei Sorten von Dateien in einer Auswahl verlangen:
  Android öffnet dann die allgemeine Dateiliste, und dort geht in einem Griff nur eine Sorte.
- Zu jedem Bild gehören Stichwort und Quelle (`P.assets[id].keys` und `.quelle`, M10 bis M13, Ibos Wunsch vom 1. Januar 2027).
  Wer Bilder kopiert, neu lädt oder zeichnet, nimmt beides mit.
- Seit 3.0 fragt die Regie nach, wenn sie etwas nicht sicher verstanden hat (`R.fragen` in `web/app/regie.js`, RF1 bis RF7 in
  docs/ABNAHME.md). Mehr verstehen soll sie deshalb nicht: Der Kern bleibt der Kern.
- Das Zeichen der App kommt aus einer Quelle: `python3 tools/logo.py` schreibt Symbol, Bilder für Google Play und das Zeichen
  in den Profi-Werkzeugen. Nicht von Hand ändern; `--pruefen` läuft im Bau (GS18).
- Kein Force-Push, kein Löschen von Zweigen oder Releases ohne Ibos OK.
