#!/usr/bin/env bash
# Bendros CI funkcijos (naudoja probe.sh, site.sh, compact.sh, bootstrap.sh).

git_id() { git -c user.name="mordas-status-bot" -c user.email="status-bot@users.noreply.github.com" "$@"; }

# commit_push <aplankas> <šaka> <žinutė>
# Be pakeitimų nieko nedaro. Jei įkėlimas atmestas (kitas darbas įkėlė pirmas) – perkelia ir kartoja.
commit_push() {
  local dir="$1" branch="$2" msg="$3"
  (
    cd "$dir"
    git add -A
    if git diff --cached --quiet; then echo "pakeitimų nėra: $branch"; exit 0; fi
    git_id commit -q -m "$msg"
    for i in 1 2 3 4 5; do
      if git push -q origin "HEAD:$branch"; then echo "įkelta: $branch"; exit 0; fi
      git fetch -q origin "$branch"
      git_id rebase -q "origin/$branch" || { git rebase --abort || true; echo "perkėlimas nepavyko: $branch"; exit 1; }
    done
    echo "nepavyko įkelti: $branch"
    exit 1
  )
}

# Kableliais atskirtas incidentų id sąrašas iš incidents.json (tuščias, jei failo nėra).
incident_ids() {
  node -e 'try{const d=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));console.log(d.incidents.map(i=>i.id).sort().join(","))}catch{console.log("")}' "$1"
}
