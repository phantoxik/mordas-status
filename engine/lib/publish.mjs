// Public Status API generatorius (PUBLIC-STATUS-API.md). Saugumas: kiekvienas viešas laukas surašomas ČIA aiškiai
// (baltasis sąrašas). Registro vidiniai laukai (probe, dependsOn, adresai, klaidų tekstai) niekada nepatenka į išvestį.
import { join } from "node:path";
import { overallState, IMPACT_RANK } from "./states.mjs";
import { staleAfterMs } from "./evaluate.mjs";
import { INCIDENT_STATUS_NAME, OVERALL_TEXT, STATE_NAME, autoUpdateText, incidentTitle } from "./texts.mjs";
import { manualFloor, mergeIncident } from "./incidents.mjs";
import { maintenanceStatus } from "./maintenance.mjs";
import { iso, writeJson, writeText } from "./util.mjs";

export const SCHEMA_VERSION = 1;
export const API_STALE_AFTER_SEC = 900; // 15 min: po to klientas rodo Unknown (žr. MONITORING-CONTRACT.md §6)
const HISTORY_INCIDENT_DAYS = 90;

function worse(a, b) {
  const ra = IMPACT_RANK[a] ?? -1;
  const rb = IMPACT_RANK[b] ?? -1;
  return rb > ra ? b : a;
}

