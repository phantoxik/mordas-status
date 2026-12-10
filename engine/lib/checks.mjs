// Health Check Engine: vienas patikrinimas = vienas rezultatas. Čia nėra jokių sprendimų apie būseną.
// Į rezultatą nepatenka klaidų tekstai, IP adresai ar antraštės – tik klaidos klasė (viešai saugu).
import tls from "node:tls";
import { sleep } from "./util.mjs";

const UA = "MORDAS-Status-Probe/1.0 (+https://status.mordas.lt)";

export function classifyError(err) {
  const code = (err && (err.cause?.code || err.code)) || "";
  const name = (err && err.name) || "";
  if (name === "AbortError" || name === "TimeoutError" || code === "ETIMEDOUT" || code === "UND_ERR_CONNECT_TIMEOUT") return "timeout";
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") return "dns";
  if (code === "ECONNREFUSED" || code === "ECONNRESET" || code === "EHOSTUNREACH" || code === "ENETUNREACH" || code === "UND_ERR_SOCKET") return "connect";
  if (/CERT|SSL|TLS|SELF_SIGNED|UNABLE_TO_VERIFY/i.test(String(code))) return "tls";
  return "other";
}

function statusOk(status, expect) {
  if (Array.isArray(expect) && expect.length > 0) return expect.includes(status);
  return status >= 200 && status < 400;
}

/** JSON kelio skaitymas: "a.b.c". */
function jsonPath(obj, path) {
  return path.split(".").reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

/**
 * HTTP/HTTPS/API patikra.
 * check: { url, method?, timeoutMs?, expectStatus?, bodyIncludes?, jsonEquals?: { path, value } }
 * deps.fetch leidžia testuose pakeisti tinklą.
 */
export async function httpCheck(check, deps = {}) {
  const doFetch = deps.fetch ?? globalThis.fetch;
  const timeoutMs = check.timeoutMs ?? 10000;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const t0 = performance.now();
  try {
    const res = await doFetch(check.url, {
      method: check.method ?? "GET",
      redirect: "follow",
      signal: ctrl.signal,
      headers: { "user-agent": UA, accept: "text/html,application/json;q=0.9,*/*;q=0.8", "cache-control": "no-cache" },
    });
    const latencyMs = Math.round(performance.now() - t0);
    let ok = statusOk(res.status, check.expectStatus);
    let errorClass = ok ? undefined : "http_status";
    if (ok && (check.bodyIncludes || check.jsonEquals)) {
      const text = (await res.text()).slice(0, 256 * 1024);
      if (check.bodyIncludes && !text.includes(check.bodyIncludes)) {
        ok = false;
        errorClass = "body_mismatch";
      }
      if (ok && check.jsonEquals) {
        try {
          const v = jsonPath(JSON.parse(text), check.jsonEquals.path);
          if (v !== check.jsonEquals.value) {
            ok = false;
            errorClass = "body_mismatch";
          }
        } catch {
          ok = false;
          errorClass = "body_mismatch";
        }
      }
    } else {
      try {
        await res.body?.cancel();
      } catch {
        /* nesvarbu */
      }
    }
    return { ok, latencyMs, statusCode: res.status, errorClass };
  } catch (err) {
    return { ok: false, latencyMs: Math.round(performance.now() - t0), errorClass: classifyError(err) };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * TLS sertifikato galiojimas. Grandinė tikrinama įprastai (patikrinimas neišjungtas): negaliojantis ar nepatikimas
 * sertifikatas baigia jungtį klaida su klase "tls" – ir tai yra ok=false (naršyklės rodytų klaidą).
 */
export function tlsCheck(check, deps = {}) {
  const connect = deps.tlsConnect ?? tls.connect;
  const timeoutMs = check.timeoutMs ?? 10000;
  return new Promise((resolve) => {
    const t0 = performance.now();
    let done = false;
    const finish = (r) => {
      if (done) return;
      done = true;
      try {
        socket.destroy();
      } catch {
        /* nesvarbu */
      }
      resolve({ latencyMs: Math.round(performance.now() - t0), ...r });
    };
    const socket = connect({ host: check.host, port: check.port ?? 443, servername: check.host, timeout: timeoutMs }, () => {
      const cert = socket.getPeerCertificate();
      if (!cert || !cert.valid_to) return finish({ ok: false, errorClass: "tls" });
      const daysLeft = Math.floor((Date.parse(cert.valid_to) - Date.now()) / 86400000);
      if (socket.authorized !== true || daysLeft < 0) return finish({ ok: false, errorClass: "tls", daysLeft });
      const warn = check.warnDays ?? 14;
      finish({ ok: true, daysLeft, advisory: daysLeft < warn ? "cert_expiring" : undefined });
    });
    socket.on("timeout", () => finish({ ok: false, errorClass: "timeout" }));
    socket.on("error", (e) => finish({ ok: false, errorClass: classifyError(e) }));
  });
}

/** Vienas ciklas vienam patikrinimui: iki `attempts` bandymų (pakartotinės patikros prieš laikant, kad nepavyko). */
export async function runCheckWithRetries(check, policy = {}, deps = {}) {
  const attempts = Math.max(1, policy.attempts ?? 3);
  const delays = policy.retryDelaysMs ?? [5000, 15000];
  let last;
  let used = 0;
  for (let i = 0; i < attempts; i++) {
    used = i + 1;
    last = check.type === "tls" ? await tlsCheck(check, deps) : await httpCheck(check, deps);
    if (last.ok) break;
    if (i < attempts - 1) await (deps.sleep ?? sleep)(delays[Math.min(i, delays.length - 1)] ?? 5000);
  }
  return { ...last, attempts: used };
}
