// Būsenos išvedimas iš matavimų (MONITORING-CONTRACT.md §4). Grynos funkcijos: jokio tinklo, jokių failų.
// Taisyklės: nėra duomenų -> unknown; nejungta -> not_monitored; klaidos patvirtinamos pakartotinais ciklais;
// atsigavimas taip pat patvirtinamas (be mirgėjimo).
import { IMPACT_RANK } from "./states.mjs";

export const DEFAULT_POLICY = {
  confirmFailures: 2, // iš eilės nepavykusių ciklų, kad būtų patvirtintas sutrikimas
  recoverySuccesses: 2, // iš eilės pavykusių ciklų, kad būtų patvirtintas atsigavimas
  degradedConfirm: 3, // iš eilės lėtų ciklų, kad būtų rodomas Degraded Performance
  flapWindow: 6, // mirgėjimo langas (ciklų)
  flapFails: 3, // tiek nepavykimų lange = pertrūkiantis sutrikimas
};

export function policyOf(service) {
  return { ...DEFAULT_POLICY, ...(service.incidentPolicy ?? {}) };
}

export function staleAfterMs(service) {
  const p = service.probe ?? {};
  return (p.staleAfterSec ?? (p.interval ?? 300) * 3 + 60) * 1000;
}

export function activeMaintenance(serviceId, windows, now) {
  return (windows ?? []).find(
    (w) => w.status !== "canceled" && w.services?.includes(serviceId) && Date.parse(w.startsAt) <= now && now < Date.parse(w.endsAt),
  );
}

function lastN(series, n) {
  return series.slice(Math.max(0, series.length - n));
}

function seriesFor(vResults, checkId) {
  return vResults.filter((r) => r.c === checkId);
}

/** Vieno stebėjimo taško (vantage) vertinimas. */
function vantageState(checks, vResults, pol) {
  let majors = 0;
  let failMajors = 0;
  let failPartials = 0;
  let flapping = false;
  let slow = false;
  let failingSince = null;
  const detail = {};
  for (const check of checks) {
    const s = seriesFor(vResults, check.id);
    if (s.length === 0) continue;
    const impact = check.impact ?? "major";
    const tail = lastN(s, pol.confirmFailures);
    const confirmedFail = s.length >= pol.confirmFailures && tail.every((r) => !r.ok);
    const win = lastN(s, pol.flapWindow);
    // Mirgėjimas = nepavykimai su bent 3 perėjimais (ok<->fail) lange. Vienas baigtas sutrikimas (xxxoo) mirgėjimas nėra.
    const transitions = win.reduce((n, r, i) => (i > 0 && r.ok !== win[i - 1].ok ? n + 1 : n), 0);
    const flap = !confirmedFail && win.length >= pol.flapWindow && win.filter((r) => !r.ok).length >= pol.flapFails && transitions >= 3;
    const degTail = lastN(s, pol.degradedConfirm);
    const degradedMs = check.degradedMs;
    const isSlow =
      degradedMs != null && s.length >= pol.degradedConfirm && degTail.every((r) => r.ok && typeof r.ms === "number" && r.ms > degradedMs);
    if (impact === "major") majors++;
    if (confirmedFail) {
      if (impact === "major") failMajors++;
      else failPartials++;
      // pradžia: pirmasis nepavykęs ciklas einamoje nepavykimų grandinėje
      let i = s.length - 1;
      while (i >= 0 && !s[i].ok) i--;
      const t = s[i + 1].t;
      failingSince = failingSince == null ? t : Math.min(failingSince, t);
    }
    if (flap) flapping = true;
    if (isSlow) slow = true;
    detail[check.id] = { confirmedFail, flap, isSlow };
  }
  let state = "operational";
  if (majors > 0 && failMajors === majors) state = "major_outage";
  else if (failMajors > 0 || failPartials > 0 || flapping) state = "partial_outage";
  else if (slow) state = "degraded";
  return { state, failingSince, detail };
}

