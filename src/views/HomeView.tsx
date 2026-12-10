import { JsonLd } from "@/components/JsonLd";
import { StatusBoard } from "@/components/StatusBoard";
import { Container, Dot, eyebrowClass, glassClass, PrimaryLink } from "@/components/ui";
import { getDict } from "@/content/i18n";
import { pagePath, site, type Locale } from "@/content/site";

export function HomeView({ locale }: { locale: Locale }) {
  const d = getDict(locale);
  const rss = `${locale === "lt" ? "/lt" : ""}/feed.xml`;
  return (
    <>
      <JsonLd
        graph={[
          { "@type": "Organization", "@id": `${site.mordasUrl}/#org`, name: site.legalName, url: site.mordasUrl, email: site.email },
          { "@type": "WebSite", "@id": `${site.url}/#site`, url: site.url, name: site.name, inLanguage: d.htmlLang, publisher: { "@id": `${site.mordasUrl}/#org` } },
          { "@type": "WebPage", "@id": `${site.url}${pagePath(locale, "home")}`, url: `${site.url}${pagePath(locale, "home")}`, name: d.home.eyebrow, isPartOf: { "@id": `${site.url}/#site` }, inLanguage: d.htmlLang },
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
              {d.home.subscribeTitle}
            </h2>
            <p className="mt-3 text-white/75">{d.home.subscribeText}</p>
            <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm font-semibold text-[#AFC0FF]">
              <a href={rss} className="underline-offset-4 hover:underline">
                {d.home.rss}
              </a>
              <a href="/api/v1/status.json" className="underline-offset-4 hover:underline">
                {d.home.json}
              </a>
            </p>
          </div>
          <div className="shrink-0">
            <PrimaryLink href={pagePath(locale, "subscribe")}>{d.home.subscribeCta}</PrimaryLink>
          </div>
        </section>
      </Container>
    </>
  );
}
