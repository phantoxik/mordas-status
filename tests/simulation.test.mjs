// Simuliuotų sutrikimų, atkūrimo ir nepriklausomumo scenarijai (STATUS-ACCEPTANCE-CHECKLIST.md §6–7).
// Naudojami TIK laikini aplankai; tikri duomenys ir produkcija neliečiami.
import test from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadRegistry } from "../engine/lib/registry.mjs";
import { appendResults } from "../engine/lib/store.mjs";
import { loadIncidents, processState, publishAll } from "../engine/lib/cycle.mjs";
import { verifyAudit } from "../engine/lib/audit.mjs";
import { confirmSubscription, loadSecret, requestSubscription, unsubscribe } from "../engine/lib/subscribers.mjs";
import { deliverOutbox, dryRunProvider, enqueueEvents } from "../engine/lib/notify.mjs";
import { readJson, writeJson } from "../engine/lib/util.mjs";
import { STEP, T0, tmp } from "./helpers.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const registry = await loadRegistry(join(root, "registry", "services.json"));
const monitored = registry.services.filter((s) => s.monitored);
const BASE = "https://status.example.test";

/** Vienas simuliuotas ciklas: nurodytos paslaugos nepavyksta, likusios sveikos. */
async function cycle(ctx, i, failing = new Set(), { probe = true } = {}) {
  const now = T0 + i * STEP;
  if (probe) {
    const rows = [];
    for (const s of monitored) {
      const bad = failing.has(s.id);
      for (const c of s.probe.checks) {
        rows.push({ t: now, s: s.id, c: c.id, v: "sim", ok: c.type === "tls" ? true : !bad, ms: bad ? 10000 : 150, att: bad ? 3 : 1, ...(bad && c.type !== "tls" ? { ec: "timeout" } : {}) });
      }
    }
    await appendResults(ctx.dir, rows);
    await writeJson(join(ctx.dir, "state", "heartbeat-sim.json"), { vantage: "sim", lastRunAt: now });
  }
  const r = await processState({ dataDir: ctx.dir, registry, now });
  const pub = await publishAll({ dataDir: ctx.dir, outDir: ctx.out, registry, baseUrl: BASE, now });
  return { ...r, pub, now };
}

