// Notification Engine (NOTIFICATION-POLICY.md). Įvykiai -> outbox -> pristatymas per tiekėją.
// Numatytasis tiekėjas – "dry-run": laiškai tik įrašomi į data/outbox/dry-run/, nieko nesiunčiama.
// Tikras siuntimas (SMTP / API) – tik gavus steigėjo sprendimą (mokamos paslaugos / realus SMTP), žr. STATUS-DEPLOYMENT-PLAN.md.
import { randomBytes } from "node:crypto";
import { readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { INCIDENT_STATUS_NAME, STATE_NAME } from "./texts.mjs";
import { confirmedRecipients, makeToken } from "./subscribers.mjs";
import { ensureDir, readJson, writeJson, MIN } from "./util.mjs";
import { maintenanceStatus } from "./maintenance.mjs";

export const UPDATE_THROTTLE_MS = 30 * MIN;

export const dryRunProvider = (dataDir) => ({
  name: "dry-run",
  async send(message) {
    const dir = join(dataDir, "outbox", "dry-run");
    await ensureDir(dir);
    await writeJson(join(dir, `${Date.now()}-${randomBytes(3).toString("hex")}.json`), message);
    return { ok: true };
  },
});

export async function enqueueEvents(dataDir, events, now) {
  if (events.length === 0) return [];
  const dir = join(dataDir, "outbox", "pending");
  await ensureDir(dir);
  const throttleFile = join(dataDir, "state", "notify-throttle.json");
  const throttle = (await readJson(throttleFile, {})) ?? {};
  const written = [];
  for (const ev of events) {
    if (ev.type === "incident.updated") {
      const last = throttle[ev.incidentId];
      if (last && now - last < UPDATE_THROTTLE_MS) continue; // per daug atnaujinimų – nesiunčiame
      throttle[ev.incidentId] = now;
    }
    if (ev.type === "incident.opened") throttle[ev.incidentId] = now;
    const id = `${String(now).padStart(14, "0")}-${randomBytes(3).toString("hex")}`;
    await writeJson(join(dir, `${id}.json`), { id, ...ev });
    written.push(id);
  }
  await writeJson(throttleFile, throttle);
  return written;
}

/** Planuojamų darbų įvykiai: palyginama su paskutiniu matytu būviu. */
export async function maintenanceEvents(dataDir, windows, now) {
  const file = join(dataDir, "state", "maintenance-seen.json");
  const seen = (await readJson(file, {})) ?? {};
  const events = [];
  for (const w of windows) {
    if ((w.visibility ?? "public") !== "public") continue;
    const st = maintenanceStatus(w, now);
    const prev = seen[w.id];
    if (prev !== st) {
      if (prev === undefined && st === "completed") {
        /* jau pasibaigę, kai pirmą kartą pamatyta – nepranešame */
      } else if (st === "scheduled" || st === "in_progress" || st === "completed" || st === "canceled") {
        const type = prev === undefined && st === "in_progress" ? "maintenance.scheduled" : { scheduled: "maintenance.scheduled", in_progress: "maintenance.started", completed: "maintenance.completed", canceled: "maintenance.canceled" }[st];
        events.push({ type, at: now, maintenanceId: w.id, serviceIds: w.services, audience: "public" });
      }
      seen[w.id] = st;
    }
  }
  await writeJson(file, seen);
  return events;
}

function nameList(pub, ids, lang) {
  return ids.map((id) => pub.status.services.find((s) => s.id === id)?.name[lang] ?? id).join(", ");
}

/** Laiško turinys viešam įvykiui; null, jei įvykio negalima skelbti (pvz., incidentas privatus). */
export function renderPublicMessage(ev, pub, lang, baseUrl, unsubscribeUrl) {
  const prefix = lang === "lt" ? "/lt" : "";
  const base = baseUrl.replace(/\/$/, "");
  const foot =
    lang === "lt"
      ? `\n—\nMB „Mordas“ · ${base}${prefix}/\nNebenorite gauti pranešimų? Atsisakykite: ${unsubscribeUrl}\n`
      : `\n—\nMB Mordas · ${base}${prefix}/\nDon't want these notices? Unsubscribe: ${unsubscribeUrl}\n`;
  if (ev.incidentId) {
    const inc = pub.incidents.incidents.find((i) => i.id === ev.incidentId);
    if (!inc) return null;
    const last = inc.updates[inc.updates.length - 1];
    const st = INCIDENT_STATUS_NAME[inc.status][lang];
    const subj = `[MORDAS Status] ${inc.title[lang]} – ${st}`;
    const text = [
      inc.title[lang],
      `${lang === "lt" ? "Būsena" : "Status"}: ${st}`,
      `${lang === "lt" ? "Paveikta" : "Affected"}: ${nameList(pub, inc.services, lang)}`,
      `${lang === "lt" ? "Poveikis" : "Impact"}: ${STATE_NAME[inc.impact]?.[lang] ?? ""}`,
      last ? `\n${last.body[lang]}` : "",
      `\n${base}${prefix}/incidents/${inc.id}/`,
      foot,
    ].join("\n");
    return { subject: subj, text };
  }
  if (ev.maintenanceId) {
    const w = pub.maintenance.maintenance.find((x) => x.id === ev.maintenanceId);
    if (!w) return null;
    const label = { "maintenance.scheduled": lang === "lt" ? "Planuojama priežiūra" : "Scheduled maintenance", "maintenance.started": lang === "lt" ? "Priežiūra prasidėjo" : "Maintenance started", "maintenance.completed": lang === "lt" ? "Priežiūra baigta" : "Maintenance completed", "maintenance.canceled": lang === "lt" ? "Priežiūra atšaukta" : "Maintenance canceled" }[ev.type];
    return {
      subject: `[MORDAS Status] ${label}: ${w.title[lang]}`,
      text: [w.title[lang], `${label}`, `${w.startsAt} – ${w.endsAt}`, `${lang === "lt" ? "Paveikta" : "Affected"}: ${nameList(pub, w.services, lang)}`, `\n${w.description[lang]}`, `\n${base}${prefix}/`, foot].join("\n"),
    };
  }
  return null;
}

export function renderConfirmMessage(lang, confirmUrl, baseUrl) {
  const base = baseUrl.replace(/\/$/, "");
  if (lang === "lt") {
    return {
      subject: "MORDAS Status: patvirtinkite prenumeratą",
      text: `Gavome prašymą siųsti pranešimus apie MORDAS paslaugų sutrikimus.\n\nPatvirtinkite: ${confirmUrl}\n\nJei to neprašėte, tiesiog ignoruokite šį laišką – nieko nebus siunčiama. Nuoroda galioja 48 val.\n\n—\nMB „Mordas“ · ${base}/lt/\n`,
    };
  }
  return {
    subject: "MORDAS Status: confirm your subscription",
    text: `We received a request to send you notices about MORDAS service disruptions.\n\nConfirm: ${confirmUrl}\n\nIf you did not ask for this, just ignore this email – nothing will be sent. The link is valid for 48 hours.\n\n—\nMB Mordas · ${base}/\n`,
  };
}

/** Pristato laukiančius įvykius. Grąžina suvestinę be el. paštų. */
export async function deliverOutbox({ dataDir, provider, pub, baseUrl, secret, adminRecipients = [], now }) {
  const pendingDir = join(dataDir, "outbox", "pending");
  const sentDir = join(dataDir, "outbox", "sent");
  await ensureDir(sentDir);
  let names = [];
  try {
    names = (await readdir(pendingDir)).filter((n) => n.endsWith(".json")).sort();
  } catch (e) {
    if (!e || e.code !== "ENOENT") throw e;
  }
  const summary = { events: 0, messages: 0, skipped: 0 };
  const base = baseUrl.replace(/\/$/, "");
  for (const n of names) {
    const ev = await readJson(join(pendingDir, n));
    summary.events++;
    if (ev.audience === "admin") {
      for (const to of adminRecipients) {
        await provider.send({ to, subject: `[MORDAS Status admin] ${ev.type}`, text: `${ev.type}\n${ev.serviceIds?.join(", ") ?? ""}\n${new Date(ev.at).toISOString()}\n` });
        summary.messages++;
      }
    } else if (ev.type === "subscription.confirm") {
      const lang = ev.locale === "lt" ? "lt" : "en";
      const url = `${base}${lang === "lt" ? "/lt" : ""}/subscribe/confirm/?token=${encodeURIComponent(ev.confirmToken)}`;
      await provider.send({ to: ev.to, ...renderConfirmMessage(lang, url, baseUrl) });
      summary.messages++;
    } else {
      // Gavėjai pagal VISAS dabar paveiktas paslaugas (grupiniame incidente įvykis galėjo būti sukurtas tik dėl pirmosios).
      const incident = ev.incidentId ? pub.incidents.incidents.find((i) => i.id === ev.incidentId) : null;
      const maint = ev.maintenanceId ? pub.maintenance.maintenance.find((w) => w.id === ev.maintenanceId) : null;
      const affected = [...new Set([...(ev.serviceIds ?? []), ...(incident?.services ?? []), ...(maint?.services ?? [])])];
      const recipients = await confirmedRecipients(dataDir, affected);
      for (const r of recipients) {
        const unsubUrl = `${base}/subscribe/unsubscribe/?token=${encodeURIComponent(makeToken(secret, "unsub", r.id, 0))}`;
        const msg = renderPublicMessage(ev, pub, r.locale, baseUrl, unsubUrl);
        if (!msg) {
          summary.skipped++;
          continue;
        }
        await provider.send({ to: r.email, ...msg, headers: { "List-Unsubscribe": `<${unsubUrl}>` } });
        summary.messages++;
      }
    }
    // saugomas tik įvykis be gavėjų (privatumas)
    const { to: _to, confirmToken: _ct, ...safe } = ev;
    await writeJson(join(sentDir, n), { ...safe, deliveredAt: now });
    await rm(join(pendingDir, n), { force: true });
  }
  return summary;
}