function publicUpdates(merged, nameOf) {
  const list = [];
  for (const u of merged.autoUpdates) {
    list.push({ at: iso(u.at), status: u.status, auto: true, body: autoUpdateText(u, nameOf) });
  }
  for (const u of merged.manual.updates ?? []) {
    if (!u.body?.en || !u.body?.lt) continue; // neišvertas rankinis pranešimas neskelbiamas
    if (!Number.isFinite(Date.parse(u.at))) continue; // netinkamas laikas – praleidžiama, o ne nutraukiamas publikavimas
    list.push({ at: new Date(u.at).toISOString(), status: u.status, auto: false, body: { en: u.body.en, lt: u.body.lt } });
  }
  return list.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

export function buildPublic({ registry, states, history, incidents, maintenance, now, vantages }) {
  const byId = new Map(registry.services.map((s) => [s.id, s]));
  const nameOf = (id) => byId.get(id)?.name ?? { en: id, lt: id };
  const merged = incidents.map((i) => mergeIncident(i, byId, now)).filter(Boolean);

  // viešai matomi tik public incidentai; confidential – tik bendras įrašas be turinio
  const publicIncidents = [];
  for (const m of merged) {
    if (m.visibility === "internal") continue;
    const confidential = m.visibility === "confidential";
    const title = confidential ? { en: "Service disruption", lt: "Paslaugos sutrikimas" } : incidentTitle(m, nameOf);
    publicIncidents.push({
      id: m.id,
      title,
      status: m.status,
      statusName: INCIDENT_STATUS_NAME[m.status],
      impact: m.impact,
      peakImpact: m.peakImpact,
      startedAt: iso(m.startedAt),
      resolvedAt: m.resolvedAt != null ? iso(m.resolvedAt) : null,
      durationSec: m.durationSec,
      services: m.services.map((s) => s.id),
      cause: confidential ? null : (m.manual.cause ?? null),
      resolution: confidential ? null : (m.manual.resolution ?? null),
      updates: confidential ? [] : publicUpdates(m, nameOf),
    });
  }
  publicIncidents.sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
  const cutoff = now - HISTORY_INCIDENT_DAYS * 86400000;
  const incidentList = publicIncidents.filter((i) => i.resolvedAt == null || Date.parse(i.resolvedAt) >= cutoff);

  // viešos būsenos: išmatuota + rankinio incidento grindys
  const services = registry.services.map((s) => {
    const st = states[s.id] ?? { state: s.monitored ? "unknown" : "not_monitored", reason: s.monitored ? "no_data" : "not_connected" };
    let state = st.state;
    // Paskutinis saugiklis: jei išsaugota būsena sena (patikros nevyko), niekada neskelbiame jos kaip šviežios.
    if (s.monitored && state !== "maintenance" && state !== "not_monitored" && (!st.lastCheckedAt || now - st.lastCheckedAt > staleAfterMs(s))) state = "unknown";
    if (state !== "not_monitored") {
      for (const m of merged) {
        const floor = manualFloor(m, s.id);
        if (floor) state = state === "unknown" ? floor : worse(state, floor);
      }
    }
    const h = history[s.id];
    return {
      id: s.id,
      group: s.group,
      name: s.name,
      description: s.description,
      url: s.publicUrl ?? null,
      state,
      stateName: STATE_NAME[state],
      lastCheckedAt: st.lastCheckedAt ? iso(st.lastCheckedAt) : null,
      staleAfterSec: s.monitored ? Math.round(staleAfterMs(s) / 1000) : null,
      latencyMs: state === "operational" || state === "degraded" ? (st.latencyMs ?? null) : null,
      uptime90: h?.uptime90 ?? null,
      uptimeSince: h?.since ?? null,
      coveredDays: h?.coveredDays ?? 0,
    };
  });

  const maint = maintenance
    .filter((w) => (w.visibility ?? "public") === "public")
    .map((w) => ({
      id: w.id,
      title: w.title,
      description: w.description,
      services: w.services,
      startsAt: new Date(w.startsAt).toISOString(),
      endsAt: new Date(w.endsAt).toISOString(),
      status: maintenanceStatus(w, now),
    }))
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  const maintFiltered = maint.filter((w) => w.status !== "completed" || Date.parse(w.endsAt) >= cutoff);

  const overall = overallState(services.map((s) => s.state));
  const generatedAt = iso(now);

  const status = {
    schemaVersion: SCHEMA_VERSION,
    generatedAt,
    staleAfterSec: API_STALE_AFTER_SEC,
    overall,
    notMonitoredCount: services.filter((s) => s.state === "not_monitored").length,
    vantages: vantages.map((v) => ({ id: v.vantage, lastRunAt: v.lastRunAt ? iso(v.lastRunAt) : null })),
    groups: registry.groups.map((g) => ({ id: g.id, name: g.name, services: services.filter((s) => s.group === g.id).map((s) => s.id) })),
    services,
    activeIncidents: incidentList.filter((i) => i.resolvedAt == null).map((i) => i.id),
    activeMaintenance: maintFiltered.filter((w) => w.status === "in_progress").map((w) => w.id),
    upcomingMaintenance: maintFiltered.filter((w) => w.status === "scheduled").map((w) => w.id),
  };

  const historyOut = {
    schemaVersion: SCHEMA_VERSION,
    generatedAt,
    days: 90,
    services: Object.fromEntries(
      registry.services.filter((s) => s.monitored && history[s.id]).map((s) => [s.id, { uptime90: history[s.id].uptime90, since: history[s.id].since, days: history[s.id].days.map((d) => ({ date: d.date, state: d.state, uptime: d.uptime })) }]),
    ),
  };

  return {
    status,
    history: historyOut,
    incidents: { schemaVersion: SCHEMA_VERSION, generatedAt, incidents: incidentList },
    maintenance: { schemaVersion: SCHEMA_VERSION, generatedAt, maintenance: maintFiltered },
  };
}

/**
 * Paskutinis saugiklis: jei į viešą išvestį pakliuvo kažkas, kas atrodo kaip vidinė informacija, leidimas nutraukiamas.
 * (Pirmoji gynybos linija – baltasis sąrašas aukščiau; tai tik apsauga nuo klaidų ateityje.)
 */
export function assertPublicSafe(pub, registry) {
  const text = JSON.stringify(pub);
  const publicHosts = new Set(registry.services.map((s) => s.publicUrl).filter(Boolean).map((u) => new URL(u).host));
  const problems = [];
  if (/\b(?:\d{1,3}\.){3}\d{1,3}\b/.test(text)) problems.push("IP adresas");
  if (/localhost|127\.0\.0\.1|\[::1\]/i.test(text)) problems.push("localhost");
  if (/bearer\s|password|passwd|secret|api[_-]?key|authorization|postgres(ql)?:\/\//i.test(text)) problems.push("slapto tipo žodis");
  for (const s of registry.services) {
    for (const c of s.probe?.checks ?? []) {
      const host = c.type === "tls" ? c.host : new URL(c.url).host;
      if (!publicHosts.has(host) && text.includes(host)) problems.push(`nepaskelbtas adresas ${host}`);
      if (c.type === "http" && text.includes(c.url) && !publicHosts.has(new URL(c.url).host)) problems.push("probe url");
    }
  }
  if (problems.length) throw new Error(`Viešas API nesaugus: ${[...new Set(problems)].join(", ")}`);
}

/**
 * Paprasto teksto santrauka (/status.txt): skirta robotams ir AI asistentams, kurie nevykdo JavaScript.
 * Joje VISADA nurodytas sukūrimo laikas ir pasenimo taisyklė, kad pasenęs failas niekada nebūtų palaikytas „viskas veikia“.
 */
export function buildStatusText(pub, locale, baseUrl) {
  const base = baseUrl.replace(/\/$/, "");
  const lt = locale === "lt";
  const L = [];
  const S = pub.status;
  L.push(lt ? "MORDAS Status – paprasto teksto santrauka" : "MORDAS Status – plain-text summary");
  L.push(`${lt ? "Sugeneruota" : "Generated"}: ${S.generatedAt} (UTC)`);
  L.push(
    lt
      ? `Galioja ${Math.round(S.staleAfterSec / 60)} min. Jei dabar vėliau nei sugeneravimo laikas + ${Math.round(S.staleAfterSec / 60)} min., duomenys pasenę: kiekvieną žemiau esančią būseną laikykite NEŽINOMA.`
      : `Valid for ${Math.round(S.staleAfterSec / 60)} minutes. If the current time is later than Generated + ${Math.round(S.staleAfterSec / 60)} minutes, the data is outdated: treat every status below as UNKNOWN.`,
  );
  const ov = OVERALL_TEXT[S.overall] ?? OVERALL_TEXT.unknown;
  L.push("", `${lt ? "Bendra būsena" : "Overall"}: ${ov[locale]}`, "");
  const monitored = S.services.filter((s) => s.state !== "not_monitored");
  const notMonitored = S.services.filter((s) => s.state === "not_monitored");
  L.push(lt ? "Stebimos sistemos:" : "Monitored systems:");
  for (const s of monitored) {
    const bits = [STATE_NAME[s.state][locale]];
    if (s.lastCheckedAt) bits.push(`${lt ? "paskutinė patikra" : "last check"} ${s.lastCheckedAt}`);
    if (s.latencyMs != null) bits.push(`${lt ? "atsakymas" : "response"} ${s.latencyMs} ms`);
    bits.push(
      s.uptime90 != null
        ? `${lt ? "veikimas per 90 d." : "90-day uptime"}: ${s.uptime90}%${s.uptimeSince && s.coveredDays < 90 ? ` (${lt ? "matuojama nuo" : "measured since"} ${s.uptimeSince})` : ""}`
        : `${lt ? "veikimas per 90 d.: duomenų dar nepakanka" : "90-day uptime: not enough data yet"}`,
    );
    L.push(`- ${s.name[locale]}${s.url ? ` (${s.url})` : ""}: ${bits.join("; ")}`);
  }
  if (monitored.length === 0) L.push(lt ? "- (nėra)" : "- (none)");
  if (notMonitored.length) {
    L.push("", lt ? "Nestebimos (dar neprijungtos) sistemos:" : "Not monitored (not connected yet):");
    for (const s of notMonitored) L.push(`- ${s.name[locale]}`);
  }
  const act = pub.incidents.incidents.filter((i) => i.resolvedAt == null);
  L.push("", lt ? "Aktyvūs sutrikimai:" : "Active incidents:");
  if (act.length === 0) L.push(lt ? "- nėra" : "- none");
  for (const i of act) L.push(`- ${i.title[locale]} (${INCIDENT_STATUS_NAME[i.status][locale]}; ${lt ? "pradėta" : "started"} ${i.startedAt}) ${base}${lt ? "/lt" : ""}/incidents/${i.id}/`);
  const up = pub.maintenance.maintenance.filter((w) => w.status === "scheduled" || w.status === "in_progress");
  L.push("", lt ? "Planuojami darbai:" : "Maintenance:");
  if (up.length === 0) L.push(lt ? "- nėra" : "- none");
  for (const w of up) L.push(`- ${w.title[locale]} (${w.startsAt} – ${w.endsAt})`);
  L.push(
    "",
    `${lt ? "Mašininiu formatu" : "Machine-readable"}: ${base}/api/v1/status.json`,
    `${lt ? "Kaip matuojame" : "How we measure"}: ${base}${lt ? "/lt" : ""}/methodology/`,
    `${lt ? "Pilna būsenos svetainė" : "Full status page"}: ${base}${lt ? "/lt" : ""}/`,
    "",
  );
  return L.join("\n");
}

function xmlEscape(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** RSS 2.0 kanalas: incidentai ir planuojami darbai. */
export function buildFeed(pub, locale, baseUrl) {
  const base = baseUrl.replace(/\/$/, "");
  const prefix = locale === "lt" ? "/lt" : "";
  const items = [];
  for (const i of pub.incidents.incidents) {
    const last = i.updates[i.updates.length - 1];
    const desc = last ? last.body[locale] : i.status === "resolved" ? INCIDENT_STATUS_NAME.resolved[locale] : INCIDENT_STATUS_NAME[i.status][locale];
    items.push({ date: last?.at ?? i.startedAt, xml: `<item><title>${xmlEscape(`[${INCIDENT_STATUS_NAME[i.status][locale]}] ${i.title[locale]}`)}</title><link>${base}${prefix}/incidents/${i.id}/</link><guid isPermaLink="true">${base}${prefix}/incidents/${i.id}/</guid><pubDate>${new Date(last?.at ?? i.startedAt).toUTCString()}</pubDate><description>${xmlEscape(desc)}</description></item>` });
  }
  for (const w of pub.maintenance.maintenance) {
    items.push({ date: w.startsAt, xml: `<item><title>${xmlEscape(`[${locale === "lt" ? "Priežiūra" : "Maintenance"}] ${w.title[locale]}`)}</title><link>${base}${prefix}/</link><guid isPermaLink="false">maintenance-${xmlEscape(w.id)}</guid><pubDate>${new Date(w.startsAt).toUTCString()}</pubDate><description>${xmlEscape(w.description[locale])}</description></item>` });
  }
  items.sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  const title = locale === "lt" ? "MORDAS paslaugų būsena" : "MORDAS Status";
  const desc = locale === "lt" ? "Paslaugų sutrikimų ir techninės priežiūros pranešimai." : "Service disruption and maintenance notices.";
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>${title}</title><link>${base}${prefix}/</link><description>${desc}</description><language>${locale === "lt" ? "lt" : "en"}</language><lastBuildDate>${new Date(pub.status.generatedAt).toUTCString()}</lastBuildDate>${items.map((x) => x.xml).join("")}</channel></rss>\n`;
}

export async function writePublic(outDir, pub, baseUrl) {
  await writeJson(join(outDir, "api", "v1", "status.json"), pub.status);
  await writeJson(join(outDir, "api", "v1", "history.json"), pub.history);
  await writeJson(join(outDir, "api", "v1", "incidents.json"), pub.incidents);
  await writeJson(join(outDir, "api", "v1", "maintenance.json"), pub.maintenance);
  await writeText(join(outDir, "feed.xml"), buildFeed(pub, "en", baseUrl));
  await writeText(join(outDir, "lt", "feed.xml"), buildFeed(pub, "lt", baseUrl));
  await writeText(join(outDir, "status.txt"), buildStatusText(pub, "en", baseUrl));
  await writeText(join(outDir, "lt", "status.txt"), buildStatusText(pub, "lt", baseUrl));
}
