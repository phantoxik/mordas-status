// Viešo STATUS API tipai (PUBLIC-STATUS-API.md) ir būsenos išvedimas naršyklėje.
import type { Locale } from "@/content/site";

export type State = "operational" | "degraded" | "partial_outage" | "major_outage" | "maintenance" | "unknown" | "not_monitored";
export type Loc = { en: string; lt: string };
export type DayState = "ok" | "degraded" | "outage" | "maintenance" | "none";
export type IncidentStatus = "investigating" | "identified" | "monitoring" | "resolved";

export type ServiceDoc = {
  id: string;
  group: string;
  name: Loc;
  description: Loc;
  url: string | null;
  state: State;
  lastCheckedAt: string | null;
  staleAfterSec: number | null;
  latencyMs: number | null;
  uptime90: number | null;
  uptimeSince: string | null;
  coveredDays: number;
};

export type StatusDoc = {
  schemaVersion: number;
  generatedAt: string;
  staleAfterSec: number;
  overall: string;
  notMonitoredCount: number;
  simulated?: boolean;
  groups: { id: string; name: Loc; services: string[] }[];
  services: ServiceDoc[];
  activeIncidents: string[];
  activeMaintenance: string[];
  upcomingMaintenance: string[];
};

export type HistoryDoc = {
  generatedAt: string;
  days: number;
  services: Record<string, { uptime90: number | null; since: string | null; days: { date: string; state: DayState; uptime: number | null }[] }>;
};

export type IncidentUpdate = { at: string; status: IncidentStatus; auto: boolean; body: Loc };
export type IncidentDoc = {
  id: string;
  title: Loc;
  status: IncidentStatus;
  impact: State;
  peakImpact: State;
  startedAt: string;
  resolvedAt: string | null;
  durationSec: number;
  services: string[];
  cause: Loc | null;
  resolution: Loc | null;
  updates: IncidentUpdate[];
};
export type IncidentsDoc = { generatedAt: string; incidents: IncidentDoc[] };

export type MaintenanceDoc = {
  id: string;
  title: Loc;
  description: Loc;
  services: string[];
  startsAt: string;
  endsAt: string;
  status: "scheduled" | "in_progress" | "completed" | "canceled";
};
export type MaintenanceListDoc = { generatedAt: string; maintenance: MaintenanceDoc[] };

export const STATE_TONE: Record<State, { text: string; bg: string; ring: string; dot: string }> = {
  operational: { text: "text-ok", bg: "bg-ok/12", ring: "ring-ok/30", dot: "bg-ok" },
  degraded: { text: "text-warn", bg: "bg-warn/12", ring: "ring-warn/30", dot: "bg-warn" },
  partial_outage: { text: "text-partial", bg: "bg-partial/12", ring: "ring-partial/30", dot: "bg-partial" },
  major_outage: { text: "text-down", bg: "bg-down/12", ring: "ring-down/30", dot: "bg-down" },
  maintenance: { text: "text-maint", bg: "bg-maint/12", ring: "ring-maint/30", dot: "bg-maint" },
  unknown: { text: "text-unknown", bg: "bg-white/6", ring: "ring-white/20", dot: "bg-unknown" },
  not_monitored: { text: "text-white/50", bg: "bg-white/4", ring: "ring-white/12", dot: "bg-white/30" },
};

export const FRAME_COLOR: Record<string, string> = {
  operational: "#34d27b",
  degraded: "#f5c542",
  partial_outage: "#ff9f43",
  major_outage: "#ff5c5c",
  maintenance: "#8ea2ff",
  unknown: "#a6a9b6",
  not_monitored: "#a6a9b6",
  loading: "#ffffff",
  stale: "#a6a9b6",
  error: "#a6a9b6",
  unknown_some: "#a6a9b6",
};

/** Bendros būsenos raktas -> tonas (spalvai). */
export function overallTone(key: string): State {
  if (key === "unknown_some" || key === "stale" || key === "error" || key === "loading") return "unknown";
  return key as State;
}

export type Effective = {
  overallKey: string; // žodyno raktas overall.*
  stale: boolean;
  services: Record<string, State>;
};

/**
 * Naršyklėje pergalvojame, ar duomenys šviežūs. Net jei failas sako „operational“, bet yra per senas –
 * rodoma Unknown. Tai pagrindinė apsauga nuo klaidingos „viskas veikia“ žinutės, kai sustoja stebėsena
 * ar publikavimas (MONITORING-CONTRACT.md §6).
 */
export function effective(status: StatusDoc, nowMs: number): Effective {
  const age = nowMs - Date.parse(status.generatedAt);
  const stale = !Number.isFinite(age) || age > status.staleAfterSec * 1000;
  const services: Record<string, State> = {};
  for (const s of status.services) {
    let st: State = s.state;
    if (st !== "not_monitored") {
      if (stale) st = "unknown";
      else if (st !== "maintenance" && s.staleAfterSec != null) {
        const checked = s.lastCheckedAt ? Date.parse(s.lastCheckedAt) : NaN;
        if (!Number.isFinite(checked) || nowMs - checked > s.staleAfterSec * 1000) st = "unknown";
      }
    }
    services[s.id] = st;
  }
  const states = Object.values(services);
  const monitored = states.filter((s) => s !== "not_monitored");
  let overallKey: string;
  if (stale) overallKey = "stale";
  else if (monitored.length === 0) overallKey = "not_monitored";
  else if (monitored.some((s) => s === "major_outage")) overallKey = "major_outage";
  else if (monitored.some((s) => s === "partial_outage")) overallKey = "partial_outage";
  else if (monitored.some((s) => s === "degraded")) overallKey = "degraded";
  else if (monitored.every((s) => s === "unknown")) overallKey = "unknown";
  else if (monitored.some((s) => s === "unknown")) overallKey = "unknown_some";
  else if (monitored.some((s) => s === "maintenance")) overallKey = "maintenance";
  else overallKey = "operational";
  return { overallKey, stale, services };
}

export const pick = (l: Loc, locale: Locale) => l[locale];
