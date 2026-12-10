"use client";

import { useEffect, useState } from "react";
import { getDict } from "@/content/i18n";
import { site, subscribeApi, type Locale } from "@/content/site";

type Phase = "idle" | "working" | "ok" | "fail" | "missing";

/** Patvirtinimas vyksta automatiškai (POST). Atsisakymas – tik paspaudus mygtuką, kad laiškų skenavimas nenutrauktų prenumeratos. */
export function TokenAction({ locale, kind }: { locale: Locale; kind: "confirm" | "unsubscribe" }) {
  const d = getDict(locale);
  const [phase, setPhase] = useState<Phase>("idle");

  const run = async (token: string) => {
    setPhase("working");
    try {
      const res = await fetch(`${subscribeApi}/${kind}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token }) });
      setPhase(res.ok ? "ok" : "fail");
    } catch {
      setPhase("fail");
    }
  };

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get("token");
    if (!token || !subscribeApi) return setPhase("missing");
    if (kind === "confirm") void run(token);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (phase === "missing") return <p className="text-white/85">{d.subscribe.missingToken}</p>;
  if (phase === "working") return <p className="text-white/85">{d.common.loading}</p>;
  if (phase === "ok") return <p role="status" className="rounded-2xl bg-ok/10 p-5 text-white/90 ring-1 ring-ok/30">{kind === "confirm" ? d.subscribe.confirmOk : d.subscribe.unsubOk}</p>;
  if (phase === "fail") {
    return (
      <p role="alert" className="rounded-2xl bg-down/10 p-5 text-white/90 ring-1 ring-down/30">
        {kind === "confirm" ? d.subscribe.confirmFail : d.subscribe.unsubFail}
        {kind === "unsubscribe" && (
          <>
            {" "}
            <a href={`mailto:${site.email}`} className="font-semibold underline">
              {site.email}
            </a>
          </>
        )}
      </p>
    );
  }
  if (kind === "unsubscribe") {
    return (
      <div>
        <p className="text-white/85">{d.subscribe.unsubText}</p>
        <button
          type="button"
          onClick={() => run(new URLSearchParams(window.location.search).get("token") ?? "")}
          className="mt-5 inline-flex min-h-12 items-center rounded-full bg-brand px-7 font-semibold text-white hover:bg-brand-hover"
        >
          {d.subscribe.unsubButton}
        </button>
      </div>
    );
  }
  return <p className="text-white/85">{d.common.loading}</p>;
}
