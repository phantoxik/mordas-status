#!/usr/bin/env bash
# Kartą per savaitę suspaudžia gh-pages istoriją į vieną įrašą (kad saugykla neaugtų nuo 5 min. atnaujinimų).
# Tikroji istorija (matavimai, incidentai, auditas) išlieka šakoje data.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$HERE/lib.sh"
ROOT="${ROOT:?ROOT nenurodytas}"
cd "$ROOT/site"
git checkout -q --orphan compact
git add -A
git_id commit -q -m "compact $(date -u +%Y-%m-%d)"
git push -q -f origin compact:gh-pages
echo "gh-pages suspausta"
