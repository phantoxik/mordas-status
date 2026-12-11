#!/usr/bin/env bash
# Laikinas Hostinger paketas (kol DNS neperkeltas į GitHub Pages): out/ be gyvų duomenų failų + .htaccess -> ZIP.
# Naudojimas: NEXT_PUBLIC_STATUS_API_BASE=https://<paskyra>.github.io/<repo> npm run build && bash ci/hostinger-package.sh <zip>
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT="$(cd "$HERE/.." && pwd)"
ZIP="${1:?nurodykite ZIP kelią}"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
cp -a "$PROJECT/out/." "$TMP/"
rm -rf "$TMP/api" "$TMP/feed.xml" "$TMP/lt/feed.xml" "$TMP/status.txt" "$TMP/lt/status.txt" "$TMP/.nojekyll"
cp "$HERE/hostinger.htaccess" "$TMP/.htaccess"
grep -rq "github.io/mordas-status" "$TMP/_next" || { echo "KLAIDA: build neturi NEXT_PUBLIC_STATUS_API_BASE"; exit 1; }
rm -f "$ZIP"
python - "$TMP" "$ZIP" <<'PY'
import os, sys, zipfile
src, dst = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(dst, "w", zipfile.ZIP_DEFLATED) as z:
    for root, dirs, files in os.walk(src):
        for f in sorted(files):
            full = os.path.join(root, f)
            z.write(full, os.path.relpath(full, src).replace(os.sep, "/"))
names = zipfile.ZipFile(dst).namelist()
bad = [n for n in names if n.startswith("./") or n.startswith("/") or "\\" in n]
assert not bad, bad[:3]
print("ZIP:", len(names), "files,", os.path.getsize(dst), "B; .htaccess:", ".htaccess" in names, "; llms.txt:", "llms.txt" in names)
PY
