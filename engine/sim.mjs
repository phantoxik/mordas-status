#!/usr/bin/env node
// SIMULIACIJA – tik vizualiam patikrinimui ir testams. Niekada nenaudoti produkcijoje.
// Sukuria 90 dienų SINTETINIŲ matavimų, kelis praeities incidentus, planuotą priežiūrą ir einamąjį sutrikimą.
// Rezultatas žymimas status.json: simulated=true (svetainė rodo raudoną „SIMULATED DATA“ juostą), o `npm run build` tokio failo nepriims.
//   node engine/sim.mjs --data <aplankas> --out <aplankas>
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { rm } from "node:fs/promises";
import { loadRegistry } from "./lib/registry.mjs";
import { appendResults } from "./lib/store.mjs";
import { processState, publishAll } from "./lib/cycle.mjs";
import { DAY, MIN, writeJson } from "./lib/util.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const arg = (n) => process.argv[process.argv.indexOf(`--${n}`) + 1];
const dataDir = resolve(arg("data") ?? "");
const outDir = resolve(arg("out") ?? "");
if (!arg("data") || !arg("out")) throw new Error("Nurodykite --data ir --out (laikinus aplankus)");
if (resolve(dataDir) === resolve(root, "data")) throw new Error("Simuliacija negali rašyti į tikrą data/ aplanką");

const registry = await loadRegistry(join(root, "registry", "services.json"));
const STEP = 5 * MIN;
const now = Math.floor(Date.now() / STEP) * STEP;
const monitored = registry.services.filter((s) => s.monitored);

let seed = 20261211;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const ago = (days, hours = 0, mins = 0) => now - days * DAY - hours * 3600000 - mins * MIN;

// Scenarijus: [paslaugos, nuo, iki, režimas]
const events = [
  { ids: ["actnorth-platform"], from: ago(10, 4), to: ago(10, 4) + 38 * MIN, mode: "fail" },
  { ids: ["mordas-website", "actnorth-website", "actnorth-platform", "mordas-lab"], from: ago(47, 6), to: ago(47, 6) + 2 * 3600000, mode: "fail" },
  { ids: ["actnorth-platform"], from: ago(25, 9), to: ago(25, 9) + 3 * 3600000, mode: "slow" },
  { ids: ["mordas-lab"], from: ago(3, 2), to: ago(3, 2) + 25 * MIN, mode: "fail" },
  { ids: ["mordas-lab"], from: ago(60), to: ago(58), mode: "gap" }, // tikrintuvas nedirbo – duomenų nėra
];
const startedMeasuring = { savivaldapro: ago(12) }; // šios paslaugos matuojamos tik 12 dienų

const rows = [];
for (let t = now - 90 * DAY + STEP; t <= now - 12 * STEP; t += STEP) {
  for (const s of monitored) {
    if (startedMeasuring[s.id] && t < startedMeasuring[s.id]) continue;
    const ev = events.find((e) => e.ids.includes(s.id) && t >= e.from && t < e.to);
    if (ev?.mode === "gap") continue;
    const bad = ev?.mode === "fail";
    const slow = ev?.mode === "slow";
    for (const c of s.probe.checks) {
      const tls = c.type === "tls";
      rows.push({ t, s: s.id, c: c.id, v: "sim", ok: tls ? true : !bad, ms: bad ? 10000 : slow ? 2600 + Math.round(rnd() * 600) : 110 + Math.round(rnd() * 190), att: bad ? 3 : 1 });
    }
  }
}
await rm(dataDir, { recursive: true, force: true });
for (let i = 0; i < rows.length; i += 20000) await appendResults(dataDir, rows.slice(i, i + 20000));

