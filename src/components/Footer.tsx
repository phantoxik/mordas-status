import type { Dict } from "@/content/i18n";
import { mordasLink, pagePath, site, type Locale } from "@/content/site";

export function Footer({ dict, locale }: { dict: Dict; locale: Locale }) {
  const link = "text-white/85 transition-colors hover:text-white";
  const heading = "text-xs font-semibold tracking-[0.12em] text-white/55 uppercase";
  const own = [
    { href: pagePath(locale, "home"), label: dict.nav.status },
    { href: pagePath(locale, "history"), label: dict.nav.history },
    { href: pagePath(locale, "methodology"), label: dict.nav.methodology },
    { href: pagePath(locale, "subscribe"), label: dict.nav.subscribe },
    { href: `${locale === "lt" ? "/lt" : ""}/feed.xml`, label: "RSS" },
  ];
  const eco = [
    { href: mordasLink(locale, "/"), label: "mordas.lt" },
    { href: mordasLink(locale, "/products/"), label: dict.nav.products },
    { href: mordasLink(locale, "/technology/"), label: dict.nav.technology },
    { href: mordasLink(locale, "/contact/"), label: dict.nav.contact },
  ];

  return (
    <footer className="on-dark bg-night text-night-muted">
      <div className="mx-auto max-w-6xl px-5 pt-12 pb-6 sm:px-8">
        <div className="grid grid-cols-2 gap-x-6 gap-y-9 md:grid-cols-[1.6fr_1fr_1fr_1fr]">
          <div className="col-span-2 md:col-span-1">
            <a href={pagePath(locale, "home")} aria-label={dict.nav.home} className="inline-block">
              <img src="/logo/mordas-zodinis-tamsiam.svg" alt="Mordas" width={359} height={80} className="h-7 w-auto" />
            </a>
            <p className="mt-4 max-w-xs text-sm leading-relaxed">{dict.footer.tagline}</p>
            <p className="mt-4 text-sm">
              <a href={`mailto:${site.email}`} className="font-semibold text-white underline-offset-4 hover:underline">
                {site.email}
              </a>
            </p>
          </div>

          <nav aria-labelledby="footer-own">
            <h2 id="footer-own" className={heading}>
              {dict.footer.pages}
            </h2>
            <ul className="mt-3 space-y-2 text-sm">
              {own.map((l) => (
                <li key={l.href}>
                  <a href={l.href} className={link}>
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-labelledby="footer-eco">
            <h2 id="footer-eco" className={heading}>
              {dict.footer.mordas}
            </h2>
            <ul className="mt-3 space-y-2 text-sm">
              {eco.map((l) => (
                <li key={l.href}>
                  <a href={l.href} className={link}>
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-labelledby="footer-legal">
            <h2 id="footer-legal" className={heading}>
              {dict.footer.legal}
            </h2>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <a href={pagePath(locale, "privacy")} className={link}>
                  {dict.privacy.title}
                </a>
              </li>
            </ul>
          </nav>
        </div>

        <section aria-label={site.legalName} className="mt-12 flex flex-col gap-3.5 overflow-hidden rounded-[18px] border border-white/[0.12] bg-white/[0.04] p-5 sm:px-6 sm:py-[22px]">
          <div className="flex items-center gap-3">
            <img src="/logo/mordas-simbolis.svg" alt="" width={40} height={40} className="h-10 w-10 shrink-0" />
            <p className="flex min-w-0 flex-col">
              <span className="text-[15.5px] font-bold text-white">{site.legalName}</span>
              <span className="mt-px text-[12.5px] text-white/65">{dict.footer.ownerRole}</span>
            </p>
          </div>
          <address className="flex flex-col gap-[3px] text-[13px] leading-normal not-italic tabular-nums">
            <span>
              {dict.footer.companyCode} {site.companyCode}
            </span>
            <span>
              {site.address.street}, {site.address.postalCode} {site.address.city}, {site.address.country}
            </span>
          </address>
        </section>

        <div className="mt-10 border-t border-white/10 pt-6 text-xs">
          <p>
            © {new Date().getFullYear()} {site.legalName}. {dict.footer.rights}
          </p>
        </div>
      </div>
    </footer>
  );
}
