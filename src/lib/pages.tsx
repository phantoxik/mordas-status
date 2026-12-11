import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Metadata } from "next";
import { getDict } from "@/content/i18n";
import { altPaths, incidentPath, locales, pagePath, site, type Locale, type PageKey } from "@/content/site";

const TITLES: Record<PageKey, (d: ReturnType<typeof getDict>) => { title: string; description: string }> = {
  home: (d) => ({ title: d.meta.homeTitle, description: d.meta.homeDescription }),
  history: (d) => ({ title: `${d.history.title} – ${site.name}`, description: d.history.lead }),
  subscribe: (d) => ({ title: `${d.subscribe.title} – ${site.name}`, description: d.subscribe.lead }),
  methodology: (d) => ({ title: `${d.methodology.title} – ${site.name}`, description: d.methodology.lead }),
  privacy: (d) => ({ title: `${d.privacy.title} – ${site.name}`, description: d.privacy.lead }),
};

export function pageMetadata(locale: Locale, key: PageKey): Metadata {
  const d = getDict(locale);
  const { title, description } = TITLES[key](d);
  const alt = altPaths(key);
  return {
    title: { absolute: title },
    description,
    alternates: {
      canonical: `${site.url}${pagePath(locale, key)}`,
      languages: { en: `${site.url}${alt.en}`, lt: `${site.url}${alt.lt}`, "x-default": `${site.url}${alt.en}` },
      types: {
        "application/rss+xml": `${site.url}${locale === "lt" ? "/lt" : ""}/feed.xml`,
        ...(key === "home" ? { "application/json": `${site.url}/api/v1/status.json`, "text/plain": `${site.url}${locale === "lt" ? "/lt" : ""}/status.txt` } : {}),
      },
    },
    openGraph: { type: "website", url: `${site.url}${pagePath(locale, key)}`, siteName: "MORDAS", locale: d.ogLocale, title, description, images: [{ url: "/og.png", width: 1200, height: 630, alt: "MORDAS Status" }] },
    twitter: { card: "summary_large_image", title, description, images: ["/og.png"] },
  };
}

export function incidentMetadata(locale: Locale, id: string): Metadata {
  const d = getDict(locale);
  const title = `${id} – ${site.name}`;
  return {
    title: { absolute: title },
    description: d.history.lead,
    alternates: { canonical: `${site.url}${incidentPath(locale, id)}`, languages: { en: `${site.url}${incidentPath("en", id)}`, lt: `${site.url}${incidentPath("lt", id)}` } },
    robots: { index: id !== PLACEHOLDER_ID, follow: true },
  };
}

/** Incidentų id statiniam eksportui: skaitoma iš sugeneruoto viešo API (npm run publish-data). Jei incidentų nėra – tuščias sąrašas. */
export function incidentIds(): string[] {
  try {
    const raw = readFileSync(join(process.cwd(), "public", "api", "v1", "incidents.json"), "utf8");
    return (JSON.parse(raw).incidents as { id: string }[]).map((i) => i.id);
  } catch {
    return [];
  }
}

/** Statinis eksportas reikalauja bent vieno puslapio, todėl be incidentų generuojama neindeksuojama vietos žymė „none“. */
export function incidentStaticParams(): { id: string }[] {
  const ids = incidentIds();
  return (ids.length ? ids : [PLACEHOLDER_ID]).map((id) => ({ id }));
}

export const PLACEHOLDER_ID = "none";
export const allLocales = locales;
