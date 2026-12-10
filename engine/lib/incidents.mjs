// Incident Engine (INCIDENT-LIFECYCLE.md). Incidentai kuriami TIK iš patvirtintų būsenų (žr. evaluate.mjs),
// todėl vieno nepavykusio patikrinimo incidentas nesukuriamas. Failas: data/incidents/<id>.json
//   auto   – variklio dalis (variklis rašo tik čia)
//   manual – žmogaus dalis (variklis niekada neperrašo): pavadinimas, matomumas, priežastis, sprendimas, pranešimai
import { IMPACT_RANK, isOutageClass, worstImpact } from "./states.mjs";
import { MIN } from "./util.mjs";

export const GROUP_WINDOW_MS = 15 * MIN;

const VISIBILITIES = new Set(["public", "confidential", "internal"]);
const validTime = (v) => Number.isFinite(typeof v === "number" ? v : Date.parse(v));

/** Incidento failo struktūros patikra (failus redaguoja žmonės). Grąžina klaidos tekstą arba null. */
export function incidentProblem(inc) {
  if (!inc || typeof inc.id !== "string" || !/^[A-Za-z0-9-]+$/.test(inc.id)) return "netinkamas id";
  if (inc.source === "auto") {
    const a = inc.auto;
    if (!a || !validTime(a.startedAt) || !Array.isArray(a.services) || !Array.isArray(a.updates)) return "netinkama auto dalis";
    return null;
  }
  if (inc.source === "manual") {
    const m = inc.manual;
    if (!m || !validTime(m.startedAt) || (m.resolvedAt != null && !validTime(m.resolvedAt))) return "netinkamas laikas";
    if (!Array.isArray(m.services) || m.services.length === 0) return "nėra paslaugų";
    if (!(m.impact in IMPACT_RANK) || m.impact === "operational" || m.impact === "maintenance") return "netinkamas impact";
    return null;
  }
  return "nežinomas source";
}

export function nextIncidentId(existingIds, now) {
  const day = new Date(now).toISOString().slice(0, 10);
  let max = 0;
  for (const id of existingIds) {
    if (id.startsWith(`${day}-`)) max = Math.max(max, Number.parseInt(id.slice(11), 10) || 0);
  }
  return `${day}-${String(max + 1).padStart(3, "0")}`;
}

function openAutoIncidents(incidents) {
  return incidents.filter((i) => i.source === "auto" && i.auto && i.auto.resolvedAt == null);
}

function incidentImpact(auto) {
  const live = auto.services.filter((s) => s.recoveredAt == null).map((s) => s.impact);
  return worstImpact(live.length ? live : auto.services.map((s) => s.impact));
}

function sharesCause(svc, other, registryById) {
  if (!svc || !other) return false;
  const a = new Set(svc.dependsOn ?? []);
  return (other.dependsOn ?? []).some((d) => a.has(d));
}

/**
 * @param incidents įkelti incidentų failai (bus pakeisti kopijos – originalai nekeičiami)
 * @param registry  registras
 * @param prevStates { [serviceId]: { state } } ankstesnio ciklo būsenos
 * @param newStates  { [serviceId]: { state, failingSince } } naujos būsenos
 * @returns { incidents: pakeisti/nauji incidentai, events: pranešimų įvykiai }
 */