test("pilnas scenarijus: pereinamasis sutrikimas, grupinis incidentas, atkūrimas, pranešimai, audito grandinė", async () => {
  const a = await tmp();
  const o = await tmp();
  const ctx = { dir: a.dir, out: o.dir };
  try {
    const secret = await loadSecret(ctx.dir);
    const ids = new Set(registry.services.map((s) => s.id));
    // prenumeratoriai: vienas visoms paslaugoms, kitas tik ACTNORTH Platform
    const s1 = await requestSubscription(ctx.dir, secret, { email: "Alice@Example.com", locale: "lt", services: [] }, ids, T0);
    await confirmSubscription(ctx.dir, secret, s1.confirmToken, T0 + 1000);
    const s2 = await requestSubscription(ctx.dir, secret, { email: "bob@example.com", locale: "en", services: ["actnorth-platform"] }, ids, T0);
    await confirmSubscription(ctx.dir, secret, s2.confirmToken, T0 + 1000);

    // 1) šeši sveiki ciklai
    let last;
    for (let i = 0; i < 6; i++) last = await cycle(ctx, i);
    assert.equal(last.pub.status.overall, "operational");
    assert.equal((await loadIncidents(ctx.dir)).length, 0);

    // 2) vienkartinis nepavykimas nesukuria incidento
    last = await cycle(ctx, 6, new Set(["actnorth-platform"]));
    assert.equal(last.pub.status.services.find((s) => s.id === "actnorth-platform").state, "operational");
    last = await cycle(ctx, 7);
    assert.equal((await loadIncidents(ctx.dir)).length, 0);

    // 3) visų Hostinger paslaugų sutrikimas: po 1 ciklo dar nieko, po 2 – patvirtinta
    const down = new Set(monitored.map((s) => s.id));
    last = await cycle(ctx, 8, down);
    assert.equal(last.pub.status.overall, "operational", "po vieno nepavykusio ciklo viešai dar nekeičiama");
    last = await cycle(ctx, 9, down);
    assert.equal(last.pub.status.overall, "major_outage");
    for (const s of monitored) assert.equal(last.pub.status.services.find((x) => x.id === s.id).state, "major_outage");
    let incidents = await loadIncidents(ctx.dir);
    assert.equal(incidents.length, 1, "visos paslaugos sugrupuotos į vieną incidentą");
    assert.equal(incidents[0].auto.services.length, monitored.length);
    assert.equal(incidents[0].auto.startedAt, T0 + 8 * STEP, "incidento pradžia = pirmas nepavykęs ciklas");
    assert.equal(last.pub.incidents.incidents[0].title.en, "Multiple services affected");
    assert.deepEqual(last.pub.status.activeIncidents, [incidents[0].id]);

    // pranešimai: abu prenumeratoriai gauna po vieną laišką, kalba pagal pasirinkimą
    last = await cycle(ctx, 10, down);
    const pub10 = last.pub;
    const prov = dryRunProvider(ctx.dir);
    const delivered = await deliverOutbox({ dataDir: ctx.dir, provider: prov, pub: pub10, baseUrl: BASE, secret, adminRecipients: [], now: last.now });
    assert.ok(delivered.messages >= 2);
    const mailDir = join(ctx.dir, "outbox", "dry-run");
    const mails = await Promise.all((await readdir(mailDir)).map(async (n) => readJson(join(mailDir, n))));
    const alice = mails.find((m) => m.to === "alice@example.com");
    const bob = mails.find((m) => m.to === "bob@example.com");
    assert.match(alice.subject, /Paveikta kelios paslaugos/);
    assert.match(bob.subject, /Multiple services affected/);
    assert.match(alice.text, /subscribe\/unsubscribe\/\?token=/);
    assert.equal(mails.filter((m) => m.to === "bob@example.com" && /Multiple services/.test(m.subject)).length, 1, "atnaujinimo laiškai ribojami (throttle)");

    // 4) atkūrimas: po 1 sėkmingo ciklo dar „recovering“, po 2 – operational ir incidentas uždarytas
    last = await cycle(ctx, 11);
    assert.equal(last.pub.status.overall, "major_outage");
    last = await cycle(ctx, 12);
    assert.equal(last.pub.status.overall, "operational");
    incidents = await loadIncidents(ctx.dir);
    assert.equal(incidents[0].auto.status, "resolved");
    assert.equal(last.pub.incidents.incidents[0].durationSec, 4 * 300, "trukmė = nuo pirmo nepavykusio iki patvirtinto atkūrimo");
    assert.deepEqual(last.pub.status.activeIncidents, []);
    const resolvedMail = await deliverOutbox({ dataDir: ctx.dir, provider: prov, pub: last.pub, baseUrl: BASE, secret, now: last.now });
    assert.ok(resolvedMail.messages >= 2, "išspręstas incidentas praneštas prenumeratoriams");

    // 5) rankinė priežastis ir sprendimas suliejami į viešą incidentą
    const inc = incidents[0];
    inc.manual = { cause: { en: "Hosting provider network issue.", lt: "Talpinimo tiekėjo tinklo sutrikimas." }, resolution: { en: "Provider restored connectivity.", lt: "Tiekėjas atkūrė ryšį." } };
    await writeJson(join(ctx.dir, "incidents", `${inc.id}.json`), inc);
    last = await cycle(ctx, 13);
    assert.equal(last.pub.incidents.incidents[0].cause.lt, "Talpinimo tiekėjo tinklo sutrikimas.");

    // 6) audito grandinė tvarkinga ir nėra el. paštų
    const audit = await verifyAudit(ctx.dir);
    assert.ok(audit.ok && audit.count > 5);
    const auditText = await readFile(join(ctx.dir, "audit", (await readdir(join(ctx.dir, "audit")))[0]), "utf8");
    assert.ok(!/@example\.com/.test(auditText));

    // 7) atsisakymas pašalina prenumeratorių
    const un = await unsubscribe(ctx.dir, secret, (await import("../engine/lib/subscribers.mjs")).makeToken(secret, "unsub", s1.subscriberId, 0));
    assert.ok(un.ok);
  } finally {
    await a.cleanup();
    await o.cleanup();
  }
});

test("nepriklausomumas: sustojus stebėjimui svetainė NEGALI rodyti „viskas veikia“", async () => {
  const a = await tmp();
  const o = await tmp();
  const ctx = { dir: a.dir, out: o.dir };
  try {
    for (let i = 0; i < 6; i++) await cycle(ctx, i);
    // patikros nebevyksta (pvz., stebėjimo taškas nukrito): tik laikas eina
    let last = await cycle(ctx, 6 + 4, new Set(), { probe: false }); // +20 min nuo paskutinio rezultato
    assert.equal(last.pub.status.overall, "unknown", "visos stebimos paslaugos -> Unknown");
    for (const s of monitored) assert.equal(last.pub.status.services.find((x) => x.id === s.id).state, "unknown");
    assert.equal((await loadIncidents(ctx.dir)).length, 0, "pasenę duomenys nekuria incidento");
    const pending = await readdir(join(ctx.dir, "outbox", "pending"));
    const events = await Promise.all(pending.map((n) => readJson(join(ctx.dir, "outbox", "pending", n))));
    assert.ok(events.some((e) => e.type === "admin.service_unknown"), "administratoriams pranešama apie Unknown");
    assert.ok(!events.some((e) => e.audience === "public"), "klientams netrukdoma dėl nežinomos būsenos");
    // Not Monitored lieka Not Monitored, ne Unknown
    assert.equal(last.pub.status.services.find((s) => s.id === "mordas-public-api").state, "not_monitored");
    // atsigavus stebėjimui – grįžtama į operational
    last = await cycle(ctx, 11);
    assert.equal(last.pub.status.services.find((s) => s.id === "mordas-website").state, "operational");
  } finally {
    await a.cleanup();
    await o.cleanup();
  }
});

