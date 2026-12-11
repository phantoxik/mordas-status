import { JsonLd } from "@/components/JsonLd";
import { Container, Dot, eyebrowClass, glassClass } from "@/components/ui";
import { SubscribeForm } from "@/components/SubscribeForm";
import { TokenAction } from "@/components/TokenAction";
import { getDict } from "@/content/i18n";
import { pagePath, site, type Locale, type PageKey } from "@/content/site";

/** Duonos trupiniai (BreadcrumbList) vidiniams puslapiams: Status > Puslapis. */
function Crumbs({ locale, page, name }: { locale: Locale; page: PageKey; name: string }) {
  const d = getDict(locale);
  return (
    <JsonLd
      graph={[
        {
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: d.nav.status, item: `${site.url}${pagePath(locale, "home")}` },
            { "@type": "ListItem", position: 2, name, item: `${site.url}${pagePath(locale, page)}` },
          ],
        },
      ]}
    />
  );
}

function Head({ eyebrow, title, lead }: { eyebrow?: string; title: string; lead?: string }) {
  return (
    <Container className="pt-14 pb-8 sm:pt-20 sm:pb-10">
      {eyebrow && (
        <p className={eyebrowClass} data-reveal>
          {eyebrow}
        </p>
      )}
      <h1 className="mt-4 text-[40px] leading-[1.05] sm:text-6xl" data-reveal style={{ ["--d" as string]: 1 }}>
        {title}
        <Dot className="ml-1 h-[0.2em] w-[0.2em] align-baseline" />
      </h1>
      {lead && (
        <p className="mt-5 max-w-2xl text-lg leading-relaxed text-white/75 sm:text-xl" data-reveal style={{ ["--d" as string]: 2 }}>
          {lead}
        </p>
      )}
    </Container>
  );
}

export function SubscribeView({ locale }: { locale: Locale }) {
  const d = getDict(locale);
  return (
    <>
      <Crumbs locale={locale} page="subscribe" name={d.subscribe.title} />
      <Head eyebrow={d.home.eyebrow} title={d.subscribe.title} lead={d.subscribe.lead} />
      <Container className="pb-20">
        <div className={`${glassClass} max-w-2xl p-6 sm:p-9`}>
          <SubscribeForm locale={locale} />
        </div>
      </Container>
    </>
  );
}

export function TokenView({ locale, kind }: { locale: Locale; kind: "confirm" | "unsubscribe" }) {
  const d = getDict(locale);
  return (
    <>
      <Head title={kind === "confirm" ? d.subscribe.confirmTitle : d.subscribe.unsubTitle} />
      <Container className="pb-20">
        <div className={`${glassClass} max-w-2xl p-6 sm:p-9`}>
          <TokenAction locale={locale} kind={kind} />
        </div>
      </Container>
    </>
  );
}

function Sections({ items }: { items: { h: string; p: string }[] }) {
  return (
    <div className="space-y-4">
      {items.map((s) => (
        <section key={s.h} className={`${glassClass} p-6 sm:p-8`}>
          <h2 className="text-xl sm:text-2xl">{s.h}</h2>
          <p className="mt-3 max-w-3xl leading-relaxed text-white/80">{s.p}</p>
        </section>
      ))}
    </div>
  );
}

export function MethodologyView({ locale }: { locale: Locale }) {
  const d = getDict(locale);
  return (
    <>
      <Crumbs locale={locale} page="methodology" name={d.methodology.title} />
      <Head eyebrow={d.home.eyebrow} title={d.methodology.title} lead={d.methodology.lead} />
      <Container className="pb-20">
        <Sections items={d.methodology.sections} />
      </Container>
    </>
  );
}

export function PrivacyView({ locale }: { locale: Locale }) {
  const d = getDict(locale);
  return (
    <>
      <Crumbs locale={locale} page="privacy" name={d.privacy.title} />
      <Head title={d.privacy.title} lead={d.privacy.lead} />
      <Container className="pb-20">
        <Sections items={d.privacy.sections} />
        <p className="mt-6 text-sm text-muted">
          {d.privacy.controller}: {site.legalName}, {site.companyCode}, {site.address.street}, {site.address.postalCode} {site.address.city} ·{" "}
          <a href={`mailto:${site.email}`} className="font-semibold text-[#AFC0FF] underline underline-offset-4">
            {site.email}
          </a>
        </p>
        <p className="mt-2 text-xs text-muted">{d.privacy.draft}</p>
      </Container>
    </>
  );
}