/**
 * Paslaugos būsena.
 * @param service registro įrašas
 * @param results šios paslaugos ciklų rezultatai (t didėjimo tvarka), pakanka paskutinių ~2 valandų
 * @param ctx { now, prev?: { state, since }, maintenance?: [...], expectedVantages?: number }
 */
export function evaluateService(service, results, ctx) {
  const now = ctx.now;
  const prev = ctx.prev ?? null;
  const base = { lastCheckedAt: null, latencyMs: null, failingSince: null, suspect: false, advisories: [], vantages: { fresh: 0, expected: ctx.expectedVantages ?? 1 } };

  if (!service.monitored) return { ...base, state: "not_monitored", reason: "not_connected" };

  if (results.length > 0) {
    const last = results[results.length - 1];
    base.lastCheckedAt = last.t;
    const http = [...results].reverse().find((r) => r.ok && typeof r.ms === "number" && r.c !== "tls");
    if (http) base.latencyMs = http.ms;
    base.advisories = [...new Set(results.filter((r) => r.adv && r.t >= now - 36 * 3600 * 1000).map((r) => r.adv))];
  }

  const maint = activeMaintenance(service.id, ctx.maintenance, now);
  if (maint) return { ...base, state: "maintenance", reason: "maintenance", maintenanceId: maint.id };

  const pol = policyOf(service);
  const checks = (service.probe?.checks ?? []).filter((c) => (c.impact ?? "major") !== "advisory");
  const cutoff = now - staleAfterMs(service);

  const byVantage = new Map();
  for (const r of results) {
    if (!byVantage.has(r.v)) byVantage.set(r.v, []);
    byVantage.get(r.v).push(r);
  }
  const fresh = [...byVantage.entries()].filter(([, rs]) => rs[rs.length - 1].t >= cutoff);
  base.vantages.fresh = fresh.length;

  if (fresh.length === 0) {
    return { ...base, state: "unknown", reason: results.length === 0 ? "no_data" : "stale_data" };
  }

  const evals = fresh.map(([v, rs]) => ({ v, rs, ...vantageState(checks, rs, pol) }));
  const states = evals.map((e) => e.state);
  let candidate;
  if (states.every((s) => s === "major_outage")) candidate = "major_outage";
  else if (states.some((s) => s === "major_outage" || s === "partial_outage")) candidate = "partial_outage";
  else if (states.some((s) => s === "degraded")) candidate = "degraded";
  else candidate = "operational";

  const failing = evals.map((e) => e.failingSince).filter((t) => t != null);
  const failingSince = failing.length ? Math.min(...failing) : null;
  const lastSuspect = evals.some((e) => e.rs.slice(-1).some((r) => !r.ok));

  // atsigavimo patvirtinimas: gerėjimas leidžiamas tik po `recoverySuccesses` sėkmingų ciklų iš eilės
  const prevRank = prev && prev.state in IMPACT_RANK ? IMPACT_RANK[prev.state] : 0;
  if (prev && IMPACT_RANK[candidate] < prevRank && IMPACT_RANK[prev.state] >= IMPACT_RANK.degraded) {
    const recovered = evals.every((e) =>
      checks.every((c) => {
        const s = seriesFor(e.rs, c.id);
        if (s.length === 0) return true;
        if (e.detail[c.id]?.confirmedFail) return true; // vis dar krenta – jau įskaityta į candidate
        return lastN(s, pol.recoverySuccesses).length >= pol.recoverySuccesses && lastN(s, pol.recoverySuccesses).every((r) => r.ok);
      }),
    );
    if (!recovered) return { ...base, state: prev.state, reason: "recovering", failingSince: prev.failingSince ?? failingSince, suspect: lastSuspect };
  }

  return { ...base, state: candidate, reason: candidate === "operational" ? "ok" : "measured", failingSince, suspect: lastSuspect && candidate === "operational" };
}