test("rankinis incidentas gali tik PAKELTI išmatuotą būseną; privatūs/konfidencialūs neatskleidžiami", async () => {
  const a = await tmp();
  const o = await tmp();
  const ctx = { dir: a.dir, out: o.dir };
  try {
    for (let i = 0; i < 4; i++) await cycle(ctx, i);
    const base = { source: "manual", auto: null };
    await writeJson(join(ctx.dir, "incidents", "2026-12-11-900.json"), { ...base, id: "2026-12-11-900", manual: { title: { en: "Login errors", lt: "Prisijungimo klaidos" }, impact: "partial_outage", services: ["actnorth-platform"], startedAt: new Date(T0).toISOString(), status: "identified", updates: [{ at: new Date(T0 + 60000).toISOString(), status: "identified", body: { en: "Cause identified.", lt: "Priežastis nustatyta." } }], visibility: "public" } });
    await writeJson(join(ctx.dir, "incidents", "2026-12-11-901.json"), { ...base, id: "2026-12-11-901", manual: { title: { en: "SECRET vulnerability in X", lt: "SLAPTA spraga" }, impact: "major_outage", services: ["mordas-website"], startedAt: new Date(T0).toISOString(), visibility: "confidential", cause: { en: "internal detail", lt: "vidinė detalė" } } });
    await writeJson(join(ctx.dir, "incidents", "2026-12-11-902.json"), { ...base, id: "2026-12-11-902", manual: { title: { en: "Internal only", lt: "Tik viduje" }, impact: "major_outage", services: ["savivaldapro"], startedAt: new Date(T0).toISOString(), visibility: "internal" } });
    const last = await cycle(ctx, 4);
    const get = (id) => last.pub.status.services.find((s) => s.id === id).state;
    assert.equal(get("actnorth-platform"), "partial_outage", "rankinis incidentas pakelia");
    assert.equal(get("mordas-website"), "operational", "konfidencialus incidentas būsenos nekeičia viešai");
    assert.equal(get("savivaldapro"), "operational", "vidinis incidentas neviešinamas");
    const text = JSON.stringify(last.pub);
    assert.ok(!/SECRET|SLAPTA|internal detail|Tik viduje|Internal only/.test(text), "konfidenciali informacija nepatenka į viešą API");
    const conf = last.pub.incidents.incidents.find((i) => i.id === "2026-12-11-901");
    assert.deepEqual(conf.updates, []);
    assert.equal(conf.title.en, "Service disruption");
    assert.ok(!last.pub.incidents.incidents.some((i) => i.id === "2026-12-11-902"));
    // rankinis incidentas nenuleidžia išmatuoto sutrikimo
    const down = new Set(["actnorth-platform"]);
    await cycle(ctx, 5, down);
    const l2 = await cycle(ctx, 6, down);
    assert.equal(l2.pub.status.services.find((s) => s.id === "actnorth-platform").state, "major_outage");
  } finally {
    await a.cleanup();
    await o.cleanup();
  }
});

test("planuota priežiūra: Under Maintenance, matavimai neįskaitomi į pasiekiamumą, pranešimai apie pradžią ir pabaigą", async () => {
  const a = await tmp();
  const o = await tmp();
  const ctx = { dir: a.dir, out: o.dir };
  try {
    await writeJson(join(ctx.dir, "maintenance", "upgrade-1.json"), { id: "upgrade-1", title: { en: "Database upgrade", lt: "Duomenų bazės atnaujinimas" }, description: { en: "Short interruption expected.", lt: "Galimas trumpas nutrūkimas." }, services: ["actnorth-platform"], startsAt: new Date(T0 + 3 * STEP).toISOString(), endsAt: new Date(T0 + 7 * STEP).toISOString() });
    let last = await cycle(ctx, 1);
    assert.deepEqual(last.pub.status.upcomingMaintenance, ["upgrade-1"]);
    assert.ok(last.events.some((e) => e.type === "maintenance.scheduled"));
    const fail = new Set(["actnorth-platform"]);
    for (let i = 2; i <= 5; i++) last = await cycle(ctx, i, i >= 3 ? fail : new Set());
    assert.equal(last.pub.status.services.find((s) => s.id === "actnorth-platform").state, "maintenance");
    assert.equal(last.pub.status.overall, "maintenance");
    assert.equal((await loadIncidents(ctx.dir)).length, 0, "per priežiūrą incidentas nekuriamas");
    last = await cycle(ctx, 8);
    assert.ok(last.pub.maintenance.maintenance[0].status === "completed");
    // nepavykę matavimai per priežiūrą neblogina pasiekiamumo
    const day = await readJson(join(ctx.dir, "daily", `${new Date(T0).toISOString().slice(0, 10)}.json`));
    assert.equal(day.services["actnorth-platform"].fail, 0);
    assert.ok(day.services["actnorth-platform"].maint >= 3);
  } finally {
    await a.cleanup();
    await o.cleanup();
  }
});

