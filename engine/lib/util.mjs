// Bendri pagalbiniai įrankiai: laikas, failai, atominis rašymas.
import { mkdir, readFile, writeFile, rename, readdir, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { randomBytes } from "node:crypto";

export const MIN = 60 * 1000;
export const HOUR = 60 * MIN;
export const DAY = 24 * HOUR;

/** UTC dienos raktas: 2026-12-11. Visos dienos skaičiuojamos pagal UTC. */
export function dayKey(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

export function dayStart(key) {
  return Date.parse(`${key}T00:00:00.000Z`);
}

export function iso(ms) {
  return new Date(ms).toISOString();
}

export async function ensureDir(dir) {
  await mkdir(dir, { recursive: true });
}

export async function readJson(file, fallback = null) {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch (e) {
    if (e && e.code === "ENOENT") return fallback;
    throw e;
  }
}

/** Atominis rašymas: failas niekada nelieka pusiau įrašytas (svarbu, kai skaito svetainė). */
export async function writeJson(file, value) {
  await ensureDir(dirname(file));
  const tmp = `${file}.${randomBytes(4).toString("hex")}.tmp`;
  await writeFile(tmp, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  await rename(tmp, file);
}

export async function writeText(file, text) {
  await ensureDir(dirname(file));
  const tmp = `${file}.${randomBytes(4).toString("hex")}.tmp`;
  await writeFile(tmp, text, "utf8");
  await rename(tmp, file);
}

export async function listJson(dir) {
  try {
    const names = (await readdir(dir)).filter((n) => n.endsWith(".json")).sort();
    return await Promise.all(
      names.map(async (n) => {
        try {
          return { name: n, value: await readJson(join(dir, n)) };
        } catch (e) {
          // žmogaus redaguotas failas sugadintas – praleidžiame, bet nenutraukiame viso ciklo
          console.error(`PERSPĖJIMAS: nepavyko perskaityti ${join(dir, n)}: ${e.message}`);
          return { name: n, value: null };
        }
      }),
    );
  } catch (e) {
    if (e && e.code === "ENOENT") return [];
    throw e;
  }
}

export async function removeFile(file) {
  await rm(file, { force: true });
}

export function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

export function clamp(n, lo, hi) {
  return Math.min(hi, Math.max(lo, n));
}

export function round(n, digits = 2) {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}
