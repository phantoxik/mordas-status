// Metrics Storage: neapdoroti ciklų rezultatai (JSONL, trumpam) ir dienos suvestinės (ilgam).
//   data/checks/YYYY-MM-DD.jsonl  – ciklų rezultatai, saugomi RAW_RETENTION_DAYS dienų
//   data/daily/YYYY-MM-DD.json    – dienos suvestinės, saugomos DAILY_RETENTION_DAYS dienų
import { appendFile, readFile, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { DAY, dayKey, dayStart, ensureDir, readJson, writeJson } from "./util.mjs";

export const RAW_RETENTION_DAYS = 14;
export const DAILY_RETENTION_DAYS = 400;

/**
 * Rezultato įrašas (trumpi raktai, kad failas būtų mažas):
 * t – laikas (ms), s – paslaugos id, c – patikros id, v – stebėjimo taškas,
 * ok, ms – atsakymo laikas, att – bandymų skaičius, ec – klaidos klasė, sc – HTTP kodas, adv – patarimas administratoriams.
 */
export async function appendResults(dataDir, results) {
  if (results.length === 0) return;
  const byDay = new Map();
  for (const r of results) {
    const k = dayKey(r.t);
    if (!byDay.has(k)) byDay.set(k, []);
    byDay.get(k).push(JSON.stringify(r));
  }
  const dir = join(dataDir, "checks");
  await ensureDir(dir);
  for (const [k, lines] of byDay) await appendFile(join(dir, `${k}.jsonl`), `${lines.join("\n")}\n`, "utf8");
}

export async function loadResults(dataDir, fromMs, toMs) {
  const out = [];
  for (let d = dayStart(dayKey(fromMs)); d <= toMs; d += DAY) {
    let text;
    try {
      text = await readFile(join(dataDir, "checks", `${dayKey(d)}.jsonl`), "utf8");
    } catch (e) {
      if (e && e.code === "ENOENT") continue;
      throw e;
    }
    for (const line of text.split("\n")) {
      if (!line) continue;
      try {
        const r = JSON.parse(line);
        if (r.t >= fromMs && r.t <= toMs) out.push(r);
      } catch {
        /* sugadinta eilutė (pvz., nutrūkęs rašymas) – praleidžiama */
      }
    }
  }
  return out.sort((a, b) => a.t - b.t);
}

export async function loadDaily(dataDir, key) {
  return readJson(join(dataDir, "daily", `${key}.json`), null);
}

export async function saveDaily(dataDir, key, value) {
  await writeJson(join(dataDir, "daily", `${key}.json`), value);
}

export async function pruneOld(dataDir, nowMs) {
  const rawCut = dayKey(nowMs - RAW_RETENTION_DAYS * DAY);
  const dailyCut = dayKey(nowMs - DAILY_RETENTION_DAYS * DAY);
  for (const [sub, cut, ext] of [["checks", rawCut, ".jsonl"], ["daily", dailyCut, ".json"]]) {
    let names = [];
    try {
      names = await readdir(join(dataDir, sub));
    } catch (e) {
      if (!e || e.code !== "ENOENT") throw e;
    }
    for (const n of names) if (n.endsWith(ext) && n.slice(0, 10) < cut) await rm(join(dataDir, sub, n), { force: true });
  }
}
