// Prenumeratorių valdymas (NOTIFICATION-POLICY.md): dviguba patvirtinimo schema (double opt-in), atsisakymas viena nuoroda,
// jokių registracijų. Tokenai neišsaugomi: jie yra HMAC parašai (galiojimas įrašytas pačiame tokene).
// Duomenys: data/subscribers/subscribers.json (nekeliama į saugyklą, žr. .gitignore).
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { join } from "node:path";
import { ensureDir, readJson, writeJson, HOUR } from "./util.mjs";

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
export const CONFIRM_TTL_MS = 48 * HOUR;
const MAX_REQUESTS_PER_HOUR = 3;

export async function loadSecret(dataDir) {
  const file = join(dataDir, "state", "token-secret.json");
  const existing = await readJson(file);
  if (existing?.secret) return existing.secret;
  const secret = randomBytes(32).toString("hex");
  await ensureDir(join(dataDir, "state"));
  await writeJson(file, { secret });
  return secret;
}

function sign(secret, kind, id, exp) {
  return createHmac("sha256", secret).update(`${kind}.${id}.${exp}`).digest("base64url");
}

export function makeToken(secret, kind, id, exp = 0) {
  return `${id}.${exp}.${sign(secret, kind, id, exp)}`;
}

/** Grąžina subscriber id, jei tokenas tinkamas ir nepasibaigęs, kitaip null. */
export function readToken(secret, kind, token, now) {
  const parts = String(token ?? "").split(".");
  if (parts.length !== 3) return null;
  const [id, expStr, sig] = parts;
  const exp = Number(expStr);
  if (!Number.isFinite(exp)) return null;
  const want = Buffer.from(sign(secret, kind, id, exp));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  if (exp !== 0 && now > exp) return null;
  return id;
}

async function load(dataDir) {
  return (await readJson(join(dataDir, "subscribers", "subscribers.json"), { subscribers: [] })).subscribers;
}

async function save(dataDir, subscribers) {
  await writeJson(join(dataDir, "subscribers", "subscribers.json"), { subscribers });
}

export function normalizeEmail(email) {
  const e = String(email ?? "").trim().toLowerCase();
  return e.length <= 254 && EMAIL_RE.test(e) ? e : null;
}

/**
 * Prenumeratos užklausa. Atsakymas visada vienodas (neatskleidžia, ar adresas jau yra).
 * Grąžina { accepted, confirmToken? }: confirmToken skirtas tik patvirtinimo laiškui (outbox), niekada nerodomas lankytojui.
 */
export async function requestSubscription(dataDir, secret, { email, locale, services }, validServiceIds, now) {
  const addr = normalizeEmail(email);
  if (!addr) return { accepted: false, reason: "invalid_email" };
  const lang = locale === "lt" ? "lt" : "en";
  const wanted = Array.isArray(services) ? [...new Set(services.filter((s) => validServiceIds.has(s)))] : [];
  const list = await load(dataDir);
  let sub = list.find((s) => s.email === addr);
  if (!sub) {
    sub = { id: randomBytes(9).toString("base64url"), email: addr, locale: lang, services: wanted, status: "pending", createdAt: now, confirmedAt: null, requests: [] };
    list.push(sub);
  }
  sub.requests = (sub.requests ?? []).filter((t) => now - t < HOUR);
  if (sub.requests.length >= MAX_REQUESTS_PER_HOUR) {
    await save(dataDir, list);
    return { accepted: true, throttled: true };
  }
  sub.requests.push(now);
  if (sub.status === "confirmed") {
    // jau patvirtintas: tik atnaujiname pasirinkimus tik po naujo patvirtinimo – todėl nieko nekeičiame ir nesiunčiame
    await save(dataDir, list);
    return { accepted: true, alreadyConfirmed: true };
  }
  sub.status = "pending";
  sub.locale = lang;
  sub.services = wanted;
  await save(dataDir, list);
  return { accepted: true, subscriberId: sub.id, locale: lang, to: addr, confirmToken: makeToken(secret, "confirm", sub.id, now + CONFIRM_TTL_MS) };
}

export async function confirmSubscription(dataDir, secret, token, now) {
  const id = readToken(secret, "confirm", token, now);
  if (!id) return { ok: false };
  const list = await load(dataDir);
  const sub = list.find((s) => s.id === id);
  if (!sub || sub.status === "unsubscribed") return { ok: false };
  if (sub.status !== "confirmed") {
    sub.status = "confirmed";
    sub.confirmedAt = now;
    await save(dataDir, list);
  }
  return { ok: true, locale: sub.locale };
}

export async function unsubscribe(dataDir, secret, token) {
  const id = readToken(secret, "unsub", token, 0);
  if (!id) return { ok: false };
  const list = await load(dataDir);
  const idx = list.findIndex((s) => s.id === id);
  if (idx < 0) return { ok: false };
  list.splice(idx, 1); // pašalinama visiškai (BDAR: neišsaugome nereikalingų duomenų)
  await save(dataDir, list);
  return { ok: true };
}

export async function confirmedRecipients(dataDir, serviceIds) {
  const list = await load(dataDir);
  return list.filter((s) => s.status === "confirmed" && (s.services.length === 0 || serviceIds.some((id) => s.services.includes(id))));
}
