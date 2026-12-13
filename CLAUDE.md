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
