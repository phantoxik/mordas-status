import type { Dict } from "@/content/i18n";
import { incidentPath, type Locale } from "@/content/site";
import { formatDateTime, formatDuration } from "@/lib/format";
import { STATE_TONE, type IncidentDoc, type MaintenanceDoc, type ServiceDoc } from "@/lib/status";
import { StateBadge } from "./StateBadge";

function names(ids: string[], services: ServiceDoc[], locale: Locale): string {
  return ids.map((id) => services.find((s) => s.id === id)?.name[locale] ?? id).join(", ");
}

export function IncidentStatusPill({ incident, dict }: { incident: IncidentDoc; dict: Dict }) {
  const resolved = incident.status === "resolved";
  const tone = resolved ? STATE_TONE.operational : STATE_TONE[incident.impact === "operational" ? "degraded" : incident.impact];
  return (
    <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-[13px] font-semibold whitespace-nowrap ring-1 ring-inset ${tone.bg} ${tone.text} ${tone.ring}`}>
      <span aria-hidden="true" className={`h-2 w-2 rounded-full ${tone.dot}`} />
      {dict.incident.statuses[incident.status]}
    </span>
  );
}

/** Trumpa incidento kortelė sąrašams. */
export function IncidentCard({ incident, services, dict, locale, now }: { incident: IncidentDoc; services: ServiceDoc[]; dict: Dict; locale: Locale; now: number }) {
  const last = incident.updates[incident.updates.length - 1];
  const duration = incident.resolvedAt ? incident.durationSec : Math.max(0, Math.round((now - Date.parse(incident.startedAt)) / 1000));
  return (
    <article className="rounded-2xl bg-white/[0.04] p-5 ring-1 ring-white/10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h3 className="text-lg leading-snug">
          <a href={incidentPath(locale, incident.id)} className="underline-offset-4 hover:underline">
            {incident.title[locale]}
          </a>
        </h3>
        <IncidentStatusPill incident={incident} dict={dict} />
      </div>
      <p className="mt-2 text-[13px] text-muted">
        {formatDateTime(incident.startedAt, locale)} · {dict.incident.duration}: {formatDuration(duration, dict)}
        {!incident.resolvedAt && ` · ${dict.incident.ongoing}`}
      </p>
      <p className="mt-2 text-sm text-white/80">
        <span className="text-muted">{dict.incident.affected}: </span>
        {names(incident.services, services, locale)}
      </p>
      {last && <p className="mt-3 text-sm leading-relaxed text-white/75">{last.body[locale]}</p>}
    </article>
  );
}

export function MaintenanceCard({ item, services, dict, locale }: { item: MaintenanceDoc; services: ServiceDoc[]; dict: Dict; locale: Locale }) {
  const tone = item.status === "in_progress" ? "maintenance" : "unknown";
  return (
    <article className="rounded-2xl bg-white/[0.04] p-5 ring-1 ring-white/10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h3 className="text-lg leading-snug">{item.title[locale]}</h3>
        <StateBadge state={tone} label={dict.maintenance.statuses[item.status]} />
      </div>
      <p className="mt-2 text-[13px] text-muted">
        {dict.maintenance.window}: {formatDateTime(item.startsAt, locale)} – {formatDateTime(item.endsAt, locale)}
      </p>
      <p className="mt-2 text-sm text-white/80">
        <span className="text-muted">{dict.incident.affected}: </span>
        {names(item.services, services, locale)}
      </p>
      <p className="mt-3 text-sm leading-relaxed text-white/75">{item.description[locale]}</p>
    </article>
  );
}
