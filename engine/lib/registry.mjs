// Service Registry: stebimų paslaugų sąrašas ir patikrų taisyklės. Failas: registry/services.json.
// Čia gali būti ir vidinių adresų – jie NIEKADA nepublikuojami (žr. publish.mjs: leidžiami tik baltojo sąrašo laukai).
import { readJson } from "./util.mjs";

const CHECK_TYPES = new Set(["http", "tls"]);
const IMPACTS = new Set(["major", "partial", "advisory"]);

export async function loadRegistry(file) {
  const reg = await readJson(file);
  if (!reg) throw new Error(`Registras nerastas: ${file}`);
  validateRegistry(reg);
  return reg;
}

export function validateRegistry(reg) {
  const errors = [];
  const groupIds = new Set((reg.groups ?? []).map((g) => g.id));
  const seen = new Set();
  for (const g of reg.groups ?? []) {
    if (!g.name?.en || !g.name?.lt) errors.push(`grupė ${g.id}: reikia name.en ir name.lt`);
  }
  for (const s of reg.services ?? []) {
    const where = `paslauga ${s.id ?? "?"}`;
    if (!s.id || !/^[a-z0-9-]+$/.test(s.id)) errors.push(`${where}: netinkamas id`);
    if (seen.has(s.id)) errors.push(`${where}: pasikartojantis id`);
    seen.add(s.id);
    if (!groupIds.has(s.group)) errors.push(`${where}: nežinoma grupė ${s.group}`);
    if (!s.name?.en || !s.name?.lt) errors.push(`${where}: reikia name.en ir name.lt`);
    if (!s.description?.en || !s.description?.lt) errors.push(`${where}: reikia description.en ir description.lt`);
    if (s.publicUrl && !/^https:\/\//.test(s.publicUrl)) errors.push(`${where}: publicUrl turi būti https`);
    if (s.monitored) {
      const p = s.probe;
      if (!p || !Array.isArray(p.checks) || p.checks.length === 0) errors.push(`${where}: stebima paslauga be patikrų`);
      else {
        if (!(p.interval >= 60)) errors.push(`${where}: interval turi būti ≥ 60 s`);
        const ids = new Set();
        for (const c of p.checks) {
          if (!c.id || ids.has(c.id)) errors.push(`${where}: patikros id trūksta arba kartojasi`);
          ids.add(c.id);
          if (!CHECK_TYPES.has(c.type)) errors.push(`${where}/${c.id}: nežinomas tipas ${c.type}`);
          if (c.impact && !IMPACTS.has(c.impact)) errors.push(`${where}/${c.id}: nežinomas impact ${c.impact}`);
          if (c.type === "http" && !/^https?:\/\//.test(c.url ?? "")) errors.push(`${where}/${c.id}: reikia url`);
          if (c.type === "tls" && !c.host) errors.push(`${where}/${c.id}: reikia host`);
        }
        if (!p.checks.some((c) => (c.impact ?? "major") !== "advisory")) errors.push(`${where}: bent viena patikra turi daryti įtaką būsenai`);
      }
    } else if (s.probe) {
      errors.push(`${where}: nestebima paslauga negali turėti probe (būtų klaidinga rodyti Not Monitored)`);
    }
  }
  if (errors.length) throw new Error(`Registras netinkamas:\n - ${errors.join("\n - ")}`);
}
