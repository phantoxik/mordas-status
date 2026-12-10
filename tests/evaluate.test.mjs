import test from "node:test";
import assert from "node:assert/strict";
import { evaluateService } from "../engine/lib/evaluate.mjs";
import { overallState } from "../engine/lib/states.mjs";
import { STEP, T0, res, seq, svc } from "./helpers.mjs";

const at = (n) => T0 + (n - 1) * STEP; // n-tojo ciklo laikas

test("nejungta paslauga -> not_monitored, net jei yra rezultatų", () => {
  const r = evaluateService(svc({ monitored: false, probe: undefined }), seq("ooo"), { now: at(3) });
  assert.equal(r.state, "not_monitored");
});

test("nėra matavimų -> unknown (no_data), o ne operational", () => {
  const r = evaluateService(svc(), [], { now: T0 });
  assert.equal(r.state, "unknown");
  assert.equal(r.reason, "no_data");
});

test("pasenę matavimai -> unknown (stale_data)", () => {
  const r = evaluateService(svc(), seq("ooo"), { now: at(3) + 20 * 60 * 1000 });
  assert.equal(r.state, "unknown");
  assert.equal(r.reason, "stale_data");
});

test("sveikas -> operational ir fiksuojamas atsakymo laikas", () => {
  const r = evaluateService(svc(), seq("oooo"), { now: at(4) });
  assert.equal(r.state, "operational");
  assert.equal(r.latencyMs, 200);
  assert.equal(r.lastCheckedAt, at(4));
});

test("vienas nepavykęs ciklas dar nėra sutrikimas (klaidingų pranešimų mažinimas)", () => {
  const r = evaluateService(svc(), seq("oox"), { now: at(3) });
  assert.equal(r.state, "operational");
  assert.equal(r.suspect, true);
});

test("du nepavykę ciklai iš eilės -> major_outage, pradžia = pirmas nepavykęs", () => {
  const r = evaluateService(svc(), seq("ooxx"), { now: at(4) });
  assert.equal(r.state, "major_outage");
  assert.equal(r.failingSince, at(3));
});

test("mirgėjimas (3 iš 6 nepavykę, ne iš eilės) -> partial_outage", () => {
  const r = evaluateService(svc(), seq("xoxoxo"), { now: at(6) });
  assert.equal(r.state, "partial_outage");
});

test("trys lėti ciklai -> degraded; vienas lėtas -> operational", () => {
  assert.equal(evaluateService(svc(), seq("ooss"), { now: at(4) }).state, "operational");
  assert.equal(evaluateService(svc(), seq("osss"), { now: at(4) }).state, "degraded");
});

test("atsigavimas patvirtinamas: reikia 2 sėkmingų ciklų iš eilės", () => {
  const prev = { state: "major_outage", since: at(4) };
  const one = evaluateService(svc(), seq("ooxxo"), { now: at(5), prev });
  assert.equal(one.state, "major_outage");
  assert.equal(one.reason, "recovering");
  const two = evaluateService(svc(), seq("ooxxoo"), { now: at(6), prev });
  assert.equal(two.state, "operational");
});

test("priežiūros langas -> maintenance", () => {
  const w = { id: "m1", services: ["web"], startsAt: new Date(at(1)).toISOString(), endsAt: new Date(at(10)).toISOString() };
  const r = evaluateService(svc(), seq("ooxx"), { now: at(4), maintenance: [w] });
  assert.equal(r.state, "maintenance");
});

test("atšauktas priežiūros langas neturi įtakos", () => {
  const w = { id: "m1", status: "canceled", services: ["web"], startsAt: new Date(at(1)).toISOString(), endsAt: new Date(at(10)).toISOString() };
  assert.equal(evaluateService(svc(), seq("ooo"), { now: at(3), maintenance: [w] }).state, "operational");
});

test("keli stebėjimo taškai: vienas mato nelaimę, kitas ne -> partial_outage; abu -> major_outage", () => {
  const a = seq("ooxx", T0, { v: "a" });
  const b = seq("oooo", T0, { v: "b" });
  assert.equal(evaluateService(svc(), [...a, ...b], { now: at(4), expectedVantages: 2 }).state, "partial_outage");
  const b2 = seq("ooxx", T0, { v: "b" });
  assert.equal(evaluateService(svc(), [...a, ...b2], { now: at(4), expectedVantages: 2 }).state, "major_outage");
});

test("vieno taško duomenys pasenę, kito šviežūs -> naudojami šviežūs", () => {
  const stale = seq("oo", T0, { v: "a" });
  const fresh = seq("oooooo", T0, { v: "b" });
  const r = evaluateService(svc(), [...stale, ...fresh], { now: at(6), expectedVantages: 2 });
  assert.equal(r.state, "operational");
  assert.equal(r.vantages.fresh, 1);
});

test("antrinė (partial) patikra nepavyksta -> partial_outage, ne major", () => {
  const s = svc({ probe: { interval: 300, checks: [
    { id: "https", type: "http", url: "https://example.test/", impact: "major" },
    { id: "api", type: "http", url: "https://example.test/api", impact: "partial" },
  ] } });
  const rs = [];
  for (let i = 0; i < 4; i++) {
    rs.push(res(T0 + i * STEP, true));
    rs.push(res(T0 + i * STEP, false, { c: "api" }));
  }
  assert.equal(evaluateService(s, rs, { now: T0 + 3 * STEP }).state, "partial_outage");
});

test("patarimo (advisory) patikra nekeičia viešos būsenos, bet pateikia patarimą administratoriams", () => {
  const s = svc({ probe: { interval: 300, checks: [
    { id: "https", type: "http", url: "https://example.test/", impact: "major" },
    { id: "tls", type: "tls", host: "example.test", impact: "advisory" },
  ] } });
  const rs = [res(T0, true), res(T0, true, { c: "tls", adv: "cert_expiring" })];
  const r = evaluateService(s, rs, { now: T0 });
  assert.equal(r.state, "operational");
  assert.deepEqual(r.advisories, ["cert_expiring"]);
});

test("bendra būsena: negalima rodyti „operational“, jei bent viena stebima paslauga Unknown", () => {
  assert.equal(overallState(["operational", "unknown", "not_monitored"]), "unknown_some");
  assert.equal(overallState(["unknown", "unknown"]), "unknown");
  assert.equal(overallState(["not_monitored", "not_monitored"]), "not_monitored");
  assert.equal(overallState(["operational", "operational", "not_monitored"]), "operational");
  assert.equal(overallState(["operational", "degraded", "unknown"]), "degraded");
  assert.equal(overallState(["operational", "major_outage"]), "major_outage");
  assert.equal(overallState(["operational", "maintenance"]), "maintenance");
});
