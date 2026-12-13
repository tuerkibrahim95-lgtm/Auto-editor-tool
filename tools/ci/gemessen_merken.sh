#!/usr/bin/env bash
# Merkt sich einen vollständig gemessenen Stand im Zweig „gemessen“: eine Datei je Stand, Name = Schlüssel aus
# tools/ci/messplan.sh, Inhalt = welcher Lauf ihn gemessen hat. Läuft nur nach einer erfolgreichen Messsuite.
# Klappt das Merken nicht, ist das kein Fehler: Der nächste Lauf mit demselben Stand misst dann eben noch einmal.
#
# Eingaben (Umgebung): SP_SCHLUESSEL, GH_TOKEN, dazu GITHUB_REPOSITORY, GITHUB_RUN_NUMBER, GITHUB_SHA, GITHUB_REF_NAME.
# SP_GEMESSEN_URL ersetzt die Adresse des Repos (nur zum Ausprobieren).
set -uo pipefail
schluessel=${SP_SCHLUESSEL:?SP_SCHLUESSEL fehlt}
url=${SP_GEMESSEN_URL:-"https://x-access-token:${GH_TOKEN:?GH_TOKEN fehlt}@github.com/${GITHUB_REPOSITORY:?}.git"}
sha=${GITHUB_SHA:-unbekannt}
zeile="Lauf ${GITHUB_RUN_NUMBER:-?}, Commit ${sha:0:7}, Zweig ${GITHUB_REF_NAME:-?}, $(date -u +%Y-%m-%d)"
arbeit=$(mktemp -d)

for versuch in 1 2 3; do
  if ! { rm -rf "$arbeit" && mkdir -p "$arbeit" && cd "$arbeit"; }; then break; fi
  git clone -q --depth=1 --branch gemessen "$url" . 2> /dev/null || git init -q -b gemessen .
  git config user.name "github-actions[bot]"
  git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
  echo "$zeile" > "$schluessel"
  git add -- "$schluessel"
  if git diff --cached --quiet; then echo "Dieser Stand war schon gemerkt."; exit 0; fi
  git commit -q -m "Gemessen: Lauf ${GITHUB_RUN_NUMBER:-?} (${GITHUB_REF_NAME:-?})"
  if git push -q "$url" HEAD:refs/heads/gemessen; then
    echo "Gemessener Stand gemerkt: $schluessel ($zeile)"
    exit 0
  fi
  echo "Versuch $versuch: Der Zweig gemessen hat sich gerade geändert, noch einmal."
  sleep $((versuch * 3))
done
echo "::warning title=Messung nicht gemerkt::Der nächste Lauf mit demselben Stand misst noch einmal."
exit 0
