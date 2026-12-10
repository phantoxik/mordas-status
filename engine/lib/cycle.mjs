// Ciklo orkestravimas: patikros -> būsenos -> incidentai -> pranešimai -> viešas API.
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { runCheckWithRetries } from "./checks.mjs";
import { evaluateService } from "./evaluate.mjs";
import { appendResults, loadResults, pruneOld } from "./store.mjs";
import { loadMaintenance } from "./maintenance.mjs";
import { incidentProblem, reconcileIncidents } from "./incidents.mjs";
import { buildHistory } from "./availability.mjs";
import { assertPublicSafe, buildPublic, writePublic } from "./publish.mjs";
import { appendAudit } from "./audit.mjs";
import { dryRunProvider, deliverOutbox, enqueueEvents, maintenanceEvents } from "./notify.mjs";
import { loadSecret } from "./subscribers.mjs";
import { HOUR, DAY, listJson, readJson, writeJson } from "./util.mjs";

const LOOKBACK_MS = 3 * HOUR;
const ADVISORY_REPEAT_MS = DAY;

/** Vykdo visas registro patikras (nepriklausomas stebėjimo taškas `vantage`) ir įrašo rezultatus. */
export async function runProbes({ dataDir, registry, vantage, now, deps = {}, concurrency = 4 }) {
  const jobs = [];
  for (const svc of registry.services) {
    if (!svc.monitored) continue;
    for (const check of svc.probe.checks) jobs.push({ svc, check });
  }
  const results = [];
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const { svc, check } = jobs[next++];
      const r = await runCheckWithRetries(check, svc.probe.retry ?? {}, deps);
      results.push({
        t: now,
        s: svc.id,
        c: check.id,
        v: vantage,
        ok: r.ok,
        ms: r.latencyMs,
        att: r.attempts,
        ec: r.errorClass,
        sc: r.statusCode,
        adv: r.advisory ?? (check.type === "tls" && !r.ok ? "cert_invalid" : undefined),
      });
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, jobs.length) }, worker));
  await appendResults(dataDir, results);
  await writeJson(join(dataDir, "state", `heartbeat-${vantage}.json`), { vantage, lastRunAt: now });
  await pruneOld(dataDir, now);
  return results;
}

export async function loadVantages(dataDir) {
  let names = [];
  try {
    names = (await readdir(join(dataDir, "state"))).filter((n) => n.startsWith("heartbeat-") && n.endsWith(".json"));
  } catch (e) {
    if (!e || e.code !== "ENOENT") throw e;
  }
  const out = [];
  for (const n of names) out.push(await readJson(join(dataDir, "state", n)));
  return out.filter(Boolean).sort((a, b) => a.vantage.localeCompare(b.vantage));
}

export async function loadIncidents(dataDir) {
  const out = [];
  for (const f of await listJson(join(dataDir, "incidents"))) {
    if (!f.value) continue;
    const problem = incidentProblem(f.value);
    if (problem) console.error(`PERSPĖJIMAS: praleistas incidento failas ${f.name}: ${problem}`);
    else out.push(f.value);
  }
  return out;
}

