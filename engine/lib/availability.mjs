// Availability Calculator (HEALTH-CHECK-SPEC.md §6): dienos suvestinės ir 90 dienų pasiekiamumas.
// Procentas skaičiuojamas TIK iš tikrų matavimų. Dienos be pakankamų duomenų lieka "none" – niekada nepripildomos.
import { DAY, dayKey, dayStart, round } from "./util.mjs";
import { loadDaily, loadResults, saveDaily } from "./store.mjs";
import { activeMaintenance } from "./evaluate.mjs";

export const HISTORY_DAYS = 90;
export const MIN_COVERAGE = 0.1; // mažiausia dienos dalis, kurią turi dengti matavimai, kad diena būtų vertinama

/** Dienos suvestinė iš to paties dienos rezultatų. maintenance – langai, kurių metu matavimai neįskaitomi. */
export function summarizeDay(services, results, maintenance) {
  const out = {};
  for (const svc of services) {
    if (!svc.monitored) continue;
    const mine = results.filter((r) => r.s === svc.id);
    // vienas „ciklas“ = vienos paslaugos vienas laikas viename taške; ciklo būsena = blogiausia iš jo patikrų
    const cycles = new Map();
    for (const r of mine) {
      if ((svc.probe.checks.find((c) => c.id === r.c)?.impact ?? "major") === "advisory") continue;
      const key = `${r.v}|${r.t}`;
      const c = cycles.get(key) ?? { t: r.t, ok: true, slow: false, ms: null };
      if (!r.ok) c.ok = false;
      const degradedMs = svc.probe.checks.find((x) => x.id === r.c)?.degradedMs;
      if (r.ok && degradedMs != null && r.ms > degradedMs) c.slow = true;
      if (r.ok && typeof r.ms === "number") c.ms = c.ms == null ? r.ms : Math.max(c.ms, r.ms);
      cycles.set(key, c);
    }
    let up = 0, slow = 0, fail = 0, maint = 0;
    const lat = [];
    for (const c of cycles.values()) {
      if (activeMaintenance(svc.id, maintenance, c.t)) {
        maint++;
        continue;
      }
      if (!c.ok) fail++;
      else if (c.slow) slow++;
      else up++;
      if (c.ok && c.ms != null) lat.push(c.ms);
    }
    lat.sort((a, b) => a - b);
    out[svc.id] = {
      samples: up + slow + fail,
      up,
      slow,
      fail,
      maint,
      p50: lat.length ? lat[Math.floor(lat.length * 0.5)] : null,
      p95: lat.length ? lat[Math.min(lat.length - 1, Math.floor(lat.length * 0.95))] : null,
    };
  }
  return out;
}

/** Dienos būsena iš suvestinės. */
export function dayClass(entry, intervalSec) {
  if (!entry) return { state: "none", uptime: null };
  const expected = 86400 / intervalSec;
  if (entry.samples === 0) return { state: entry.maint > 0 ? "maintenance" : "none", uptime: null };
  if (entry.samples / expected < MIN_COVERAGE) return { state: "none", uptime: null };
  const uptime = round((100 * (entry.up + entry.slow)) / entry.samples, 3);
  const slowShare = entry.slow / entry.samples;
  let state = "ok";
  if (uptime < 95) state = "outage";
  else if (uptime < 99.5 || slowShare >= 0.25) state = "degraded";
  return { state, uptime };
}

/**
 * Atnaujina dienos failus (baigtos dienos užrakinamos vieną kartą, šiandien perskaičiuojama) ir grąžina 90 dienų istoriją.
 */
export async function buildHistory(dataDir, services, maintenance, now) {
  const today = dayKey(now);
  const startKey = dayKey(now - (HISTORY_DAYS - 1) * DAY);
  const days = [];
  for (let d = dayStart(startKey); d <= dayStart(today); d += DAY) days.push(dayKey(d));

  const perDay = new Map();
  for (const key of days) {
    let daily = await loadDaily(dataDir, key);
    if (!daily || key === today || !daily.final) {
      const from = dayStart(key);
      const to = Math.min(from + DAY - 1, now);
      const results = await loadResults(dataDir, from, to);
      if (results.length === 0 && !daily) {
        perDay.set(key, {});
        continue;
      }
      daily = { date: key, final: key < today, services: summarizeDay(services, results, maintenance) };
      await saveDaily(dataDir, key, daily);
    }
    perDay.set(key, daily.services ?? {});
  }

  const history = {};
  for (const svc of services) {
    if (!svc.monitored) continue;
    const interval = svc.probe.interval;
    let up = 0, total = 0, coveredDays = 0, firstDay = null;
    const list = days.map((key) => {
      const e = perDay.get(key)?.[svc.id];
      const c = dayClass(e, interval);
      if (c.state !== "none" && c.state !== "maintenance" && e) {
        up += e.up + e.slow;
        total += e.samples;
        coveredDays++;
        if (!firstDay) firstDay = key;
      }
      return { date: key, state: c.state, uptime: c.uptime, samples: e?.samples ?? 0, p50: e?.p50 ?? null };
    });
    history[svc.id] = {
      days: list,
      uptime90: total > 0 ? round((100 * up) / total, 3) : null,
      coveredDays,
      since: firstDay,
    };
  }
  return history;
}
