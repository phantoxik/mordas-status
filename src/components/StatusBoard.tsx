"use client";

import { getDict } from "@/content/i18n";
import { pagePath, type Locale } from "@/content/site";
import { formatDate, formatUptime, relativeAgo } from "@/lib/format";
import { effective, FRAME_COLOR, overallTone, STATE_TONE, type HistoryDoc, type ServiceDoc, type State } from "@/lib/status";
import { useStatus } from "@/lib/use-status";
import { IncidentCard, MaintenanceCard } from "./Incidents";
import { StateBadge } from "./StateBadge";
import { UptimeBar } from "./UptimeBar";
import { ArrowRight, glassClass } from "./ui";

const DAY = 86400000;

function OverallBanner({ locale, overallKey, updatedAt, now, simulated }: { locale: Locale; overallKey: string; updatedAt: string | null; now: number; simulated?: boolean }) {
  const dict = getDict(locale);
  const text = dict.overall[overallKey as keyof typeof dict.overall] ?? dict.overall.error;
  const tone = overallTone(overallKey);
  const t = STATE_TONE[tone];
  const color = FRAME_COLOR[overallKey] ?? "#ffffff";
  const live = overallKey === "operational";
  const rel = updatedAt ? relativeAgo(updatedAt, now, locale, dict.service.never) : "";
  return (
    <div className="glow-frame rounded-[28px] bg-black/45 p-6 backdrop-blur-sm sm:p-9" style={{ ["--frame-color" as string]: color }} aria-live="polite">
      {simulated && (
        <p className="mb-4 rounded-xl bg-down/15 px-4 py-2 text-sm font-bold text-down ring-1 ring-down/40">SIMULATED DATA – NOT REAL. For testing only.</p>
      )}
      <div className="flex items-start gap-4 sm:items-center sm:gap-5">
        <span aria-hidden="true" className={`relative mt-1.5 h-4 w-4 shrink-0 rounded-full sm:mt-0 sm:h-5 sm:w-5 ${t.dot} ${live ? "state-pulse" : ""}`} />
        <div>
          <h2 className={`text-[28px] leading-tight sm:text-4xl ${t.text}`}>{text.title}</h2>
          <p className="mt-2 max-w-2xl text-base leading-relaxed text-white/75 sm:text-lg">{text.text}</p>
        </div>
      </div>
      <p className="mt-5 text-[13px] text-muted">
        {updatedAt ? `${dict.home.lastUpdated}: ${rel}${rel.endsWith(".") ? "" : "."} ` : ""}
        {dict.home.refreshing}
      </p>
    </div>
  );
}

function ServiceRow({ service, state, history, locale, now }: { service: ServiceDoc; state: State; history: HistoryDoc["services"][string] | undefined; locale: Locale; now: number }) {
  const dict = getDict(locale);
  const monitored = state !== "not_monitored";
  // „matuojama nuo“ – tik jei pradžioje trūksta duomenų; kitu atveju, jei yra tarpų, rodoma „X/90 d. duomenų“
  const leadingGap = history?.days[0]?.state === "none";
  const uptimeNote =
    service.coveredDays >= 90
      ? ""
      : leadingGap && service.uptimeSince
        ? ` · ${dict.service.uptimeSince} ${formatDate(service.uptimeSince, locale)}`
        : ` · ${service.coveredDays}/90 ${dict.service.daysOfData}`;
  const uptimeText = service.uptime90 == null ? dict.service.uptimeNone : `${formatUptime(service.uptime90)}${uptimeNote}`;
  return (
    <li className="py-5 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h3 className="text-lg leading-snug">
            {service.url ? (
              <a href={service.url} target="_blank" rel="noopener noreferrer" className="underline-offset-4 hover:underline">
                {service.name[locale]}
                <span className="sr-only"> ({dict.service.visit})</span>
              </a>
            ) : (
              service.name[locale]
            )}
          </h3>
          <p className="mt-0.5 text-sm text-muted">{service.description[locale]}</p>
        </div>
        <StateBadge state={state} label={dict.states[state]} />
      </div>
      {monitored && history ? (
        <div className="mt-4">
          <UptimeBar days={history.days} dict={dict} name={service.name[locale]} />
          <div className="mt-2 flex items-center justify-between gap-3 text-xs text-muted">
            <span>{dict.service.bar90}</span>
            <span className="text-center font-semibold text-white/80 tabular-nums">
              {dict.service.uptime90}: {uptimeText}
            </span>
            <span>{dict.service.barToday}</span>
          </div>
          <p className="mt-2 text-xs text-muted tabular-nums">
            {dict.service.lastChecked}: {relativeAgo(service.lastCheckedAt, now, locale, dict.service.never)}
            {service.latencyMs != null && state !== "unknown" && ` · ${dict.service.response}: ${service.latencyMs} ms`}
          </p>
        </div>
      ) : (
        <p className="mt-3 text-sm text-muted">{dict.stateHelp[state]}</p>
      )}
    </li>
  );
}

