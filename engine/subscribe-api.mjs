#!/usr/bin/env node
// VIETINĖ prenumeratos API (tik kūrimui ir bandymams). Tikra prenumeratos paslauga bus atskira ir priklausys nuo steigėjo
// sprendimo dėl laiškų siuntimo tiekėjo (STATUS-DEPLOYMENT-PLAN.md). Ši sąsaja – sutartis tarp svetainės ir tos paslaugos:
//   POST /subscribe    { email, locale, services[] }  -> 200 { ok: true } (visada vienodas atsakymas) | 400 netinkamas el. paštas
//   POST /confirm      { token }                       -> 200 | 400
//   POST /unsubscribe  { token }                       -> 200 | 400
// Laiškai nesiunčiami: `dry-run` tiekėjas įrašo juos į <data>/outbox/dry-run/.
import { createServer } from "node:http";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadRegistry } from "./lib/registry.mjs";
import { confirmSubscription, loadSecret, requestSubscription, unsubscribe } from "./lib/subscribers.mjs";
import { deliverOutbox, dryRunProvider, enqueueEvents } from "./lib/notify.mjs";
import { appendAudit } from "./lib/audit.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = resolve(process.env.STATUS_DATA_DIR ?? join(root, "data"));
const baseUrl = process.env.STATUS_BASE_URL ?? "http://localhost:3100";
const port = Number(process.env.STATUS_SUBSCRIBE_PORT ?? 3101);
const allowOrigin = process.env.STATUS_ALLOW_ORIGIN ?? baseUrl;

const registry = await loadRegistry(join(root, "registry", "services.json"));
const validIds = new Set(registry.services.filter((s) => s.monitored).map((s) => s.id));
const secret = await loadSecret(dataDir);

function send(res, status, body) {
  res.writeHead(status, {
    "content-type": "application/json",
    "access-control-allow-origin": allowOrigin,
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-allow-headers": "content-type",
    "cache-control": "no-store",
  });
  res.end(JSON.stringify(body));
}

async function readBody(req) {
  let size = 0;
  const chunks = [];
  for await (const c of req) {
    size += c.length;
    if (size > 4096) throw new Error("per didelis");
    chunks.push(c);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}

createServer(async (req, res) => {
  if (req.method === "OPTIONS") return send(res, 204, {});
  if (req.method !== "POST") return send(res, 405, { ok: false });
  let body;
  try {
    body = await readBody(req);
  } catch {
    return send(res, 400, { ok: false });
  }
  const now = Date.now();
  try {
    if (req.url === "/subscribe") {
      const r = await requestSubscription(dataDir, secret, body, validIds, now);
      if (!r.accepted) return send(res, 400, { ok: false });
      if (r.confirmToken) {
        await enqueueEvents(dataDir, [{ type: "subscription.confirm", at: now, audience: "subscriber", to: r.to, locale: r.locale, confirmToken: r.confirmToken, serviceIds: [] }], now);
        // dry-run: iškart „pristatome“ patvirtinimo laišką į data/outbox/dry-run/
        await deliverOutbox({ dataDir, provider: dryRunProvider(dataDir), pub: { incidents: { incidents: [] }, maintenance: { maintenance: [] }, status: { services: [] } }, baseUrl, secret, now });
        await appendAudit(dataDir, [{ at: now, actor: "subscribe-api", action: "subscription.requested", subject: r.subscriberId }]);
      }
      return send(res, 200, { ok: true });
    }
    if (req.url === "/confirm") {
      const r = await confirmSubscription(dataDir, secret, body.token, now);
      if (r.ok) await appendAudit(dataDir, [{ at: now, actor: "subscribe-api", action: "subscription.confirmed" }]);
      return send(res, r.ok ? 200 : 400, { ok: r.ok });
    }
    if (req.url === "/unsubscribe") {
      const r = await unsubscribe(dataDir, secret, body.token);
      if (r.ok) await appendAudit(dataDir, [{ at: now, actor: "subscribe-api", action: "subscription.removed" }]);
      return send(res, r.ok ? 200 : 400, { ok: r.ok });
    }
    return send(res, 404, { ok: false });
  } catch {
    return send(res, 500, { ok: false });
  }
}).listen(port, "127.0.0.1", () => console.log(`Vietinė prenumeratos API: http://127.0.0.1:${port} (duomenys: ${dataDir}, laiškai tik į outbox/dry-run)`));
