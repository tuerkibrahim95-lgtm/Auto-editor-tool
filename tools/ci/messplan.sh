#!/usr/bin/env bash
# Messplan für .github/workflows/android.yml: Fährt dieser Lauf die Messsuite (docs/ABNAHME.md) oder baut er nur?
#
# Öffentliches Repo: GitHub rechnet nichts ab, gemessen wird bei jedem Push (wie bisher).
# Privates Repo: Im Gratis-Tarif gibt es 2.000 Minuten im Monat, auf Rechnern mit 2 statt 4 Kernen. Eine Messung
# dauert dort geschätzt anderthalb bis zwei Stunden. Gemessen wird dann nur
#   - auf main (vor dem Release),
#   - wenn der letzte Commit eines Pushes [messen] im Text trägt,
#   - wenn der Lauf von Hand gestartet wird (Actions → Android-App → Run workflow).
# In jedem Fall gilt: Ein Stand, der schon einmal vollständig gemessen wurde, wird nicht noch einmal gemessen.
# Gemerkt wird das im Zweig „gemessen“, eine Datei je Stand (tools/ci/gemessen_merken.sh).
#
# Zum Ausprobieren, solange das Repo öffentlich ist: [als-privat] im Commit-Text spielt ein privates Repo vor.
#
# Ein Release auf main gibt es nur von einem gemessenen Stand (freigabe): Entweder misst dieser Lauf, oder genau dieser
# Stand wurde schon gemessen. Wer main von Hand „nur bauen“ lässt, bekommt die APK ohne Release.
#
# Eingaben (Umgebung): SP_PRIVAT (true/false), SP_COMMIT_TEXT, SP_HAND_MESSEN (nur beim Start von Hand), GH_TOKEN,
# dazu GITHUB_EVENT_NAME und GITHUB_REF. Ausgaben nach $GITHUB_OUTPUT: privat, messen, freigabe, schluessel, grund.
set -euo pipefail

SCHEMA=1   # hochzählen, wenn alle bisher gemerkten Messungen nicht mehr gelten sollen

ausgabe() { echo "$1=$2" >> "${GITHUB_OUTPUT:-/dev/stdout}"; }

# Der Stand: jede Datei außer reiner Doku (*.md, docs/), dieselbe Grenze wie beim Auslöser des Workflows.
# THIRD_PARTY_NOTICES.md steckt in der App (Zahnrad → Lizenzen) und zählt mit. Der Workflow selbst zählt auch mit:
# Ändert sich, wie gemessen wird, wird neu gemessen.
schluessel=$( { git ls-files -s -- . ':(exclude)docs' ':(exclude,glob)**/*.md'
                git ls-files -s -- THIRD_PARTY_NOTICES.md
                echo "schema=$SCHEMA"; } | sha256sum | cut -c1-40 )

privat=false
if [ "${SP_PRIVAT:-false}" = "true" ]; then privat=true; fi
case "${SP_COMMIT_TEXT:-}" in *"[als-privat]"*) privat=true ;; esac

# Der ausgecheckte Ordner trägt keinen Zugang mehr (persist-credentials: false). Im öffentlichen Repo liest git den Zweig
# ohne; im privaten braucht es den Zugang des Laufs. SP_GEMESSEN_URL ersetzt die Adresse (nur zum Ausprobieren).
quelle=origin
if [ -n "${SP_GEMESSEN_URL:-}" ]; then quelle=$SP_GEMESSEN_URL
elif [ -n "${GH_TOKEN:-}" ] && [ -n "${GITHUB_REPOSITORY:-}" ]; then quelle="https://x-access-token:${GH_TOKEN}@github.com/${GITHUB_REPOSITORY}.git"; fi
schon=""
if git fetch -q --depth=1 "$quelle" gemessen 2> /dev/null && git cat-file -e "FETCH_HEAD:$schluessel" 2> /dev/null; then
  schon=$(git show "FETCH_HEAD:$schluessel" | head -n 1)
fi

messen=false
if [ "${GITHUB_EVENT_NAME:-}" = "workflow_dispatch" ]; then
  if [ "${SP_HAND_MESSEN:-true}" = "false" ]; then
    grund="von Hand gestartet, nur bauen"
  else
    messen=true; grund="von Hand gestartet"
  fi
elif [ -n "$schon" ]; then
  grund="genau dieser Stand ist schon gemessen ($schon)"
elif [ "$privat" = "false" ]; then
  messen=true; grund="öffentliches Repo, Messen kostet nichts"
elif [ "${GITHUB_REF:-}" = "refs/heads/main" ]; then
  messen=true; grund="main, Messung vor dem Release"
else
  case "${SP_COMMIT_TEXT:-}" in
    *"[messen]"*) messen=true; grund="[messen] im Commit-Text" ;;
    *)            grund="privates Repo, gemessen wird auf main, mit [messen] im Commit-Text oder von Hand" ;;
  esac
fi

freigabe=false
if [ "$messen" = "true" ] || [ -n "$schon" ]; then freigabe=true; fi
if [ "${GITHUB_REF:-}" = "refs/heads/main" ] && [ "$freigabe" = "false" ]; then
  grund="$grund, kein Release (Stand nicht gemessen)"
fi

ausgabe privat "$privat"
ausgabe messen "$messen"
ausgabe freigabe "$freigabe"
ausgabe schluessel "$schluessel"
ausgabe grund "$grund"
if [ "$messen" = "true" ]; then wort="Messen"; else wort="Nur bauen"; fi
echo "::notice title=Messplan::$wort: $grund (Repo $( [ "$privat" = "true" ] && echo privat || echo öffentlich ), Stand ${schluessel:0:12})"
