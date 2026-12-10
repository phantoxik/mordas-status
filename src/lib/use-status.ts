"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiBase } from "@/content/site";
import type { HistoryDoc, IncidentsDoc, MaintenanceListDoc, StatusDoc } from "@/lib/status";

export type Loaded = {
  status: StatusDoc;
  history: HistoryDoc | null;
  incidents: IncidentsDoc | null;
  maintenance: MaintenanceListDoc | null;
};

export type Feed = { phase: "loading" } | { phase: "error"; now: number } | { phase: "ready"; data: Loaded; now: number; fetchError: boolean };

const REFRESH_MS = 60_000;

async function getJson<T>(path: string): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(`${apiBase}${path}?t=${Math.floor(Date.now() / 60000)}`, { cache: "no-store", signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Gauna viešą API kas minutę. Jei užklausa nepavyksta, paliekami paskutiniai duomenys, bet „dabar“ toliau eina,
 * todėl effective() po staleAfterSec savaime parodys Unknown (puslapis niekada nelieka žalias be šviežių duomenų).
 */
export function useStatus(): Feed {
  const [feed, setFeed] = useState<Feed>({ phase: "loading" });
  const last = useRef<Loaded | null>(null);

  const load = useCallback(async () => {
    try {
      const [status, history, incidents, maintenance] = await Promise.all([
        getJson<StatusDoc>("/api/v1/status.json"),
        getJson<HistoryDoc>("/api/v1/history.json").catch(() => null),
        getJson<IncidentsDoc>("/api/v1/incidents.json").catch(() => null),
        getJson<MaintenanceListDoc>("/api/v1/maintenance.json").catch(() => null),
      ]);
      last.current = { status, history, incidents, maintenance };
      setFeed({ phase: "ready", data: last.current, now: Date.now(), fetchError: false });
    } catch {
      setFeed(last.current ? { phase: "ready", data: last.current, now: Date.now(), fetchError: true } : { phase: "error", now: Date.now() });
    }
  }, []);

  useEffect(() => {
    void load();
    const id = setInterval(() => void load(), REFRESH_MS);
    const onVisible = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  // „dabar“ eina ir tada, kai užklausos nepavyksta
  useEffect(() => {
    const id = setInterval(() => setFeed((f) => (f.phase === "loading" ? f : { ...f, now: Date.now() })), 15_000);
    return () => clearInterval(id);
  }, []);

  return feed;
}
