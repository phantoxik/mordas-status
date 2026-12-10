// Maintenance Management. Failai: data/maintenance/<id>.json (rašo įgalioti darbuotojai per CORE procesą / peržiūrimą commit).
// { id, title:{en,lt}, description:{en,lt}, services:[id], startsAt, endsAt, status?:"canceled", visibility?:"public" }
import { join } from "node:path";
import { listJson } from "./util.mjs";

export async function loadMaintenance(dataDir) {
  const files = await listJson(join(dataDir, "maintenance"));
  const ok = [];
  for (const f of files) {
    if (!f.value) continue;
    try {
      validateMaintenance(f.value);
      ok.push(f.value);
    } catch (e) {
      console.error(`PERSPĖJIMAS: praleistas netinkamas priežiūros failas ${f.name}: ${e.message}`);
    }
  }
  return ok;
}

export function validateMaintenance(w) {
  const errs = [];
  if (!w.id || !/^[a-z0-9-]+$/.test(w.id)) errs.push("id");
  if (!w.title?.en || !w.title?.lt) errs.push("title.en/lt");
  if (!w.description?.en || !w.description?.lt) errs.push("description.en/lt");
  if (!Array.isArray(w.services) || w.services.length === 0) errs.push("services");
  if (!(Date.parse(w.startsAt) < Date.parse(w.endsAt))) errs.push("startsAt < endsAt");
  if (errs.length) throw new Error(`Netinkamas priežiūros įrašas ${w.id ?? "?"}: ${errs.join(", ")}`);
}

export function maintenanceStatus(w, now) {
  if (w.status === "canceled") return "canceled";
  if (now < Date.parse(w.startsAt)) return "scheduled";
  if (now < Date.parse(w.endsAt)) return "in_progress";
  return "completed";
}
