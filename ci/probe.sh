#!/usr/bin/env bash
# Vienas stebėsenos ciklas CI aplinkoje (kas 5 min). Aplankai: $ROOT/code (main), $ROOT/data (šaka data), $ROOT/site (šaka gh-pages).
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$HERE/lib.sh"
ROOT="${ROOT:?ROOT nenurodytas}"

export STATUS_DATA_DIR="$ROOT/data" STATUS_OUT_DIR="$ROOT/publish"
export STATUS_BASE_URL="${STATUS_BASE_URL:-https://status.mordas.lt}"
rm -rf "$ROOT/publish"

before="$(incident_ids "$ROOT/site/api/v1/incidents.json")"

# 1) patikros, būsenos, incidentai, viešas API (laiškai neperduodami: kol nėra prenumeratorių ir tiekėjo)
node "$ROOT/code/engine/cli.mjs" run --vantage "${VANTAGE:-github-actions}" --no-deliver

after="$(incident_ids "$ROOT/publish/api/v1/incidents.json")"

# 2) duomenys – tiesos šaltinis, įkeliami pirmi
commit_push "$ROOT/data" data "probe $(date -u +%Y-%m-%dT%H:%MZ)"

# 3) viešas API ir RSS į gh-pages (statinė svetainė lieka nepaliesta)
mkdir -p "$ROOT/site/api/v1" "$ROOT/site/lt"
cp "$ROOT"/publish/api/v1/*.json "$ROOT/site/api/v1/"
cp "$ROOT/publish/feed.xml" "$ROOT/site/feed.xml"
cp "$ROOT/publish/lt/feed.xml" "$ROOT/site/lt/feed.xml"
cp "$ROOT/publish/status.txt" "$ROOT/site/status.txt"
cp "$ROOT/publish/lt/status.txt" "$ROOT/site/lt/status.txt"
commit_push "$ROOT/site" gh-pages "status $(date -u +%Y-%m-%dT%H:%MZ)"

# 4) atsirado naujas incidentas -> perkompiliuojame svetainę, kad egzistuotų jo puslapis
if [ "$before" != "$after" ] && [ "${CI_DISPATCH:-1}" = "1" ]; then
  echo "incidentų sąrašas pasikeitė -> paleidžiamas site.yml"
  gh workflow run site.yml
fi
