import { buildFaq } from "@/content/faq";
import { getDict } from "@/content/i18n";
import { pagePath, site, type Locale } from "@/content/site";
import { checkMinutes, registryServices } from "@/lib/registry";

/**
 * llms.txt – paprastas tekstinis aprašymas AI asistentams (https://llmstxt.org).
 * Generuojamas iš to paties registro ir žodynų kaip svetainė, todėl faktai sutampa.
 * Gyvos būsenos čia NĖRA: ji keičiasi kas minutę, todėl nurodoma, kur ją gauti ir kaip tikrinti šviežumą.
 */
const abs = (p: string) => `${site.url}${p}`;

function block(locale: Locale, full: boolean): string[] {
  const d = getDict(locale);
  const lt = locale === "lt";
  const L: string[] = [];
  const h = lt
    ? { live: "Kaip gauti dabartinę būseną (svarbu)", sys: "Sistemos", states: "Būsenos", pages: "Puslapiai", faq: "Dažni klausimai", op: "Operatorius" }
    : { live: "How to get the current status (important)", sys: "Systems", states: "Statuses", pages: "Pages", faq: "FAQ", op: "Operator" };

  L.push(`## ${h.live}`, "");
  L.push(
    lt
      ? "Gyva būsena keičiasi kas kelias minutes ir nėra šio failo ar statinio HTML dalis. Gaukite ją iš:"
      : "The live status changes every few minutes and is not part of this file or of the static HTML. Get it from:",
  );
  L.push(`- ${abs("/api/v1/status.json")} – JSON (${lt ? "būsena, paslaugos, veikimas per 90 d." : "status, services, 90-day uptime"})`);
  L.push(`- ${abs(lt ? "/lt/status.txt" : "/status.txt")} – ${lt ? "paprastas tekstas" : "plain text"}`);
  L.push(`- ${abs(lt ? "/lt/feed.xml" : "/feed.xml")} – RSS (${lt ? "sutrikimai ir planuojami darbai" : "incidents and maintenance"})`);
  L.push(`- ${abs("/api/v1/incidents.json")}, ${abs("/api/v1/history.json")}, ${abs("/api/v1/maintenance.json")}`);
  L.push(
    lt
      ? "Visada patikrinkite `generatedAt` (status.txt – „Sugeneruota“). Duomenys galioja 15 min.; jei jie senesni, laikykite būseną NEŽINOMA, o ne „veikia“."
      : "Always check `generatedAt` (in status.txt: “Generated”). The data is valid for 15 minutes; if it is older, treat the status as UNKNOWN, not as working.",
    "",
  );
  L.push(
    lt
      ? "„Veikia“ reiškia, kad viešas adresas atsakė teisingai ir pakankamai greitai; gilesnės funkcijos (prisijungimas, AI atsakymai) kol kas nematuojamos."
      : "“Operational” means the public address responded correctly and fast enough; deeper functions (sign-in, AI answers) are not measured yet.",
    "",
  );

  L.push(`## ${h.sys}`, "");
  for (const s of registryServices) {
    const mon = s.monitored ? (lt ? `stebima maždaug kas ${Math.round((s.probe?.interval ?? 300) / 60)} min.` : `monitored about every ${Math.round((s.probe?.interval ?? 300) / 60)} minutes`) : lt ? "dar nestebima" : "not monitored yet";
    L.push(`- ${s.publicUrl ? `[${s.name[locale]}](${s.publicUrl})` : s.name[locale]} – ${s.description[locale]} (${mon})`);
  }
  L.push("");

  L.push(`## ${h.states}`, "");
  for (const k of ["operational", "degraded", "partial_outage", "major_outage", "maintenance", "unknown", "not_monitored"] as const) {
    L.push(`- ${d.states[k]}: ${d.stateHelp[k]}`);
  }
  L.push("");

  L.push(`## ${h.pages}`, "");
  L.push(`- [${d.nav.status}](${abs(pagePath(locale, "home"))})`);
  L.push(`- [${d.nav.history}](${abs(pagePath(locale, "history"))})`);
  L.push(`- [${d.nav.methodology}](${abs(pagePath(locale, "methodology"))})`);
  L.push(`- [${d.nav.subscribe}](${abs(pagePath(locale, "subscribe"))})`);
  L.push(`- [${d.privacy.title}](${abs(pagePath(locale, "privacy"))})`, "");

  if (full) {
    L.push(`## ${d.methodology.title}`, "");
    for (const s of d.methodology.sections) L.push(`### ${s.h}`, "", s.p, "");
    L.push(`## ${h.faq}`, "");
    for (const f of buildFaq(locale)) L.push(`### ${f.q}`, "", f.a, "");
  }
  L.push(`## ${h.op}`, "", `${site.legalName}, ${site.address.street}, ${site.address.postalCode} ${site.address.city}, ${site.address.country}. ${lt ? "Įmonės kodas" : "Company code"}: ${site.companyCode}. ${site.email}. ${site.mordasUrl}/`, "");
  return L;
}

export function buildLlms(full: boolean): string {
  const L: string[] = [];
  L.push("# MORDAS Status", "");
  L.push(
    "> MORDAS Status is the public page that shows whether MORDAS websites and applications (mordas.lt, ACTNORTH, SavivaldaPro, MORDAS Lab) are working, based on automated checks made from outside the monitored systems.",
    "> MORDAS Status – vieša svetainė, rodanti, ar veikia MORDAS svetainės ir programos (mordas.lt, ACTNORTH, SavivaldaPro, MORDAS Lab) pagal automatines patikras iš už stebimų sistemų ribų.",
    "",
  );
  L.push(`Languages / Kalbos: en (${abs("/")}), lt (${abs("/lt/")}). Check interval: about every ${checkMinutes} minutes.`, "");
  L.push("# English", "", ...block("en", full), "# Lietuviškai", "", ...block("lt", full));
  return L.join("\n");
}