// Praeities incidentai (tokios pat struktūros kaip variklio įrašai)
const inc = (id, svcs, from, to, impact, extra = {}) => ({
  id,
  source: "auto",
  auto: {
    startedAt: from,
    resolvedAt: to,
    status: "resolved",
    impact,
    services: svcs.map((s) => ({ id: s, impact, since: from, recoveredAt: to })),
    updates: [
      { at: from + 10 * MIN, status: "investigating", key: "detected", params: { impact } },
      ...svcs.slice(1).map((s) => ({ at: from + 11 * MIN, status: "investigating", key: "service_added", params: { service: s, impact } })),
      ...svcs.map((s) => ({ at: to - 5 * MIN, status: "resolved", key: "service_recovered", params: { service: s } })),
      { at: to, status: "resolved", key: "resolved", params: {} },
    ],
  },
  manual: extra,
});
const past = [
  inc("2026-12-01-001", ["actnorth-platform"], ago(10, 4), ago(10, 4) + 38 * MIN, "major_outage", {
    cause: { en: "A failed application update on the server.", lt: "Nepavykęs programos atnaujinimas serveryje." },
    resolution: { en: "The update was rolled back.", lt: "Atnaujinimas buvo atšauktas." },
    updates: [{ at: new Date(ago(10, 4) + 20 * MIN).toISOString(), status: "identified", body: { en: "We found the cause and are rolling back the update.", lt: "Radome priežastį ir atšaukiame atnaujinimą." } }],
  }),
  inc("2026-10-25-001", ["mordas-website", "actnorth-website", "actnorth-platform", "mordas-lab"], ago(47, 6), ago(47, 6) + 2 * 3600000, "major_outage", {
    cause: { en: "Network issue at the hosting provider.", lt: "Talpinimo tiekėjo tinklo sutrikimas." },
    resolution: { en: "The provider restored connectivity.", lt: "Tiekėjas atkūrė ryšį." },
  }),
  inc("2026-11-16-001", ["actnorth-platform"], ago(25, 9), ago(25, 9) + 3 * 3600000, "degraded"),
  inc("2026-12-08-001", ["mordas-lab"], ago(3, 2), ago(3, 2) + 25 * MIN, "partial_outage"),
];
for (const p of past) await writeJson(join(dataDir, "incidents", `${p.id}.json`), p);

// Planuota priežiūra
await writeJson(join(dataDir, "maintenance", "savivaldapro-upgrade.json"), {
  id: "savivaldapro-upgrade",
  title: { en: "SavivaldaPro platform upgrade", lt: "SavivaldaPro platformos atnaujinimas" },
  description: { en: "Short interruptions are possible during the upgrade.", lt: "Atnaujinimo metu galimi trumpi nutrūkimai." },
  services: ["savivaldapro"],
  startsAt: new Date(now + 26 * 3600000).toISOString(),
  endsAt: new Date(now + 28 * 3600000).toISOString(),
});

// Paskutiniai ciklai per tikrą variklį: actnorth-platform nepavyksta (aktyvus incidentas), likę sveiki
await writeJson(join(dataDir, "state", "heartbeat-sim.json"), { vantage: "sim", lastRunAt: now });
for (let k = 11; k >= 0; k--) {
  const t = now - k * STEP;
  const failing = k <= 3;
  const cyc = [];
  for (const s of monitored) {
    for (const c of s.probe.checks) {
      const bad = failing && s.id === "actnorth-platform" && c.type !== "tls";
      cyc.push({ t, s: s.id, c: c.id, v: "sim", ok: !bad, ms: bad ? 10000 : 120 + Math.round(rnd() * 150), att: bad ? 3 : 1 });
    }
  }
  await appendResults(dataDir, cyc);
  await writeJson(join(dataDir, "state", "heartbeat-sim.json"), { vantage: "sim", lastRunAt: t });
  await processState({ dataDir, registry, now: t });
}
const pub = await publishAll({ dataDir, outDir, registry, baseUrl: process.env.STATUS_BASE_URL ?? "http://localhost:3100", now, simulated: true });
console.log(`SIMULIACIJA sugeneruota: ${outDir}\\api\\v1  (overall: ${pub.status.overall}, incidentų: ${pub.incidents.incidents.length}, aktyvūs: ${pub.status.activeIncidents.join(",") || "–"})`);
