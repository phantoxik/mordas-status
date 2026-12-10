"use client";

import { useId, useState } from "react";
import { getDict } from "@/content/i18n";
import { pagePath, subscribeApi, type Locale } from "@/content/site";
import { useStatus } from "@/lib/use-status";

type Phase = "idle" | "sending" | "done" | "invalid" | "error";

export function SubscribeForm({ locale }: { locale: Locale }) {
  const d = getDict(locale);
  const feed = useStatus();
  const id = useId();
  const [email, setEmail] = useState("");
  const [lang, setLang] = useState<Locale>(locale);
  const [scope, setScope] = useState<"all" | "some">("all");
  const [picked, setPicked] = useState<string[]>([]);
  const [phase, setPhase] = useState<Phase>("idle");

  const rss = `${locale === "lt" ? "/lt" : ""}/feed.xml`;
  const monitored = feed.phase === "ready" ? feed.data.status.services.filter((s) => s.state !== "not_monitored") : [];

  const altLinks = (
    <div className="mt-8 border-t border-white/10 pt-6">
      <h3 className="text-base font-bold">{d.subscribe.alt}</h3>
      <ul className="mt-3 flex flex-wrap gap-3 text-sm font-semibold">
        <li>
          <a href={rss} className="rounded-full px-4 py-2 ring-1 ring-white/25 ring-inset hover:ring-white">
            {d.home.rss}
          </a>
        </li>
        <li>
          <a href="/api/v1/status.json" className="rounded-full px-4 py-2 ring-1 ring-white/25 ring-inset hover:ring-white">
            {d.home.json}
          </a>
        </li>
      </ul>
    </div>
  );

  if (!subscribeApi) {
    return (
      <div>
        <div className="rounded-2xl bg-white/[0.06] p-5 ring-1 ring-white/12">
          <h3 className="text-lg font-bold">{d.subscribe.unavailableTitle}</h3>
          <p className="mt-2 text-white/80">{d.subscribe.unavailableText}</p>
        </div>
        {altLinks}
      </div>
    );
  }

  if (phase === "done") {
    return (
      <div role="status" className="rounded-2xl bg-ok/10 p-5 ring-1 ring-ok/30">
        <h3 className="text-lg font-bold text-ok">{d.subscribe.doneTitle}</h3>
        <p className="mt-2 text-white/85">{d.subscribe.doneText}</p>
      </div>
    );
  }

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPhase("sending");
    try {
      const res = await fetch(`${subscribeApi}/subscribe`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, locale: lang, services: scope === "all" ? [] : picked }),
      });
      if (res.status === 400) return setPhase("invalid");
      if (!res.ok) return setPhase("error");
      setPhase("done");
    } catch {
      setPhase("error");
    }
  };

  const field = "mt-2 min-h-12 w-full rounded-xl bg-black/50 px-4 text-base text-white ring-1 ring-white/20 ring-inset placeholder:text-white/40 focus:ring-2 focus:ring-[#8ea2ff]";
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      <div>
        <label htmlFor={`${id}-email`} className="text-sm font-semibold">
          {d.subscribe.email}
        </label>
        <input id={`${id}-email`} type="email" required autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} className={field} placeholder="name@company.com" aria-invalid={phase === "invalid"} aria-describedby={phase === "invalid" ? `${id}-err` : undefined} />
        {phase === "invalid" && (
          <p id={`${id}-err`} role="alert" className="mt-2 text-sm font-semibold text-down">
            {d.subscribe.errorInvalid}
          </p>
        )}
      </div>

      <fieldset>
        <legend className="text-sm font-semibold">{d.subscribe.which}</legend>
        <div className="mt-2 space-y-2">
          {(["all", "some"] as const).map((v) => (
            <label key={v} className="flex min-h-11 cursor-pointer items-center gap-3 text-base">
              <input type="radio" name={`${id}-scope`} checked={scope === v} onChange={() => setScope(v)} className="h-5 w-5 accent-[#2446ff]" />
              {v === "all" ? d.subscribe.all : d.subscribe.some}
            </label>
          ))}
        </div>
        {scope === "some" && (
          <div className="mt-3 grid gap-1 sm:grid-cols-2">
            {monitored.map((s) => (
              <label key={s.id} className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px]">
                <input type="checkbox" checked={picked.includes(s.id)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, s.id] : p.filter((x) => x !== s.id)))} className="h-5 w-5 accent-[#2446ff]" />
                {s.name[locale]}
              </label>
            ))}
          </div>
        )}
      </fieldset>

      <div>
        <label htmlFor={`${id}-lang`} className="text-sm font-semibold">
          {d.subscribe.language}
        </label>
        <select id={`${id}-lang`} value={lang} onChange={(e) => setLang(e.target.value as Locale)} className={field}>
          <option value="en">English</option>
          <option value="lt">Lietuvių</option>
        </select>
      </div>

      <div>
        <button type="submit" disabled={phase === "sending" || (scope === "some" && picked.length === 0)} className="inline-flex min-h-12 items-center justify-center rounded-full bg-brand px-8 text-base font-semibold text-white shadow-[0_0_40px_-6px_rgba(36,70,255,0.9)] transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50">
          {phase === "sending" ? d.subscribe.sending : d.subscribe.submit}
        </button>
        {phase === "error" && (
          <p role="alert" className="mt-3 text-sm font-semibold text-down">
            {d.subscribe.errorGeneric}
          </p>
        )}
        <p className="mt-4 max-w-xl text-[13px] leading-relaxed text-muted">
          {d.subscribe.consent}{" "}
          <a href={pagePath(locale, "privacy")} className="font-semibold text-[#AFC0FF] underline underline-offset-4">
            {d.subscribe.privacy}
          </a>
        </p>
      </div>
      {altLinks}
    </form>
  );
}
