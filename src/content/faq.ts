import { checkMinutes, monitoredServices, notMonitoredServices } from "@/lib/registry";
import { subscribeApi, type Locale } from "./site";

export type Faq = { q: string; a: string };

const list = (names: string[], locale: Locale) => (names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} ${locale === "lt" ? "ir" : "and"} ${names[names.length - 1]}`);

/**
 * DUK: tekstas matomas puslapyje ir tas pats keliamas į FAQPage JSON-LD bei llms.txt.
 * Sąrašai ir teiginiai kuriami iš registro bei konfigūracijos build metu, todėl neprieštarauja tikrovei
 * (pvz., el. pašto prenumerata minima kaip veikianti tik jei sukonfigūruota).
 * Gyvos būsenos čia NIEKADA neįrašome – ji keičiasi kas minutę ir nėra statinio turinio dalis.
 */
export function buildFaq(locale: Locale): Faq[] {
  const lt = locale === "lt";
  const mon = list(monitoredServices.map((s) => s.name[locale]), locale);
  const notMon = list(notMonitoredServices.map((s) => s.name[locale]), locale);
  const minutes = checkMinutes;
  if (lt) {
    return [
      { q: "Kas yra MORDAS Status?", a: "MORDAS Status – vieša svetainė, rodanti, ar veikia MORDAS svetainės ir programos. Ji sudaryta iš automatinių patikrų, atliekamų iš už stebimų sistemų ribų, o ne iš rankiniu būdu įvedamų pranešimų." },
      { q: "Ar ACTNORTH, SavivaldaPro arba mordas.lt dabar neveikia?", a: "Žiūrėkite būsenos juostą puslapio viršuje: ji įkeliama gyvai ir atsinaujina kas minutę. Ta pati informacija programoms pateikiama adresu /api/v1/status.json, o paprastu tekstu – /status.txt. Abiejuose nurodytas sugeneravimo laikas; jei jis senesnis nei 15 minučių, duomenys pasenę ir būseną reikia laikyti nežinoma." },
      { q: "Kurios sistemos stebimos?", a: `Šiuo metu stebimos: ${mon}. ${notMonitored(notMon, true)}` },
      { q: "Kaip dažnai sistemos tikrinamos?", a: `Maždaug kas ${minutes} min. Nepavykusi patikra iškart kartojama. Sutrikimui patvirtinti reikia dviejų nepavykusių ciklų iš eilės, o atsigavimui – dviejų sėkmingų.` },
      { q: "Ką reiškia būsenos?", a: "Veikia – atsako įprastai. Sulėtėjęs veikimas – pasiekiama, bet nuolat lėta. Dalinis sutrikimas – dalis patikrų nepavyksta. Didelis sutrikimas – nepasiekiama. Techninė priežiūra – vyksta planuotas langas. Nežinoma – nėra naujų matavimų. Nestebima – sistema dar neprijungta prie stebėsenos." },
      { q: "Ar „Veikia“ reiškia, kad veikia visos funkcijos?", a: "Ne. Tai reiškia, kad viešas adresas atsakė teisingai ir pakankamai greitai. Gilesnės funkcijos, pavyzdžiui, prisijungimas ar AI atsakymai, kol kas nematuojamos." },
      { q: "Kaip gauti pranešimus apie sutrikimus?", a: subscribeApi ? "Nemokamai prenumeruokite el. paštu puslapyje „Prenumeruoti“; registracijos nereikia, o kiekviename laiške yra atsisakymo nuoroda." : "El. pašto pranešimai dar neatidaryti. Kol kas sekite RSS kanalą (/lt/feed.xml) arba skaitykite JSON API." },
      { q: "Ar yra API?", a: "Taip. Nemokamas, tik skaitymo JSON be rakto: /api/v1/status.json, /api/v1/history.json, /api/v1/incidents.json ir /api/v1/maintenance.json." },
    ];
  }
  return [
    { q: "What is MORDAS Status?", a: "MORDAS Status is the public page that shows whether MORDAS websites and applications are working. It is built from automated checks made from outside the monitored systems, not from manual updates." },
    { q: "Is ACTNORTH, SavivaldaPro or mordas.lt down right now?", a: "Look at the status banner at the top of this page: it is loaded live and refreshes every minute. The same information is available for programs at /api/v1/status.json and as plain text at /status.txt. Both state when they were generated; if that time is older than 15 minutes, the data is outdated and the status must be treated as unknown." },
    { q: "Which systems are monitored?", a: `Currently monitored: ${mon}. ${notMonitored(notMon, false)}` },
    { q: "How often are systems checked?", a: `About every ${minutes} minutes. A failed check is retried at once. Two failed rounds in a row confirm a problem, and two successful rounds in a row confirm recovery.` },
    { q: "What do the statuses mean?", a: "Operational: responding normally. Degraded Performance: reachable but consistently slow. Partial Outage: some checks fail. Major Outage: not reachable. Under Maintenance: a planned window is in progress. Unknown: no recent measurement. Not Monitored: not connected to monitoring yet." },
    { q: "Does Operational mean every feature works?", a: "No. It means the public address responded correctly and fast enough. Deeper functions such as sign-in or AI answers are not measured yet." },
    { q: "How can I get notified about disruptions?", a: subscribeApi ? "Subscribe by email for free on the Subscribe page; no account is needed and every email has an unsubscribe link." : "Email notices are not open yet. Meanwhile follow the RSS feed (/feed.xml) or read the JSON API." },
    { q: "Is there an API?", a: "Yes. It is free, read-only JSON with no key: /api/v1/status.json, /api/v1/history.json, /api/v1/incidents.json and /api/v1/maintenance.json." },
  ];
}

function notMonitored(names: string, lt: boolean): string {
  if (!names) return "";
  return lt ? `Šios sistemos dar neprijungtos prie stebėsenos ir rodomos kaip „Nestebima“: ${names}.` : `These are not connected to monitoring yet and are shown as Not Monitored: ${names}.`;
}
