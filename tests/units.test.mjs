import test from "node:test";
import assert from "node:assert/strict";
import { dayClass, summarizeDay } from "../engine/lib/availability.mjs";
import { classifyError, httpCheck, runCheckWithRetries } from "../engine/lib/checks.mjs";
import { validateRegistry } from "../engine/lib/registry.mjs";
import { assertPublicSafe } from "../engine/lib/publish.mjs";
import { confirmSubscription, loadSecret, makeToken, normalizeEmail, readToken, requestSubscription, unsubscribe } from "../engine/lib/subscribers.mjs";
import { appendAudit, verifyAudit } from "../engine/lib/audit.mjs";
import { STEP, T0, res, svc, tmp } from "./helpers.mjs";
import { readFile, writeFile, readdir } from "node:fs/promises";
import { join } from "node:path";

// ---------- Health Check Engine (tinklas pakeistas kaukėmis) ----------
const fakeFetch = (status, body = "") => async () => ({ status, body: { cancel: async () => {} }, text: async () => body });

test("http patikra: 200 -> ok; 503 -> http_status; neteisingas turinys -> body_mismatch", async () => {
  assert.equal((await httpCheck({ url: "https://x.test/" }, { fetch: fakeFetch(200) })).ok, true);
  const bad = await httpCheck({ url: "https://x.test/" }, { fetch: fakeFetch(503) });
  assert.deepEqual([bad.ok, bad.errorClass, bad.statusCode], [false, "http_status", 503]);
  const body = await httpCheck({ url: "https://x.test/", bodyIncludes: "OK" }, { fetch: fakeFetch(200, "nope") });
  assert.equal(body.errorClass, "body_mismatch");
  const json = await httpCheck({ url: "https://x.test/", jsonEquals: { path: "a.status", value: "ok" } }, { fetch: fakeFetch(200, '{"a":{"status":"ok"}}') });
  assert.equal(json.ok, true);
});

test("http patikra: klaidų klasės, be vidinės informacijos", async () => {
  const boom = (code, name = "Error") => async () => { const e = new Error("connect 10.0.0.5:443 failed"); e.name = name; e.cause = { code }; throw e; };
  assert.equal((await httpCheck({ url: "https://x.test/" }, { fetch: boom("ENOTFOUND") })).errorClass, "dns");
  assert.equal((await httpCheck({ url: "https://x.test/" }, { fetch: boom("ECONNREFUSED") })).errorClass, "connect");
  assert.equal((await httpCheck({ url: "https://x.test/" }, { fetch: boom("X", "AbortError") })).errorClass, "timeout");
  assert.equal(classifyError({ cause: { code: "CERT_HAS_EXPIRED" } }), "tls");
  const r = await httpCheck({ url: "https://x.test/" }, { fetch: boom("ECONNREFUSED") });
  assert.ok(!JSON.stringify(r).includes("10.0.0.5"), "klaidos tekstas (su IP) neišsaugomas");
});

test("pakartotinės patikros: sėkmė antru bandymu = ok ir 2 bandymai; visi nepavyksta = 3 bandymai", async () => {
  let n = 0;
  const flaky = async () => (++n < 2 ? { status: 500, body: { cancel: async () => {} } } : { status: 200, body: { cancel: async () => {} } });
  const noWait = { sleep: async () => {} };
  const a = await runCheckWithRetries({ type: "http", url: "https://x.test/" }, { attempts: 3 }, { fetch: flaky, ...noWait });
  assert.deepEqual([a.ok, a.attempts], [true, 2]);
  const b = await runCheckWithRetries({ type: "http", url: "https://x.test/" }, { attempts: 3 }, { fetch: fakeFetch(500), ...noWait });
  assert.deepEqual([b.ok, b.attempts], [false, 3]);
});

// ---------- Availability Calculator ----------
test("dienos klasė: ribos ir duomenų trūkumas nepripildomas", () => {
  const e = (up, slow, fail) => ({ samples: up + slow + fail, up, slow, fail, maint: 0 });
  assert.equal(dayClass(e(288, 0, 0), 300).state, "ok");
  assert.equal(dayClass(e(287, 0, 1), 300).state, "ok"); // 99.65 %
  assert.equal(dayClass(e(276, 0, 12), 300).state, "degraded"); // 95.8 %
  assert.equal(dayClass(e(250, 0, 38), 300).state, "outage"); // 86.8 %
  assert.equal(dayClass(e(200, 88, 0), 300).state, "degraded"); // lėta > 25 %
  assert.deepEqual(dayClass(e(3, 0, 0), 300), { state: "none", uptime: null }, "3 matavimai iš 288 – diena nevertinama");
  assert.deepEqual(dayClass(undefined, 300), { state: "none", uptime: null });
});

test("dienos suvestinė: ciklas = blogiausia patikra; priežiūros ciklai neįskaitomi", () => {
  const s = svc({ probe: { interval: 300, checks: [{ id: "https", type: "http", url: "https://x/", degradedMs: 1000 }, { id: "api", type: "http", url: "https://x/a", impact: "partial" }] } });
  const rs = [res(T0, true), res(T0, true, { c: "api" }), res(T0 + STEP, true), res(T0 + STEP, false, { c: "api" }), res(T0 + 2 * STEP, true, { ms: 2000 }), res(T0 + 2 * STEP, true, { c: "api" })];
  const out = summarizeDay([s], rs, []);
  assert.deepEqual([out.web.up, out.web.slow, out.web.fail], [1, 1, 1]);
  const w = [{ id: "m", services: ["web"], startsAt: new Date(T0 + STEP).toISOString(), endsAt: new Date(T0 + 2 * STEP).toISOString() }];
  const m = summarizeDay([s], rs, w);
  assert.deepEqual([m.web.fail, m.web.maint], [0, 1]);
});

