import { JsonLd } from "@/components/JsonLd";
import { StatusBoard } from "@/components/StatusBoard";
import { ArrowUpRight, Container, Dot, eyebrowClass, glassClass, PrimaryLink } from "@/components/ui";
import { buildFaq } from "@/content/faq";
import { getDict } from "@/content/i18n";
import { pagePath, site, subscribeApi, type Locale } from "@/content/site";
import { registryGroups, registryServices } from "@/lib/registry";

export const ORG_ID = `${site.mordasUrl}/#organization`;
export const WEBSITE_ID = `${site.url}/#website`;

export function HomeView({ locale }: { locale: Locale }) {
  const d = getDict(locale);
  const faq = buildFaq(locale);
  const rss = `${locale === "lt" ? "/lt" : ""}/feed.xml`;
  const url = `${site.url}${pagePath(locale, "home")}`;
  return (
    <>
      <JsonLd
        graph={[
          { "@type": "Organization", "@id": ORG_ID, name: "MORDAS", legalName: site.legalName, url: site.mordasUrl, email: site.email, logo: `${site.mordasUrl}/logo/mordas-logo-512.png` },
          { "@type": "WebSite", "@id": WEBSITE_ID, url: site.url, name: site.name, inLanguage: d.htmlLang, publisher: { "@id": ORG_ID } },
          {
            "@type": "WebPage",
            "@id": `${url}#webpage`,
            url,
            name: d.meta.homeTitle,
            description: d.meta.homeDescription,
            isPartOf: { "@id": WEBSITE_ID },
            inLanguage: d.htmlLang,
            about: { "@id": ORG_ID },
            mainEntity: { "@id": `${url}#systems` },
          },
          {
            "@type": "ItemList",
            "@id": `${url}#systems`,
            name: d.home.systemsTitle,
            itemListElement: registryServices.map((s, i) => ({
              "@type": "ListItem",
              position: i + 1,
              item: { "@type": "WebSite", name: s.name[locale], description: s.description[locale], ...(s.publicUrl ? { url: s.publicUrl } : {}) },
            })),
          },
          { "@type": "FAQPage", "@id": `${url}#faq`, mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
        ]}
      />
      <Container className="pt-14 pb-8 sm:pt-20 sm:pb-10">
        <p className={eyebrowClass} data-reveal>
          {d.home.eyebrow}
        </p>
        <h1 className="mt-5 text-[44px] leading-[1.0] sm:text-7xl lg:text-[84px]" data-reveal style={{ ["--d" as string]: 1 }}>
          {d.home.title}
          <Dot className="ml-1 h-[0.2em] w-[0.2em] align-baseline" />
        </h1>
        <p className="mt-6 max-w-2xl text-lg leading-relaxed text-white/75 sm:text-xl" data-reveal style={{ ["--d" as string]: 2 }}>
          {d.home.lead}
        </p>
      </Container>

      <Container className="pb-20">
        <StatusBoard locale={locale} />

        <section aria-labelledby="sub-title" className={`${glassClass} mt-6 flex flex-col gap-6 p-6 sm:mt-8 sm:flex-row sm:items-center sm:justify-between sm:p-9`}>
          <div className="max-w-xl">
            <h2 id="sub-title" className="text-2xl sm:text-3xl">
              {subscribeApi ? d.home.subscribeTitle : d.home.followTitle}
            </h2>
            <p className="mt-3 text-white/75">{subscribeApi ? d.home.subscribeText : d.home.followText}</p>
            <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm font-semibold text-[#AFC0FF]">
              <a href={rss} className="underline-offset-4 hover:underline">
                {d.home.rss}
              </a>
              <a href="/api/v1/status.json" className="underline-offset-4 hover:underline">
                {d.home.json}
              </a>
              <a href={locale === "lt" ? "/lt/status.txt" : "/status.txt"} className="underline-offset-4 hover:underline">
                status.txt
              </a>
            </p>
          </div>
          <div className="shrink-0">
            <PrimaryLink href={pagePath(locale, "subscribe")}>{subscribeApi ? d.home.subscribeCta : d.home.followCta}</PrimaryLink>
          </div>
        </section>

        {/* Statinis turinys: matomas ir robotams, nevykdantiems JavaScript. Gyvos būsenos čia nėra – ji kraunama aukščiau. */}
        <section aria-labelledby="systems-title" className={`${glassClass} mt-6 p-6 sm:mt-8 sm:p-9`}>
          <h2 id="systems-title" className="text-2xl sm:text-3xl">
            {d.home.systemsTitle}
          </h2>
          <p className="mt-3 max-w-3xl text-white/75">{d.home.systemsIntro}</p>
          <div className="mt-6 grid gap-6 md:grid-cols-3">
            {registryGroups.map((g) => (
              <div key={g.id}>
                <h3 className="text-lg">{g.name[locale]}</h3>
                <ul className="mt-3 space-y-3">
                  {registryServices
                    .filter((s) => s.group === g.id)
                    .map((s) => (
                      <li key={s.id} className="text-[15px] leading-snug">
                        {s.publicUrl ? (
                          <a href={s.publicUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold underline-offset-4 hover:underline">
                            {s.name[locale]}
                            <ArrowUpRight className="opacity-60" />
                          </a>
                        ) : (
                          <span className="font-semibold">{s.name[locale]}</span>
                        )}
                        <span className="block text-white/70">{s.description[locale]}</span>
                        <span className="block text-[13px] text-muted">
                          {s.monitored ? `${d.home.monitoredEvery} ${Math.round((s.probe?.interval ?? 300) / 60)} ${d.home.minutes}` : d.home.notMonitoredYet}
                        </span>
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="faq-title" className={`${glassClass} mt-6 p-6 sm:mt-8 sm:p-9`}>
          <h2 id="faq-title" className="text-2xl sm:text-3xl">
            {d.home.faqTitle}
          </h2>
          <dl className="mt-6 space-y-6">
            {faq.map((f) => (
              <div key={f.q}>
                <dt className="text-lg font-bold">{f.q}</dt>
                <dd className="mt-2 max-w-3xl leading-relaxed text-white/80">{f.a}</dd>
              </div>
            ))}
          </dl>
        </section>
      </Container>
    </>
  );
}
