/** Bendri duomenys. Rekvizitai – tie patys kaip mordas.lt (src/content/site.ts). */
export const site = {
  /** Šios svetainės adresas (produkcijoje). Keičiama per NEXT_PUBLIC_SITE_URL, pvz., kai peržiūrima vietoje. */
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "https://status.mordas.lt",
  mordasUrl: "https://mordas.lt",
  name: "MORDAS Status",
  legalName: "MB „Mordas“",
  email: "info@mordas.lt",
  companyCode: "308192737",
  address: { street: "Taikos g. 111-22", postalCode: "LT-05203", city: "Vilnius", country: "LT" },
} as const;

export const locales = ["en", "lt"] as const;
export type Locale = (typeof locales)[number];
export const localeNames: Record<Locale, { short: string; long: string }> = {
  en: { short: "EN", long: "English" },
  lt: { short: "LT", long: "Lietuvių" },
};

/** Viešo API ir prenumeratos adresai. Tušti – funkcija neįjungta (rodoma sąžininga žinutė, o ne klaidinanti forma). */
export const apiBase = process.env.NEXT_PUBLIC_STATUS_API_BASE ?? "";
export const subscribeApi = process.env.NEXT_PUBLIC_SUBSCRIBE_API ?? "";

export type PageKey = "home" | "history" | "subscribe" | "methodology" | "privacy";

const pageBase: Record<PageKey, string> = {
  home: "/",
  history: "/history/",
  subscribe: "/subscribe/",
  methodology: "/methodology/",
  privacy: "/privacy/",
};

export function pagePath(locale: Locale, key: PageKey): string {
  return `${locale === "lt" ? "/lt" : ""}${pageBase[key]}`;
}

export function incidentPath(locale: Locale, id: string): string {
  return `${locale === "lt" ? "/lt" : ""}/incidents/${id}/`;
}

export function altPaths(key: PageKey): Record<Locale, string> {
  return { en: pagePath("en", key), lt: pagePath("lt", key) };
}

/** Nuoroda į pagrindinę mordas.lt svetainę (ta pati kalba). */
export function mordasLink(locale: Locale, path: string): string {
  return `${site.mordasUrl}${locale === "lt" ? "/lt" : ""}${path}`;
}
