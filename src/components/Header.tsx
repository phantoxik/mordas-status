"use client";

import { usePathname } from "next/navigation";
import { useEffect, useId, useState } from "react";
import type { Dict } from "@/content/i18n";
import { localeNames, locales, mordasLink, pagePath, type Locale } from "@/content/site";
import { ArrowUpRight } from "./ui";

function norm(p: string) {
  return p.endsWith("/") ? p : `${p}/`;
}

function switchHref(pathname: string, to: Locale): string {
  const p = norm(pathname);
  const bare = p.startsWith("/lt/") ? p.slice(3) : p;
  return to === "lt" ? `/lt${bare}` : bare;
}

function LanguageSwitch({ dict, current, pathname, className = "" }: { dict: Dict; current: Locale; pathname: string; className?: string }) {
  return (
    <ul aria-label={dict.nav.language} className={`flex items-center rounded-full bg-[#06060b]/82 p-1 ring-1 ring-white/12 ${className}`}>
      {locales.map((l) => (
        <li key={l}>
          <a
            href={switchHref(pathname, l)}
            hrefLang={l}
            lang={l}
            aria-current={l === current ? "true" : undefined}
            aria-label={localeNames[l].long}
            className="flex h-9 min-w-10 items-center justify-center rounded-full px-2.5 text-[13px] font-bold text-muted transition-colors hover:text-ink aria-[current=true]:bg-brand aria-[current=true]:text-white"
          >
            {localeNames[l].short}
          </a>
        </li>
      ))}
    </ul>
  );
}

export function Header({ dict, locale }: { dict: Dict; locale: Locale }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname() ?? "/";
  const menuId = useId();

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const here = norm(pathname);
  const isHome = here === pagePath(locale, "home");
  const isHistory = here === pagePath(locale, "history") || here.startsWith(`${locale === "lt" ? "/lt" : ""}/incidents/`);
  const isMethod = here === pagePath(locale, "methodology");

  const own = [
    { href: pagePath(locale, "home"), label: dict.nav.status, current: isHome },
    { href: pagePath(locale, "history"), label: dict.nav.history, current: isHistory },
    { href: pagePath(locale, "methodology"), label: dict.nav.methodology, current: isMethod },
  ];
  const eco = [
    { href: mordasLink(locale, "/products/"), label: dict.nav.products },
    { href: mordasLink(locale, "/technology/"), label: dict.nav.technology },
    { href: mordasLink(locale, "/contact/"), label: dict.nav.contact },
  ];
  const linkCls = "inline-flex items-center gap-1 rounded-full px-3.5 py-2 text-[15px] font-medium text-ink transition-colors hover:bg-white/8 aria-[current=page]:text-[#AFC0FF]";

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-[#020204]/70 backdrop-blur-xl supports-[backdrop-filter]:bg-[#020204]/45">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 sm:h-20 sm:px-8">
        <a href={pagePath(locale, "home")} aria-label={dict.nav.home} className="-m-2 flex shrink-0 items-center gap-3 p-2">
          <img src="/logo/mordas-zodinis-tamsiam.svg" alt="Mordas" width={359} height={80} className="h-7 w-auto sm:h-8" />
          <span className="hidden border-l border-white/20 pl-3 text-[13px] font-semibold tracking-[0.18em] text-[#AFC0FF] uppercase sm:inline">Status</span>
        </a>

        <nav aria-label={dict.nav.main} className="hidden lg:block">
          <ul className="flex items-center gap-0.5">
            {own.map((l) => (
              <li key={l.href}>
                <a href={l.href} aria-current={l.current ? "page" : undefined} className={linkCls}>
                  {l.label}
                </a>
              </li>
            ))}
            <li aria-hidden="true" className="mx-1.5 h-5 w-px bg-white/15" />
            {eco.map((l) => (
              <li key={l.href}>
                <a href={l.href} className={linkCls}>
                  {l.label}
                  <ArrowUpRight className="opacity-50" />
                  <span className="sr-only"> ({dict.nav.external})</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center gap-2">
          <LanguageSwitch dict={dict} current={locale} pathname={pathname} className="hidden sm:flex" />
          <a
            href={pagePath(locale, "subscribe")}
            className="hidden min-h-10 items-center rounded-full bg-brand px-4 text-[14px] font-semibold text-white shadow-[0_0_30px_-6px_rgba(36,70,255,0.8)] transition-colors hover:bg-brand-hover xl:inline-flex"
          >
            {dict.nav.subscribe}
          </a>
          <button
            type="button"
            className="-mr-2 inline-flex h-11 w-11 items-center justify-center rounded-full text-ink hover:bg-white/8 lg:hidden"
            aria-expanded={open}
            aria-controls={menuId}
            aria-label={open ? dict.nav.menuClose : dict.nav.menuOpen}
            onClick={() => setOpen((v) => !v)}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round">
              {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
        </div>
      </div>

      <nav id={menuId} aria-label={dict.nav.main} hidden={!open} className="border-t border-line bg-[#020204] lg:hidden">
        <div className="mx-auto max-w-6xl px-5 py-3 sm:px-8">
          <ul>
            {[...own, { href: pagePath(locale, "subscribe"), label: dict.nav.subscribe, current: here === pagePath(locale, "subscribe") }].map((l) => (
              <li key={l.href}>
                <a href={l.href} aria-current={l.current ? "page" : undefined} className="block rounded-xl px-3 py-3.5 text-lg font-semibold text-ink hover:bg-white/8 aria-[current=page]:text-[#AFC0FF]">
                  {l.label}
                </a>
              </li>
            ))}
            {eco.map((l) => (
              <li key={l.href}>
                <a href={l.href} className="flex items-center gap-2 rounded-xl px-3 py-3.5 text-lg font-semibold text-ink hover:bg-white/8">
                  {l.label}
                  <ArrowUpRight className="opacity-50" />
                  <span className="sr-only"> ({dict.nav.external})</span>
                </a>
              </li>
            ))}
          </ul>
          <LanguageSwitch dict={dict} current={locale} pathname={pathname} className="mt-3 mb-2 inline-flex sm:hidden" />
        </div>
      </nav>
    </header>
  );
}
