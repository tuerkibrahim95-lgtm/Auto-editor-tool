#!/usr/bin/env bash
# Privates Repo: Die Test-APK eines Zweigs kommt in die Vorab-Version „Test-APKs der Zweige“ statt als Ergebnis des
# Laufs in den Actions-Speicher. Der hat im Gratis-Tarif 500 MB, eine APK über 300 MB; Dateien einer Version kosten
# nichts. Je Zweig liegt dort genau eine APK, die neueste. Was 14 Tage nicht erneuert wurde, räumt der Schritt weg.
#
# Aufruf: test_apk_privat.sh <apk> <version>. Braucht GH_TOKEN, GITHUB_REPOSITORY, GITHUB_REF_NAME, GITHUB_SHA,
# RUNNER_TEMP und gh.
set -euo pipefail
apk=${1:?Aufruf: test_apk_privat.sh <apk> <version>}
version=${2:?Version fehlt}
tag=test-apks
zweig=${GITHUB_REF_NAME:?}
datei="${RUNNER_TEMP:?}/Schnittplatz-${zweig//[^A-Za-z0-9._-]/-}.apk"
cp "$apk" "$datei"

if ! gh release view "$tag" --repo "$GITHUB_REPOSITORY" > /dev/null 2>&1; then
  gh release create "$tag" --repo "$GITHUB_REPOSITORY" --prerelease --target "${GITHUB_SHA:?}" \
    --title "Test-APKs der Zweige" \
    --notes "Je Zweig die neueste Test-APK, zum Ausprobieren vor dem Merge. Pflegt GitHub Actions (tools/ci/test_apk_privat.sh), nur im privaten Repo. Was 14 Tage nicht erneuert wurde, verschwindet."
fi
gh release upload "$tag" "$datei#Schnittplatz $version ($zweig)" --repo "$GITHUB_REPOSITORY" --clobber
# shellcheck disable=SC1111  # deutsche Anführungszeichen, gewollt
echo "Test-APK liegt in der Vorab-Version „Test-APKs der Zweige“: $(basename "$datei") (Schnittplatz $version)"

aufraeumen() {
  local grenze
  grenze=$(date -u -d '14 days ago' +%Y-%m-%dT%H:%M:%SZ)
  gh api "repos/$GITHUB_REPOSITORY/releases/tags/$tag" --jq ".assets[] | select(.updated_at < \"$grenze\") | .id" |
  while read -r id; do
    gh api -X DELETE "repos/$GITHUB_REPOSITORY/releases/assets/$id" > /dev/null && echo "Alte Test-APK entfernt (Datei $id)"
  done
}
aufraeumen || echo "::warning title=Test-APKs::Alte Test-APKs ließen sich nicht aufräumen, beim nächsten Lauf wieder."
