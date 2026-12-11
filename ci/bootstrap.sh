#!/usr/bin/env bash
# VIENKARTINIS pradinis paruošimas. Vykdomas TIK gavus steigėjo patvirtinimą (viešos saugyklos sukūrimas, įkėlimas, Pages).
# Nekeičia DNS ir neįjungia pasirinktinio domeno – tai atskiras žingsnis (docs-internal / STATUS-DEPLOYMENT-PLAN §3).
#
# Naudojimas:
#   Tikras:       CREATE_REPO=<savininkas>/<pavadinimas> bash ci/bootstrap.sh
#   Repeticija:   REMOTE=<vietinė tuščia bare saugykla> bash ci/bootstrap.sh   (nieko neliečia GitHub)
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$HERE/lib.sh"
PROJECT="$(cd "$HERE/.." && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

cd "$PROJECT"
[ -d .git ] || git init -q -b main

if [ -n "${CREATE_REPO:-}" ]; then
  # vieša saugykla: nemokamas Pages ir neribotos Actions minutės. Joje nėra paslapčių ir prenumeratorių.
  gh repo create "$CREATE_REPO" --public --description "MORDAS Status – public service status (static site + monitoring engine)" >/dev/null
  REMOTE="https://github.com/$CREATE_REPO.git"
fi
: "${REMOTE:?Nurodykite CREATE_REPO arba REMOTE}"

# 1) main: kodas
git add -A
if ! git diff --cached --quiet; then git_id commit -q -m "MORDAS Status: pirma versija"; fi
git remote get-url origin >/dev/null 2>&1 || git remote add origin "$REMOTE"
git push -q -u origin main

# 2) data: tuščia šaka matavimams, incidentams, auditui (be paslapčių)
D="$TMP/data"
git init -q -b data "$D"
git -C "$D" config core.autocrlf false
printf 'state/token-secret.json\nsubscribers/\noutbox/\n' > "$D/.gitignore"
mkdir -p "$D/incidents" "$D/maintenance"
touch "$D/incidents/.gitkeep" "$D/maintenance/.gitkeep"
( cd "$D"; git add -A; git_id commit -q -m "data: pradinė šaka"; git remote add origin "$REMOTE"; git push -q origin data )

# 3) gh-pages: pirminė svetainė (pagal dar tuščius duomenis: viskas Unknown, o ne žalia)
( cd "$PROJECT"; [ -d node_modules ] || npm ci --no-audit --no-fund; STATUS_DATA_DIR="$D" npm run build )
S="$TMP/site"
git init -q -b gh-pages "$S"
git -C "$S" config core.autocrlf false
cp -a "$PROJECT/out/." "$S/"
touch "$S/.nojekyll"
( cd "$S"; git add -A; git_id commit -q -m "site: pirmas kompiliavimas"; git remote add origin "$REMOTE"; git push -q origin gh-pages )

if [ -n "${CREATE_REPO:-}" ]; then
  gh api -X POST "repos/$CREATE_REPO/pages" -f "source[branch]=gh-pages" -f "source[path]=/" >/dev/null
  echo "Pages įjungtas. Adresas: $(gh api "repos/$CREATE_REPO/pages" --jq .html_url)"
  echo "Pirmas patikros ciklas: gh workflow run probe.yml --repo $CREATE_REPO"
fi
echo "Paruošta: main, data, gh-pages."
