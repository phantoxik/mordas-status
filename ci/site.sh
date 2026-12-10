#!/usr/bin/env bash
# Svetainės kompiliavimas ir įkėlimas į gh-pages (kai pasikeičia kodas arba incidentų sąrašas).
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$HERE/lib.sh"
ROOT="${ROOT:?ROOT nenurodytas}"

cd "$ROOT/code"
npm ci --no-audit --no-fund
STATUS_DATA_DIR="$ROOT/data" STATUS_BASE_URL="${STATUS_BASE_URL:-https://status.mordas.lt}" \
  NEXT_PUBLIC_SUBSCRIBE_API="${NEXT_PUBLIC_SUBSCRIBE_API:-}" npm run build

for attempt in 1 2 3 4; do
  if (
    cd "$ROOT/site"
    git fetch -q origin gh-pages
    git reset -q --hard origin/gh-pages
    find "$ROOT/site" -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
    cp -a "$ROOT/code/out/." "$ROOT/site/"
    touch .nojekyll
    if [ -n "${CUSTOM_DOMAIN:-}" ]; then echo "$CUSTOM_DOMAIN" > CNAME; fi
    git add -A
    if git diff --cached --quiet; then echo "pakeitimų nėra: gh-pages"; exit 0; fi
    git_id commit -q -m "site $(date -u +%Y-%m-%dT%H:%MZ)"
    git push -q origin HEAD:gh-pages
  ); then
    exit 0
  fi
  echo "įkėlimas nepavyko (bandymas $attempt), kartojama"
  sleep 5
done
echo "svetainės įkelti nepavyko"
exit 1