/** Įvertina būsenas, atnaujina incidentus ir surenka pranešimų įvykius. Idempotentiška vienam `now`. */
export async function processState({ dataDir, registry, now }) {
  const maintenance = await loadMaintenance(dataDir);
  const results = await loadResults(dataDir, now - LOOKBACK_MS, now);
  const stateFile = join(dataDir, "state", "service-state.json");
  const prevAll = (await readJson(stateFile, { services: {} })) ?? { services: {} };
  const vantages = await loadVantages(dataDir);
  const newStates = {};
  const audit = [];
  const events = [];

  for (const svc of registry.services) {
    const mine = results.filter((r) => r.s === svc.id);
    const prev = prevAll.services?.[svc.id] ?? null;
    const ev = evaluateService(svc, mine, { now, prev, maintenance, expectedVantages: Math.max(1, vantages.length) });
    const since = prev && prev.state === ev.state ? prev.since : now;
    newStates[svc.id] = { ...ev, since };
    if (!prev || prev.state !== ev.state) {
      audit.push({ at: now, action: "service.state_changed", subject: svc.id, detail: { from: prev?.state ?? null, to: ev.state, reason: ev.reason } });
    }
    // administratoriams: sertifikato patarimai (ne viešas incidentas)
    if (ev.advisories.length > 0) {
      const seenFile = join(dataDir, "state", "advisory-seen.json");
      const seen = (await readJson(seenFile, {})) ?? {};
      for (const adv of ev.advisories) {
        const key = `${svc.id}:${adv}`;
        if (!seen[key] || now - seen[key] > ADVISORY_REPEAT_MS) {
          seen[key] = now;
          events.push({ type: `admin.${adv}`, at: now, serviceIds: [svc.id], audience: "admin" });
        }
      }
      await writeJson(seenFile, seen);
    }
  }

  const existing = await loadIncidents(dataDir);
  const rec = reconcileIncidents({ incidents: existing, registry, prevStates: prevAll.services, newStates, now });
  for (const inc of rec.incidents) {
    await writeJson(join(dataDir, "incidents", `${inc.id}.json`), inc);
  }
  for (const e of rec.events) {
    audit.push({ at: now, action: e.type, subject: e.incidentId ?? null, detail: { services: e.serviceIds, impact: e.impact ?? null } });
  }
  events.push(...rec.events, ...(await maintenanceEvents(dataDir, maintenance, now)));
  for (const e of events.filter((x) => x.type.startsWith("maintenance."))) {
    audit.push({ at: now, action: e.type, subject: e.maintenanceId, detail: { services: e.serviceIds } });
  }

  await writeJson(stateFile, {
    updatedAt: now,
    services: Object.fromEntries(
      Object.entries(newStates).map(([id, s]) => [id, { state: s.state, since: s.since, reason: s.reason, lastCheckedAt: s.lastCheckedAt, latencyMs: s.latencyMs, failingSince: s.failingSince }]),
    ),
  });
  await appendAudit(dataDir, audit);
  await enqueueEvents(dataDir, events, now);
  return { states: newStates, events };
}

/** Sugeneruoja viešą API iš išsaugotų duomenų (be tinklo). */
export async function publishAll({ dataDir, outDir, registry, baseUrl, now, simulated = false }) {
  const maintenance = await loadMaintenance(dataDir);
  const stateFile = (await readJson(join(dataDir, "state", "service-state.json"), { services: {} })) ?? { services: {} };
  const history = await buildHistory(dataDir, registry.services, maintenance, now);
  const incidents = await loadIncidents(dataDir);
  const vantages = await loadVantages(dataDir);
  const pub = buildPublic({ registry, states: stateFile.services, history, incidents, maintenance, now, vantages });
  if (simulated) pub.status.simulated = true;
  assertPublicSafe(pub, registry);
  await writePublic(outDir, pub, baseUrl);
  return pub;
}

/** Pilnas ciklas: patikros, būsenos, incidentai, viešas API ir (jei reikia) pranešimų pristatymas. */
export async function runCycle({ dataDir, outDir, registry, baseUrl, vantage = "local", now = Date.now(), deps = {}, deliver = true, adminRecipients = [] }) {
  const probes = await runProbes({ dataDir, registry, vantage, now, deps });
  const { states, events } = await processState({ dataDir, registry, now });
  const pub = await publishAll({ dataDir, outDir, registry, baseUrl, now });
  let delivery = null;
  if (deliver) {
    const secret = await loadSecret(dataDir);
    delivery = await deliverOutbox({ dataDir, provider: dryRunProvider(dataDir), pub, baseUrl, secret, adminRecipients, now });
  }
  return { probes, states, events, pub, delivery };
}