test("enqueueEvents: atnaujinimai ribojami (30 min), atidarymas ir išsprendimas – niekada", async () => {
  const a = await tmp();
  try {
    const ev = (type) => ({ type, at: T0, incidentId: "x", serviceIds: ["a"], audience: "public" });
    const w1 = await enqueueEvents(a.dir, [ev("incident.opened"), ev("incident.updated"), ev("incident.updated"), ev("incident.resolved")], T0);
    assert.equal(w1.length, 2, "atnaujinimai iškart po atidarymo praleidžiami");
    const w2 = await enqueueEvents(a.dir, [ev("incident.updated")], T0 + 31 * 60 * 1000);
    assert.equal(w2.length, 1, "po 30 min atnaujinimas praleidžiamas");
  } finally {
    await a.cleanup();
  }
});

test("sugadinti žmonių failai nesugadina ciklo; netinkamas matomumas = vidinis (fail closed)", async () => {
  const a = await tmp();
  const o = await tmp();
  const ctx = { dir: a.dir, out: o.dir };
  const { writeFile, mkdir } = await import("node:fs/promises");
  try {
    for (let i = 0; i < 4; i++) await cycle(ctx, i);
    await mkdir(join(ctx.dir, "maintenance"), { recursive: true });
    await mkdir(join(ctx.dir, "incidents"), { recursive: true });
    await writeFile(join(ctx.dir, "maintenance", "broken.json"), "{ ne json");
    await writeJson(join(ctx.dir, "maintenance", "empty.json"), { id: "x" });
    await writeJson(join(ctx.dir, "incidents", "bad-1.json"), { id: "bad-1", source: "manual", manual: { startedAt: "ne data", services: ["savivaldapro"], impact: "major_outage" } });
    await writeJson(join(ctx.dir, "incidents", "bad-2.json"), { id: "bad-2", source: "auto" });
    await writeJson(join(ctx.dir, "incidents", "typo.json"), { id: "typo", source: "manual", auto: null, manual: { title: { en: "T", lt: "T" }, impact: "partial_outage", services: ["savivaldapro"], startedAt: new Date(T0).toISOString(), visibility: "internl", updates: [{ at: "ne data", status: "identified", body: { en: "a", lt: "b" } }] } });
    const last = await cycle(ctx, 4);
    assert.equal(last.pub.status.overall, "operational", "sugadinti failai nesugriovė ciklo");
    assert.equal(last.pub.incidents.incidents.length, 0, "netinkami įrašai nepaskelbti; „internl“ tapo vidiniu");
    assert.equal(last.pub.maintenance.maintenance.length, 0);
    assert.equal(last.pub.status.services.find((s) => s.id === "savivaldapro").state, "operational", "vidinis incidentas viešos būsenos nekeičia");
  } finally {
    await a.cleanup();
    await o.cleanup();
  }
});

test("publikavimas be naujų patikrų negali pateikti senos būsenos kaip šviežios (status.json ir status.txt)", async () => {
  const a = await tmp();
  const o = await tmp();
  const ctx = { dir: a.dir, out: o.dir };
  try {
    for (let i = 0; i < 6; i++) await cycle(ctx, i);
    // praeina 30 min be patikrų ir be processState – tik perpublikuojama iš išsaugotos būsenos
    const later = T0 + 5 * STEP + 30 * 60 * 1000;
    const pub = await publishAll({ dataDir: ctx.dir, outDir: ctx.out, registry, baseUrl: BASE, now: later });
    assert.equal(pub.status.overall, "unknown");
    for (const s of monitored) assert.equal(pub.status.services.find((x) => x.id === s.id).state, "unknown");
    const txt = await readFile(join(ctx.out, "status.txt"), "utf8");
    assert.match(txt, /Overall: Status unknown/);
    assert.match(txt, /treat every status below as UNKNOWN/);
    assert.ok(!/Overall: All systems operational/.test(txt));
  } finally {
    await a.cleanup();
    await o.cleanup();
  }
});
