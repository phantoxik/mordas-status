"use client";

import { IncidentCard, IncidentStatusPill, MaintenanceCard } from "@/components/Incidents";
import { StateBadge } from "@/components/StateBadge";
import { ArrowRight, Container, Dot, eyebrowClass, glassClass } from "@/components/ui";
import { getDict } from "@/content/i18n";
import { pagePath, type Locale } from "@/content/site";
import { formatDateTime, formatDuration, formatMonth } from "@/lib/format";
import { useStatus } from "@/lib/use-status";
import type { IncidentDoc } from "@/lib/status";

function Wait({ locale }: { locale: Locale }) {
  return <p className="text-white/80">{getDict(locale).common.loading}</p>;
}

export function HistoryView({ locale }: { locale: Locale }) {
  const d = getDict(locale);
  const feed = useStatus();
  const header = (
    <Container className="pt-14 pb-8 sm:pt-20 sm:pb-10">
      <p className={eyebrowClass}>{d.home.eyebrow}</p>
      <h1 className="mt-4 text-[40px] leading-[1.05] sm:text-6xl">
        {d.history.title}
        <Dot className="ml-1 h-[0.2em] w-[0.2em] align-baseline" />
      </h1>
      <p className="mt-5 max-w-2xl text-lg leading-relaxed text-white/75 sm:text-xl">{d.history.lead}</p>
    </Container>
  );
  if (feed.phase !== "ready") {
    return (
      <>
        {header}
        <Container className="pb-20">{feed.phase === "loading" ? <Wait locale={locale} /> : <p className="text-white/80">{d.overall.error.title}</p>}</Container>
      </>
    );
  }
  const { data, now } = feed;
  const services = data.status.services;
  const incidents = data.incidents?.incidents ?? [];
  const byMonth = new Map<string, IncidentDoc[]>();
  for (const i of incidents) {
    const key = i.startedAt.slice(0, 7);
    byMonth.set(key, [...(byMonth.get(key) ?? []), i]);
  }
  const maint = data.maintenance?.maintenance ?? [];
  return (
    <>
      {header}
      <Container className="space-y-6 pb-20">
        {incidents.length === 0 ? (
          <p className={`${glassClass} p-6 text-white/85 sm:p-8`}>{d.history.none}</p>
        ) : (
          [...byMonth.entries()].map(([month, list]) => (
            <section key={month} className={`${glassClass} p-6 sm:p-8`} aria-labelledby={`m-${month}`}>
              <h2 id={`m-${month}`} className="text-2xl capitalize">
                {formatMonth(`${month}-15T12:00:00Z`, locale)}
              </h2>
              <div className="mt-5 space-y-3">
                {list.map((i) => (
                  <IncidentCard key={i.id} incident={i} services={services} dict={d} locale={locale} now={now} />
                ))}
              </div>
            </section>
          ))
        )}
        {maint.length > 0 && (
          <section className={`${glassClass} p-6 sm:p-8`} aria-labelledby="maint-h">
            <h2 id="maint-h" className="text-2xl">
              {d.history.maintenance}
            </h2>
            <div className="mt-5 space-y-3">
              {maint.map((m) => (
                <MaintenanceCard key={m.id} item={m} services={services} dict={d} locale={locale} />
              ))}
            </div>
          </section>
        )}
      </Container>
    </>
  );
}