export function StatusBoard({ locale }: { locale: Locale }) {
  const dict = getDict(locale);
  const feed = useStatus();

  if (feed.phase === "loading") {
    return (
      <div className="space-y-6" aria-busy="true">
        <OverallBanner locale={locale} overallKey="loading" updatedAt={null} now={0} />
        <noscript>
          <p className="rounded-2xl bg-white/[0.06] p-5 text-white/85">
            {locale === "lt"
              ? "Gyvai būsenai rodyti reikia JavaScript. Be jo naudokite RSS kanalą arba /api/v1/status.json."
              : "Live status needs JavaScript. Without it, use the RSS feed or /api/v1/status.json."}
          </p>
        </noscript>
      </div>
    );
  }
  if (feed.phase === "error") {
    return (
      <div className="space-y-6">
        <OverallBanner locale={locale} overallKey="error" updatedAt={null} now={feed.now} />
      </div>
    );
  }

  const { data, now } = feed;
  const eff = effective(data.status, now);
  const overallKey = eff.overallKey;
  const services = data.status.services;
  const incidents = data.incidents?.incidents ?? [];
  const active = incidents.filter((i) => i.resolvedAt == null);
  const past = incidents.filter((i) => i.resolvedAt != null && now - Date.parse(i.resolvedAt) <= 7 * DAY);
  const maint = (data.maintenance?.maintenance ?? []).filter((m) => m.status === "scheduled" || m.status === "in_progress");
  const history = data.history?.services ?? {};

  return (
    <div className="space-y-6 sm:space-y-8">
      <OverallBanner locale={locale} overallKey={overallKey} updatedAt={data.status.generatedAt} now={now} simulated={data.status.simulated} />

      {feed.fetchError && (
        <p role="status" className="rounded-2xl bg-white/[0.06] px-5 py-3 text-sm text-white/85">
          {locale === "lt" ? "Nepavyko atnaujinti duomenų. Rodomi paskutiniai gauti duomenys; jei jie pasens, sistemos bus rodomos kaip „Nežinoma“." : "Could not refresh the data. Showing the last data received; if it gets too old, systems will be shown as Unknown."}
        </p>
      )}

      {data.status.notMonitoredCount > 0 && (
        <p className="px-1 text-sm text-muted">
          {data.status.notMonitoredCount} {dict.home.notMonitoredNote}
        </p>
      )}

      {active.length > 0 && (
        <section aria-labelledby="active-title" className={`${glassClass} p-6 sm:p-8`}>
          <h2 id="active-title" className="text-2xl sm:text-3xl">
            {dict.home.activeIncidents}
          </h2>
          <div className="mt-5 space-y-3">
            {active.map((i) => (
              <IncidentCard key={i.id} incident={i} services={services} dict={dict} locale={locale} now={now} />
            ))}
          </div>
        </section>
      )}

      {maint.length > 0 && (
        <section aria-labelledby="maint-title" className={`${glassClass} p-6 sm:p-8`}>
          <h2 id="maint-title" className="text-2xl sm:text-3xl">
            {dict.home.maintenance}
          </h2>
          <div className="mt-5 space-y-3">
            {maint.map((m) => (
              <MaintenanceCard key={m.id} item={m} services={services} dict={dict} locale={locale} />
            ))}
          </div>
        </section>
      )}

      {data.status.groups.map((g) => {
        const list = g.services.map((id) => services.find((s) => s.id === id)).filter((s): s is ServiceDoc => Boolean(s));
        if (list.length === 0) return null;
        return (
          <section key={g.id} aria-labelledby={`g-${g.id}`} className={`${glassClass} p-6 sm:p-8`}>
            <h2 id={`g-${g.id}`} className="text-2xl sm:text-3xl">
              {g.name[locale]}
            </h2>
            <ul className="mt-6 divide-y divide-white/10">
              {list.map((s) => (
                <ServiceRow key={s.id} service={s} state={eff.services[s.id] ?? s.state} history={history[s.id]} locale={locale} now={now} />
              ))}
            </ul>
          </section>
        );
      })}

      <section aria-labelledby="past-title" className={`${glassClass} p-6 sm:p-8`}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="past-title" className="text-2xl sm:text-3xl">
              {dict.home.pastIncidents}
            </h2>
            <p className="mt-1 text-sm text-muted">{dict.home.pastIntro}</p>
          </div>
          <a href={pagePath(locale, "history")} className="inline-flex items-center gap-2 text-sm font-semibold text-[#AFC0FF] underline-offset-4 hover:underline">
            {dict.home.allHistory}
            <ArrowRight />
          </a>
        </div>
        <div className="mt-5 space-y-3">
          {past.length === 0 ? (
            <p className="text-white/75">{dict.home.noPast}</p>
          ) : (
            past.map((i) => <IncidentCard key={i.id} incident={i} services={services} dict={dict} locale={locale} now={now} />)
          )}
        </div>
      </section>
    </div>
  );
}
