import type { Locale } from "@/content/site";
import type { Dict } from "@/content/i18n";

export function relativeAgo(iso: string | null, nowMs: number, locale: Locale, never: string): string {
  if (!iso) return never;
  const s = Math.max(0, Math.round((nowMs - Date.parse(iso)) / 1000));
  if (s < 45) return locale === "lt" ? "ką tik" : "just now";
  const m = Math.round(s / 60);
  if (m < 60) return locale === "lt" ? `prieš ${m} min.` : `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 48) return locale === "lt" ? `prieš ${h} val.` : `${h} h ago`;
  const d = Math.round(h / 24);
  return locale === "lt" ? `prieš ${d} d.` : `${d} d ago`;
}

export function formatDateTime(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === "lt" ? "lt-LT" : "en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
}

export function formatDate(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === "lt" ? "lt-LT" : "en-GB", { dateStyle: "medium" }).format(new Date(iso));
}

export function formatMonth(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === "lt" ? "lt-LT" : "en-GB", { month: "long", year: "numeric" }).format(new Date(iso));
}

export function formatDuration(sec: number, d: Dict): string {
  if (sec < 60) return `< 1 ${d.incident.minutes}`;
  const m = Math.round(sec / 60);
  if (m < 60) return `${m} ${d.incident.minutes}`;
  const h = Math.floor(m / 60);
  const rm = m % 60;
  if (h < 48) return rm ? `${h} ${d.incident.hours} ${rm} ${d.incident.minutes}` : `${h} ${d.incident.hours}`;
  return `${Math.round(h / 24)} ${d.incident.days}`;
}

/** 99.982 -> "99.98 %". Niekada neapvalina aukštyn iki 100, jei buvo sutrikimų. */
export function formatUptime(v: number): string {
  const floored = Math.floor(v * 100) / 100;
  return `${floored.toFixed(floored >= 99.995 ? 1 : 2)}%`;
}
