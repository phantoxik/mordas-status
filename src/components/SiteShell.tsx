import type { ReactNode } from "react";
import "@/app/globals.css";
import { getDict } from "@/content/i18n";
import type { Locale } from "@/content/site";
import { Footer } from "./Footer";
import { Header } from "./Header";
import { RevealObserver } from "./RevealObserver";
import { SiteSky } from "./SiteSky";

export function SiteShell({ locale, fontClass, children }: { locale: Locale; fontClass: string; children: ReactNode }) {
  const dict = getDict(locale);
  return (
    <html lang={dict.htmlLang} className={fontClass}>
      <body className="flex min-h-dvh flex-col">
        <SiteSky />
        <a href="#turinys" className="sr-only z-50 rounded-full bg-white px-5 py-3 font-semibold text-[#0b0c10] focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
          {dict.nav.skip}
        </a>
        <Header dict={dict} locale={locale} />
        <main id="turinys" className="flex-1">
          {children}
        </main>
        <Footer dict={dict} locale={locale} />
        <RevealObserver />
      </body>
    </html>
  );
}
