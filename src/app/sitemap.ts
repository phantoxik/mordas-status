import type { MetadataRoute } from "next";
import { incidentPath, locales, pagePath, site, type PageKey } from "@/content/site";
import { incidentIds } from "@/lib/pages";

export const dynamic = "force-static";

const KEYS: PageKey[] = ["home", "history", "subscribe", "methodology", "privacy"];

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const pages = KEYS.flatMap((key) =>
    locales.map((l) => ({
      url: `${site.url}${pagePath(l, key)}`,
      lastModified: now,
      changeFrequency: key === "home" ? ("hourly" as const) : ("monthly" as const),
      priority: key === "home" ? 1 : 0.5,
      alternates: { languages: Object.fromEntries(locales.map((x) => [x, `${site.url}${pagePath(x, key)}`])) },
    })),
  );
  const incidents = incidentIds().flatMap((id) =>
    locales.map((l) => ({ url: `${site.url}${incidentPath(l, id)}`, lastModified: now, changeFrequency: "never" as const, priority: 0.4 })),
  );
  return [...pages, ...incidents];
}
