"use client";

import { useEffect, useState } from "react";
import { getDict } from "@/content/i18n";
import { pagePath, type Locale } from "@/content/site";
import { IncidentDetail } from "@/views/IncidentViews";
import { Container } from "./ui";

/**
 * 404 turinys. Jei adresas atrodo kaip incidento puslapis, kurio statiniame eksporte dar nėra (incidentas sukurtas
 * po paskutinio build), jis atvaizduojamas iš gyvo API – gilios nuorodos nenulūžta tarp perpublikavimų.
 */
export function NotFoundBody() {
  const [state, setState] = useState<{ locale: Locale; incidentId: string | null } | null>(null);
  useEffect(() => {
    const p = window.location.pathname;
    const locale: Locale = p.startsWith("/lt/") ? "lt" : "en";
    const m = p.match(/\/incidents\/([A-Za-z0-9-]+)\/?$/);
    setState({ locale, incidentId: m ? m[1] : null });
  }, []);
  if (!state) return <Container className="py-24">{null}</Container>;
  const d = getDict(state.locale);
  if (state.incidentId) return <IncidentDetail locale={state.locale} id={state.incidentId} />;
  return (
    <Container className="py-24 sm:py-32">
      <p className="text-sm font-semibold text-[#AFC0FF]">404</p>
      <h1 className="mt-3 text-4xl sm:text-6xl">{d.notFound.title}</h1>
      <p className="mt-5 text-lg text-white/75">{d.notFound.text}</p>
      <a href={pagePath(state.locale, "home")} className="mt-10 inline-flex min-h-12 items-center rounded-full bg-brand px-6 font-semibold text-white hover:bg-brand-hover">
        {d.notFound.back}
      </a>
    </Container>
  );
}
