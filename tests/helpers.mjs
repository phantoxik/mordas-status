import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const T0 = Date.parse("2026-12-11T12:00:00Z");
export const STEP = 300000;

export function svc(over = {}) {
  return {
    id: "web",
    group: "g",
    name: { en: "Web", lt: "Web" },
    description: { en: "d", lt: "d" },
    publicUrl: "https://example.test",
    monitored: true,
    probe: { interval: 300, checks: [{ id: "https", type: "http", url: "https://example.test/", degradedMs: 1000, impact: "major" }] },
    ...over,
  };
}

/** Ciklo rezultatas. */
export function res(t, ok, over = {}) {
  return { t, s: "web", c: "https", v: "a", ok, ms: ok ? 200 : 10000, att: ok ? 1 : 3, ...(ok ? {} : { ec: "timeout" }), ...over };
}

/** Rezultatų seka: "ooxxo" -> ok,ok,fail,fail,ok kas STEP nuo `start`. */
export function seq(pattern, start = T0, over = {}) {
  return [...pattern].map((ch, i) => res(start + i * STEP, ch === "o" || ch === "s" ? true : false, ch === "s" ? { ms: 2500, ...over } : over));
}

export async function tmp() {
  const dir = await mkdtemp(join(tmpdir(), "status-test-"));
  return { dir, cleanup: () => rm(dir, { recursive: true, force: true }) };
}