export function IncidentDetail({ locale, id }: { locale: Locale; id: string }) {
  const d = getDict(locale);
  const feed = useStatus();
  const back = (
    <a href={pagePath(locale, "history")} className="inline-flex items-center gap-2 text-sm font-semibold text-[#AFC0FF] underline-offset-4 hover:underline">
      <ArrowRight className="rotate-180" />
      {d.incident.back}
    </a>
  );
  if (feed.phase === "loading") {
    return (
      <Container className="py-16">
        <Wait locale={locale} />
      </Container>
    );
  }
  const incident = feed.phase === "ready" ? feed.data.incidents?.incidents.find((i) => i.id === id) : undefined;
  if (feed.phase === "error" || !incident) {
    return (
      <Container className="py-16">
        {back}
        <h1 className="mt-6 text-4xl sm:text-5xl">{feed.phase === "error" ? d.overall.error.title : d.incident.notFound}</h1>
      </Container>
    );
  }
  const services = feed.data.status.services;
  const duration = incident.resolvedAt ? incident.durationSec : Math.max(0, Math.round((feed.now - Date.parse(incident.startedAt)) / 1000));
  const updates = [...incident.updates].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const names = incident.services.map((sid) => services.find((s) => s.id === sid)?.name[locale] ?? sid);
  return (
    <>
      <Container className="pt-14 pb-8 sm:pt-20">
        {back}
        <p className={`${eyebrowClass} mt-8`}>{incident.id}</p>
        <h1 className="mt-4 text-[34px] leading-[1.08] sm:text-5xl">{incident.title[locale]}</h1>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <IncidentStatusPill incident={incident} dict={d} />
          <StateBadge state={incident.peakImpact} label={`${d.incident.impact}: ${d.states[incident.peakImpact]}`} />
        </div>
      </Container>
      <Container className="space-y-6 pb-20">
        <section className={`${glassClass} grid gap-5 p-6 sm:grid-cols-3 sm:p-8`}>
          <div>
            <h2 className="text-xs font-semibold tracking-[0.12em] text-white/55 uppercase">{d.incident.started}</h2>
            <p className="mt-2 text-lg font-semibold tabular-nums">{formatDateTime(incident.startedAt, locale)}</p>
          </div>
          <div>
            <h2 className="text-xs font-semibold tracking-[0.12em] text-white/55 uppercase">{incident.resolvedAt ? d.incident.resolved : d.incident.ongoing}</h2>
            <p className="mt-2 text-lg font-semibold tabular-nums">{incident.resolvedAt ? formatDateTime(incident.resolvedAt, locale) : "—"}</p>
          </div>
          <div>
            <h2 className="text-xs font-semibold tracking-[0.12em] text-white/55 uppercase">{d.incident.duration}</h2>
            <p className="mt-2 text-lg font-semibold tabular-nums">{formatDuration(duration, d)}</p>
          </div>
          <div className="sm:col-span-3">
            <h2 className="text-xs font-semibold tracking-[0.12em] text-white/55 uppercase">{d.incident.affected}</h2>
            <p className="mt-2 text-lg">{names.join(", ")}</p>
          </div>
        </section>

        {(incident.cause || incident.resolution) && (
          <section className={`${glassClass} space-y-5 p-6 sm:p-8`}>
            {incident.cause && (
              <div>
                <h2 className="text-xl">{d.incident.cause}</h2>
                <p className="mt-2 leading-relaxed text-white/80">{incident.cause[locale]}</p>
              </div>
            )}
            {incident.resolution && (
              <div>
                <h2 className="text-xl">{d.incident.resolution}</h2>
                <p className="mt-2 leading-relaxed text-white/80">{incident.resolution[locale]}</p>
              </div>
            )}
          </section>
        )}

        {updates.length > 0 && (
          <section className={`${glassClass} p-6 sm:p-8`} aria-labelledby="upd">
            <h2 id="upd" className="text-2xl">
              {d.incident.updates}
            </h2>
            <ol className="mt-6 space-y-6 border-l border-white/15 pl-6">
              {updates.map((u) => (
                <li key={u.at + u.body.en} className="relative">
                  <span aria-hidden="true" className="absolute top-1.5 -left-[31px] h-2.5 w-2.5 rounded-full bg-brand ring-4 ring-[#06060b]" />
                  <p className="text-sm font-semibold">
                    {d.incident.statuses[u.status]}
                    <span className="ml-2 font-normal text-muted tabular-nums">
                      {formatDateTime(u.at, locale)} · {u.auto ? d.incident.automatic : d.incident.team}
                    </span>
                  </p>
                  <p className="mt-1 leading-relaxed text-white/80">{u.body[locale]}</p>
                </li>
              ))}
            </ol>
          </section>
        )}
      </Container>
    </>
  );
}
