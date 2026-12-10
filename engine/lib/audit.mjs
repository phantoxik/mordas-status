// Audit Log: tik pridedamas, hash grandine susietas žurnalas (kaip CORE core.audit_events). Failai: data/audit/YYYY-MM.jsonl
// Žurnale: būsenų pokyčiai, incidentų atidarymas / uždarymas, publikavimai, pranešimų siuntimas, rankiniai pakeitimai.
// Jame NĖRA klientų el. paštų ir vidinių adresų – tik įvykio tipas, objekto id ir trumpa informacija.
import { createHash } from "node:crypto";
import { appendFile, readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { ensureDir, readJson, writeJson } from "./util.mjs";

const GENESIS = "0".repeat(64);

function digest(prev, body) {
  return createHash("sha256").update(prev).update(JSON.stringify(body)).digest("hex");
}

export async function appendAudit(dataDir, entries) {
  if (entries.length === 0) return;
  const headFile = join(dataDir, "state", "audit-head.json");
  const head = (await readJson(headFile)) ?? { seq: 0, hash: GENESIS };
  await ensureDir(join(dataDir, "audit"));
  const byMonth = new Map();
  let { seq, hash } = head;
  for (const e of entries) {
    seq += 1;
    const body = { seq, at: new Date(e.at).toISOString(), actor: e.actor ?? "engine", action: e.action, subject: e.subject ?? null, detail: e.detail ?? null };
    hash = digest(hash, body);
    const line = JSON.stringify({ ...body, hash });
    const month = body.at.slice(0, 7);
    if (!byMonth.has(month)) byMonth.set(month, []);
    byMonth.get(month).push(line);
  }
  for (const [month, lines] of byMonth) await appendFile(join(dataDir, "audit", `${month}.jsonl`), `${lines.join("\n")}\n`, "utf8");
  await writeJson(headFile, { seq, hash });
}

/** Patikrina grandinę: grąžina { ok, count, brokenAt? }. */
export async function verifyAudit(dataDir) {
  let names = [];
  try {
    names = (await readdir(join(dataDir, "audit"))).filter((n) => n.endsWith(".jsonl")).sort();
  } catch (e) {
    if (e && e.code === "ENOENT") return { ok: true, count: 0 };
    throw e;
  }
  let hash = GENESIS;
  let count = 0;
  for (const n of names) {
    const text = await readFile(join(dataDir, "audit", n), "utf8");
    for (const line of text.split("\n")) {
      if (!line) continue;
      const row = JSON.parse(line);
      const { hash: h, ...body } = row;
      const expect = digest(hash, body);
      if (h !== expect || body.seq !== count + 1) return { ok: false, count, brokenAt: body.seq };
      hash = h;
      count++;
    }
  }
  return { ok: true, count };
}
