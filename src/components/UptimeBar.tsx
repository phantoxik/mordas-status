import type { Dict } from "@/content/i18n";
import type { DayState } from "@/lib/status";
import { formatUptime } from "@/lib/format";

const DAY_COLOR: Record<DayState, string> = {
  ok: "bg-ok",
  degraded: "bg-warn",
  outage: "bg-down",
  maintenance: "bg-maint",
  none: "bg-white/12",
};

type Day = { date: string; state: DayState; uptime: number | null };

/** 90 dienų juosta. Dienos be pakankamai matavimų – pilkos (nepripildomos žalia). Dienos skaičiuojamos pagal UTC. */
export function UptimeBar({ days, dict, name }: { days: Day[]; dict: Dict; name: string }) {
  const count = (s: DayState) => days.filter((d) => d.state === s).length;
  const label = dict.service.bar90 + " → " + dict.service.barToday + ` (${name}): ${count("ok")} ${dict.service.dayOk}, ${count("degraded")} ${dict.service.dayDegraded}, ${count("outage")} ${dict.service.dayOutage}, ${count("maintenance")} ${dict.service.dayMaintenance}, ${count("none")} ${dict.service.noData}`;
  const text: Record<DayState, string> = {
    ok: dict.service.dayOk,
    degraded: dict.service.dayDegraded,
    outage: dict.service.dayOutage,
    maintenance: dict.service.dayMaintenance,
    none: dict.service.noData,
  };
  return (
    <div className="uptime-bar" role="img" aria-label={label}>
      {days.map((d) => (
        <span key={d.date} className={DAY_COLOR[d.state]} aria-hidden="true">
          <span className="uptime-tip rounded-lg bg-black/90 px-2.5 py-1.5 text-[12px] font-medium text-white ring-1 ring-white/15">
            {d.date} (UTC) · {d.uptime != null ? `${formatUptime(d.uptime)} · ` : ""}
            {text[d.state]}
          </span>
        </span>
      ))}
    </div>
  );
}