// ---------- Registras ----------
test("registro patikra: nestebima paslauga negali turėti probe; stebima – privalo", () => {
  const base = { groups: [{ id: "g", name: { en: "G", lt: "G" } }] };
  assert.throws(() => validateRegistry({ ...base, services: [svc({ probe: undefined })] }), /be patikrų/);
  assert.throws(() => validateRegistry({ ...base, services: [svc({ monitored: false })] }), /negali turėti probe/);
  assert.throws(() => validateRegistry({ ...base, services: [svc({ publicUrl: "http://x.test" })] }), /https/);
  assert.throws(() => validateRegistry({ ...base, services: [svc(), svc()] }), /pasikartojantis/);
  assert.doesNotThrow(() => validateRegistry({ ...base, services: [svc(), svc({ id: "api", monitored: false, probe: undefined })] }));
});

// ---------- Viešo API saugumas ----------
test("assertPublicSafe: sustabdo IP, vidinius adresus ir slaptų žodžių pėdsakus", () => {
  const reg = { services: [svc({ probe: { interval: 300, checks: [{ id: "i", type: "http", url: "https://core-internal.example.test/health", impact: "major" }] } })] };
  assert.throws(() => assertPublicSafe({ x: "ryšys 10.1.2.3" }, reg), /IP adresas/);
  assert.throws(() => assertPublicSafe({ x: "http://localhost:3000" }, reg), /localhost/);
  assert.throws(() => assertPublicSafe({ x: "DATABASE postgres://u:p@h/db" }, reg), /slapto/);
  assert.throws(() => assertPublicSafe({ x: "see core-internal.example.test" }, reg), /nepaskelbtas adresas/);
  assert.doesNotThrow(() => assertPublicSafe({ x: "https://example.test ok" }, reg));
});

// ---------- Prenumeratos ----------
test("prenumerata: double opt-in, netinkami tokenai, galiojimas, atsisakymas, ribojimas", async () => {
  const a = await tmp();
  try {
    const secret = await loadSecret(a.dir);
    const ids = new Set(["web"]);
    assert.equal(normalizeEmail(" Bob@Example.COM "), "bob@example.com");
    assert.equal(normalizeEmail("not-an-email"), null);
    assert.equal((await requestSubscription(a.dir, secret, { email: "x", locale: "en" }, ids, T0)).accepted, false);

    const r = await requestSubscription(a.dir, secret, { email: "bob@example.com", locale: "xx", services: ["web", "nope"] }, ids, T0);
    assert.equal(r.accepted, true);
    assert.equal(r.locale, "en");
    // nepatvirtintas prenumeratorius laiškų negauna
    const { confirmedRecipients } = await import("../engine/lib/subscribers.mjs");
    assert.equal((await confirmedRecipients(a.dir, ["web"])).length, 0);
    // sugadintas ir netinkamo tipo tokenai
    assert.equal((await confirmSubscription(a.dir, secret, `${r.confirmToken}x`, T0)).ok, false);
    assert.equal((await confirmSubscription(a.dir, secret, makeToken(secret, "unsub", r.subscriberId, 0), T0)).ok, false);
    // pasibaigęs tokenas
    assert.equal((await confirmSubscription(a.dir, secret, r.confirmToken, T0 + 49 * 3600 * 1000)).ok, false);
    // tinkamas
    assert.equal((await confirmSubscription(a.dir, secret, r.confirmToken, T0 + 1000)).ok, true);
    assert.equal((await confirmedRecipients(a.dir, ["web"])).length, 1);
    assert.equal((await confirmedRecipients(a.dir, ["other"])).length, 0, "tik pasirinktų paslaugų prenumeratorius");
    // pakartotinė užklausa nekeičia ir neatskleidžia
    const again = await requestSubscription(a.dir, secret, { email: "bob@example.com", locale: "en" }, ids, T0 + 2000);
    assert.equal(again.accepted, true);
    assert.equal(again.confirmToken, undefined);
    // atsisakymas
    assert.equal((await unsubscribe(a.dir, secret, "bad.token.value")).ok, false);
    assert.equal((await unsubscribe(a.dir, secret, makeToken(secret, "unsub", r.subscriberId, 0))).ok, true);
    assert.equal((await confirmedRecipients(a.dir, ["web"])).length, 0);
    // ribojimas: daugiau nei 3 užklausos per valandą
    let throttled = false;
    for (let i = 0; i < 5; i++) throttled = (await requestSubscription(a.dir, secret, { email: "eve@example.com", locale: "en" }, ids, T0 + i)).throttled === true || throttled;
    assert.equal(throttled, true);
    assert.equal(readToken(secret, "unsub", makeToken(secret, "unsub", "abc", 0), 0), "abc");
  } finally {
    await a.cleanup();
  }
});

// ---------- Audit Log ----------
test("audito grandinė aptinka pakeitimą", async () => {
  const a = await tmp();
  try {
    await appendAudit(a.dir, [{ at: T0, action: "a", subject: "x" }, { at: T0 + 1, action: "b", subject: "y" }]);
    await appendAudit(a.dir, [{ at: T0 + 2, action: "c" }]);
    assert.deepEqual(await verifyAudit(a.dir), { ok: true, count: 3 });
    const f = join(a.dir, "audit", (await readdir(join(a.dir, "audit")))[0]);
    await writeFile(f, (await readFile(f, "utf8")).replace('"action":"b"', '"action":"B"'));
    const v = await verifyAudit(a.dir);
    assert.equal(v.ok, false);
    assert.equal(v.brokenAt, 2);
  } finally {
    await a.cleanup();
  }
});