export function reconcileIncidents({ incidents, registry, prevStates, newStates, now }) {
  const byId = new Map(registry.services.map((s) => [s.id, s]));
  const all = incidents.map((i) => structuredClone(i));
  const changed = new Set();
  const events = [];
  const existingIds = new Set(all.map((i) => i.id));

  const push = (inc, key, params = {}) => {
    inc.auto.updates.push({ at: now, status: inc.auto.resolvedAt ? "resolved" : "investigating", key, params });
    changed.add(inc.id);
  };

  for (const svc of registry.services) {
    const n = newStates[svc.id];
    if (!n) continue;
    const prev = prevStates?.[svc.id]?.state ?? null;
    const open = openAutoIncidents(all).find((i) => i.auto.services.some((s) => s.id === svc.id && s.recoveredAt == null));

    if (isOutageClass(n.state)) {
      const startedAt = n.failingSince ?? now;
      if (!open) {
        const target = openAutoIncidents(all).find((i) => {
          const sameCause = i.auto.services.some((s) => sharesCause(svc, byId.get(s.id), byId));
          const sameGroup = i.auto.services.some((s) => byId.get(s.id)?.group === svc.group) && Math.abs(startedAt - i.auto.startedAt) <= GROUP_WINDOW_MS;
          return sameCause || sameGroup;
        });
        if (target) {
          target.auto.services.push({ id: svc.id, impact: n.state, since: startedAt, recoveredAt: null });
          target.auto.startedAt = Math.min(target.auto.startedAt, startedAt);
          target.auto.impact = incidentImpact(target.auto);
          push(target, "service_added", { service: svc.id, impact: n.state });
          events.push({ type: "incident.updated", at: now, incidentId: target.id, serviceIds: [svc.id], impact: target.auto.impact, audience: "public" });
        } else {
          const id = nextIncidentId(existingIds, now);
          existingIds.add(id);
          const inc = {
            id,
            source: "auto",
            auto: {
              startedAt,
              resolvedAt: null,
              status: "investigating",
              impact: n.state,
              services: [{ id: svc.id, impact: n.state, since: startedAt, recoveredAt: null }],
              updates: [{ at: now, status: "investigating", key: "detected", params: { impact: n.state } }],
            },
            manual: {},
          };
          all.push(inc);
          changed.add(id);
          events.push({ type: "incident.opened", at: now, incidentId: id, serviceIds: [svc.id], impact: n.state, audience: "public" });
        }
      } else {
        const entry = open.auto.services.find((s) => s.id === svc.id && s.recoveredAt == null);
        if (entry.impact !== n.state) {
          const worse = IMPACT_RANK[n.state] > IMPACT_RANK[entry.impact];
          entry.impact = n.state;
          open.auto.impact = incidentImpact(open.auto);
          push(open, worse ? "impact_increased" : "impact_decreased", { service: svc.id, impact: n.state });
          events.push({ type: "incident.updated", at: now, incidentId: open.id, serviceIds: [svc.id], impact: open.auto.impact, audience: "public" });
        }
      }
    } else if (n.state === "operational" && open) {
      const entry = open.auto.services.find((s) => s.id === svc.id && s.recoveredAt == null);
      entry.recoveredAt = now;
      push(open, "service_recovered", { service: svc.id });
      if (open.auto.services.every((s) => s.recoveredAt != null)) {
        open.auto.resolvedAt = now;
        open.auto.status = "resolved";
        open.auto.updates.push({ at: now, status: "resolved", key: "resolved", params: {} });
        events.push({ type: "incident.resolved", at: now, incidentId: open.id, serviceIds: open.auto.services.map((s) => s.id), audience: "public" });
      } else {
        events.push({ type: "incident.updated", at: now, incidentId: open.id, serviceIds: [svc.id], impact: incidentImpact(open.auto), audience: "public" });
      }
      changed.add(open.id);
    }

    // Vidinis perspėjimas: duomenys pasenę arba paslauga nepasiekiama stebėjimui (ne incidentas)
    if (n.state === "unknown" && prev !== "unknown" && prev != null) {
      events.push({ type: "admin.service_unknown", at: now, serviceIds: [svc.id], audience: "admin" });
    }
  }

  return { incidents: all.filter((i) => changed.has(i.id)), events };
}

/** Viešas incidento vaizdas: auto + manual sulietas. Grąžina null, jei incidentas neviešinamas. */
export function mergeIncident(inc, registryById, now) {
  const m = inc.manual ?? {};
  let a = inc.auto;
  if (inc.source === "manual") {
    a = {
      startedAt: Date.parse(m.startedAt),
      resolvedAt: m.resolvedAt ? Date.parse(m.resolvedAt) : null,
      impact: m.impact ?? "degraded",
      services: (m.services ?? []).map((id) => ({ id, impact: m.impact ?? "degraded", since: Date.parse(m.startedAt), recoveredAt: m.resolvedAt ? Date.parse(m.resolvedAt) : null })),
      updates: [],
    };
  }
  if (!a) return null;
  const svcs = a.services.map((s) => registryById.get(s.id)).filter(Boolean);
  // nežinoma reikšmė (pvz., rašybos klaida) = vidinis: geriau paslėpti nei netyčia paskelbti
  const visibility = m.visibility == null ? (svcs.some((s) => (s.incidentPolicy?.visibility ?? "public") === "public") ? "public" : "internal") : VISIBILITIES.has(m.visibility) ? m.visibility : "internal";
  const resolvedAt = a.resolvedAt;
  const manualStatuses = (m.updates ?? []).filter((u) => u.status !== "resolved").sort((x, y) => Date.parse(x.at) - Date.parse(y.at));
  let status = "investigating";
  if (resolvedAt != null) status = "resolved";
  else if (manualStatuses.length) status = manualStatuses[manualStatuses.length - 1].status;
  else if (inc.source === "manual" && m.status) status = m.status;
  return {
    id: inc.id,
    source: inc.source,
    visibility,
    status,
    impact: resolvedAt != null ? a.impact : incidentImpact(a),
    peakImpact: a.impact,
    startedAt: a.startedAt,
    resolvedAt,
    durationSec: Math.max(0, Math.round(((resolvedAt ?? now) - a.startedAt) / 1000)),
    services: a.services,
    autoUpdates: a.updates ?? [],
    manual: m,
  };
}

/** Rankinis incidentas gali tik PAKELTI išmatuotą būseną, niekada jos nesumažinti (MONITORING-CONTRACT.md §4.4). */
export function manualFloor(merged, serviceId) {
  if (merged.source !== "manual" || merged.resolvedAt != null || merged.visibility !== "public") return null;
  const s = merged.services.find((x) => x.id === serviceId);
  return s ? s.impact : null;
}
