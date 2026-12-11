// "Drill": visos grandinės bandymas su TIKRAIS tinklo užklausomis, bet laikinuose aplankuose (viešų duomenų neliečia).
// Imituojamas dirbtinis sutrikimas (neegzistuojantis domenas), tada atkūrimas. Tikrina: patikrą, patvirtinimą,
// incidento atidarymą, viešą API, RSS, status.txt, laišką prenumeratoriui (dry-run), atkūrimą, trukmę, pasenimą ir auditą.
// Paleidimas: node engine/cli.mjs drill  (vietoje arba GitHub Actions: workflow „drill“).
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadIncidents, processState, publishAll, runProbes } from "./cycle.mjs";
import { validateRegistry } from "./registry.mjs";
import { verifyAudit } from "./audit.mjs";
import { confirmSubscription, loadSecret, requestSubscription } from "./subscribers.mjs";
import { deliverOutbox, dryRunProvider } from "./notify.mjs";
import { readJson } from "./util.mjs";

const STEP = 5 * 60 * 1000;

export async function runDrill({ log = console.log, healthyUrl = "https://status.mordas.lt/", failingUrl = "https://drill-nonexistent.invalid/" } = {}) {
  const results = [];
  const check = (name, ok, detail = "") => {
    results.push({ name, ok: Boolean(ok) });
    log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` – ${detail}` : ""}`);
  };
  const dir = await mkdtemp(join(tmpdir(), "status-drill-data-"));
  const out = await mkdtemp(join(tmpdir(), "status-drill-out-"));
  try {
    const registry = {
      version: 1,
      groups: [{ id: "drill", name: { en: "Drill", lt: "Bandymas" } }],
      services: [
        {
          id: "drill-service",
          group: "drill",
          name: { en: "Drill service", lt: "Bandymo paslauga" },
          description: { en: "Synthetic service for the end-to-end drill", lt: "Dirbtinė paslauga bandymui" },
          publicUrl: "https://status.mordas.lt",
          monitored: true,
          probe: { interval: 300, retry: { attempts: 3, retryDelaysMs: [500, 1000] }, checks: [{ id: "https", type: "http", url: failingUrl, expectStatus: [200], timeoutMs: 8000, degradedMs: 3000, impact: "major" }] },
        },
      ],
    };
    validateRegistry(registry);
    const base = "https://status.example.test";
    const secret = await loadSecret(dir);
    const t0 = Date.now();
    const sub = await requestSubscription(dir, secret, { email: "drill@example.test", locale: "en", services: [] }, new Set(["drill-service"]), t0);
    await confirmSubscription(dir, secret, sub.confirmToken, t0 + 1000);

    const cycle = async (i, url) => {
      registry.services[0].probe.checks[0].url = url;
      const now = t0 + i * STEP;
      await runProbes({ dataDir: dir, registry, vantage: "drill", now });
      const r = await processState({ dataDir: dir, registry, now });
      const pub = await publishAll({ dataDir: dir, outDir: out, registry, baseUrl: base, now });
      return { now, r, pub };
    };
    const state = (c) => c.pub.status.services[0].state;
    const mails = async () => (await readdir(join(dir, "outbox", "dry-run")).catch(() => [])).length;
    const prov = dryRunProvider(dir);

    // 1) pirmas nepavykęs ciklas: incidento dar nėra
    let c = await cycle(0, failingUrl);
    const raw = (await readFile(join(dir, "checks", `${new Date(t0).toISOString().slice(0, 10)}.jsonl`), "utf8")).trim().split("\n").map((l) => JSON.parse(l));
    check("tikra patikra: nepasiekiamas domenas užfiksuotas kaip nepavykęs, klaidos klasė be teksto", raw.length >= 1 && raw[0].ok === false && typeof raw[0].ec === "string" && !JSON.stringify(raw[0]).includes("invalid"), `klasė=${raw[0]?.ec}, bandymų=${raw[0]?.att}`);
    check("1 nepavykęs ciklas dar nekuria incidento", (await loadIncidents(dir)).length === 0 && state(c) === "operational");

    // 2) antras nepavykęs: patvirtintas sutrikimas
    c = await cycle(1, failingUrl);
    const inc = await loadIncidents(dir);
    check("2 nepavykę ciklai: Major Outage ir atidarytas incidentas", state(c) === "major_outage" && inc.length === 1 && inc[0].auto.status === "investigating");
    check("viešas status.json: bendra būsena ir aktyvus incidentas", c.pub.status.overall === "major_outage" && c.pub.status.activeIncidents.length === 1);
    check("incidentas viešame incidents.json be vidinių duomenų", JSON.stringify(c.pub.incidents).includes(inc[0].id) && !JSON.stringify(c.pub).includes("drill-nonexistent"));
    const feed = await readFile(join(out, "feed.xml"), "utf8");
    check("RSS turi incidentą", feed.includes(inc[0].id) && feed.includes("<item>"));
    const txt = await readFile(join(out, "status.txt"), "utf8");
    check("status.txt rodo Major Outage ir pasenimo taisyklę", /Overall: Major outage/.test(txt) && /treat every status below as UNKNOWN/.test(txt));
    await deliverOutbox({ dataDir: dir, provider: prov, pub: c.pub, baseUrl: base, secret, now: c.now });
    const m1 = await mails();
    const mail = m1 ? await readJson(join(dir, "outbox", "dry-run", (await readdir(join(dir, "outbox", "dry-run")))[0])) : null;
    check("prenumeratorius pasiekia laiškas apie incidentą (dry-run)", m1 >= 1 && mail?.to === "drill@example.test" && /\[MORDAS Status\]/.test(mail?.subject ?? ""), mail?.subject);

    // 3) paslauga atsigauna: pirmas sėkmingas ciklas dar nepatvirtina
    c = await cycle(2, healthyUrl);
    check("1 sėkmingas ciklas dar nepatvirtina atsigavimo", state(c) === "major_outage");
    // 4) antras sėkmingas: atkurta
    c = await cycle(3, healthyUrl);
    const inc2 = await loadIncidents(dir);
    check("2 sėkmingi ciklai: Operational ir incidentas išspręstas", state(c) === "operational" && inc2[0].auto.status === "resolved");
    check("incidento trukmė = nuo pirmo nepavykusio iki patvirtinto atkūrimo", c.pub.incidents.incidents[0].durationSec === 3 * 300, `${c.pub.incidents.incidents[0].durationSec} s`);
    await deliverOutbox({ dataDir: dir, provider: prov, pub: c.pub, baseUrl: base, secret, now: c.now });
    check("prenumeratorius pasiekia laiškas apie išsprendimą", (await mails()) > m1);

    // 5) pasenimas: patikros sustoja
    const later = c.now + 20 * 60 * 1000;
    const stale = await publishAll({ dataDir: dir, outDir: out, registry, baseUrl: base, now: later });
    check("sustojus patikroms po 20 min. rodoma Unknown, ne Operational", stale.status.overall === "unknown" && stale.status.services[0].state === "unknown");

    // 6) auditas
    const audit = await verifyAudit(dir);
    check("audito grandinė tvarkinga ir turi įrašų", audit.ok && audit.count >= 3, `${audit.count} įrašų`);
  } finally {
    await rm(dir, { recursive: true, force: true });
    await rm(out, { recursive: true, force: true });
  }
  const failed = results.filter((r) => !r.ok);
  log(`\n${failed.length === 0 ? "VISI BANDYMAI PRAĖJO" : `NEPAVYKO: ${failed.length}`} (${results.length - failed.length}/${results.length})`);
  return { ok: failed.length === 0, results };
}
