#!/usr/bin/env node
// MORDAS STATUS variklio komandos.
//   node engine/cli.mjs run [--vantage local] [--no-deliver]   vienas ciklas: patikros -> būsenos -> incidentai -> viešas API
//   node engine/cli.mjs publish                                  viešas API iš išsaugotų duomenų (be tinklo)
//   node engine/cli.mjs drill                                    visos grandinės bandymas (tikras tinklas, laikinas aplankas)
//   node engine/cli.mjs guard [out]                             nepraleidžia rezultato su simuliuotais duomenimis
//   node engine/cli.mjs validate                                 registro ir priežiūros įrašų patikra
//   node engine/cli.mjs audit-verify                             audito grandinės patikra
//   node engine/cli.mjs watch [--vantage local]                  ciklai kas `interval` sekundžių (vietiniam bandymui)
// Aplinkos kintamieji: STATUS_DATA_DIR, STATUS_OUT_DIR, STATUS_BASE_URL, STATUS_ADMIN_RECIPIENTS.
import { readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadRegistry } from "./lib/registry.mjs";
import { publishAll, runCycle } from "./lib/cycle.mjs";
import { verifyAudit } from "./lib/audit.mjs";
import { loadMaintenance, validateMaintenance } from "./lib/maintenance.mjs";
import { runDrill } from "./lib/drill.mjs";
import { sleep } from "./lib/util.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = resolve(process.env.STATUS_DATA_DIR ?? join(root, "data"));
const outDir = resolve(process.env.STATUS_OUT_DIR ?? join(root, "public"));
const baseUrl = process.env.STATUS_BASE_URL ?? "https://status.mordas.lt";
const admins = (process.env.STATUS_ADMIN_RECIPIENTS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const args = process.argv.slice(2);
const cmd = args[0];
const flag = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? (args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : true) : def;
};

const registry = await loadRegistry(join(root, "registry", "services.json"));

async function once() {
  const r = await runCycle({ dataDir, outDir, registry, baseUrl, vantage: flag("vantage", "local"), deliver: !flag("no-deliver", false), adminRecipients: admins });
  const rows = registry.services.map((s) => `  ${s.id.padEnd(30)} ${r.states[s.id].state}${r.states[s.id].latencyMs != null ? ` (${r.states[s.id].latencyMs} ms)` : ""}`);
  console.log(`Ciklas baigtas ${new Date().toISOString()}\n${rows.join("\n")}\nĮvykių: ${r.events.length}${r.delivery ? `, pranešimų: ${r.delivery.messages}` : ""}`);
}

if (cmd === "run") {
  await once();
} else if (cmd === "watch") {
  const interval = Math.min(...registry.services.filter((s) => s.monitored).map((s) => s.probe.interval));
  for (;;) {
    await once();
    await sleep(interval * 1000);
  }
} else if (cmd === "publish") {
  const pub = await publishAll({ dataDir, outDir, registry, baseUrl, now: Date.now(), simulated: process.env.STATUS_SIMULATED === "1" });
  console.log(`Viešas API sugeneruotas: ${outDir}\\api\\v1 (overall: ${pub.status.overall}, paslaugų: ${pub.status.services.length})`);
} else if (cmd === "drill") {
  const r = await runDrill();
  process.exit(r.ok ? 0 : 1);
} else if (cmd === "guard") {
  // Surinktas rezultatas (out/) negali turėti simuliuotų duomenų. Naudojama po `next build`.
  const dir = resolve(args[1] ?? join(root, "out"));
  const doc = JSON.parse(await readFile(join(dir, "api", "v1", "status.json"), "utf8"));
  if (doc.simulated) {
    console.error("KLAIDA: surinktame rezultate yra SIMULIUOTI duomenys. Publikuoti negalima.");
    process.exit(1);
  }
  console.log(`Apsauga praėjo: ${dir} be simuliuotų duomenų.`);
} else if (cmd === "validate") {
  for (const w of await loadMaintenance(dataDir)) validateMaintenance(w);
  console.log(`Registras tinkamas: ${registry.services.length} paslaugų, ${registry.services.filter((s) => s.monitored).length} stebima.`);
} else if (cmd === "audit-verify") {
  const r = await verifyAudit(dataDir);
  console.log(r.ok ? `Audito grandinė tvarkinga (${r.count} įrašų).` : `AUDITO GRANDINĖ SUGADINTA ties įrašu ${r.brokenAt}.`);
  process.exit(r.ok ? 0 : 1);
} else {
  console.log("Komandos: run | watch | publish | drill | guard | validate | audit-verify");
  process.exit(cmd ? 1 : 0);
}
