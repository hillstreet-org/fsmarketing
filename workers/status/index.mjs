// fsmarketing-status — live service status page for status.fsmarketing.pro
// (HillStreet Domain Architecture v1.0.0).
//
// Performs server-side readiness probes against every public FSMarketing
// service on each request (no stored state, no cache) and renders:
//
//   GET /             -> HTML status page
//   GET /api/status   -> JSON status document (also /status.json)
//   GET /health       -> liveness of the status worker itself
//   GET /ready        -> readiness of the status worker itself
//   GET /version      -> build identity

const SERVICE = "fsmarketing-status";
const VERSION = "1.0.0";
const STANDARD = "HillStreet Domain Architecture v1.0.0";
const PROBE_TIMEOUT_MS = 8000;
const PROBE_ATTEMPTS = 2;
const PROBE_RETRY_DELAY_MS = 400;

const SERVICES = [
  { id: "website", name: "Website (fsmarketing.pro)", url: "https://fsmarketing.pro/", expect: "html" },
  { id: "app", name: "Application (app.fsmarketing.pro)", url: "https://app.fsmarketing.pro/health", expect: "json" },
  { id: "api", name: "REST API (api.fsmarketing.pro)", url: "https://api.fsmarketing.pro/ready", expect: "json" },
  { id: "mcp", name: "MCP (mcp.fsmarketing.pro)", url: "https://mcp.fsmarketing.pro/ready", expect: "json", binding: "MCP" },
  { id: "hooks", name: "Webhooks (hooks.fsmarketing.pro)", url: "https://hooks.fsmarketing.pro/ready", expect: "json", binding: "HOOKS" },
  { id: "docs", name: "Docs (docs.fsmarketing.pro)", url: "https://docs.fsmarketing.pro/health", expect: "json", binding: "DOCS" },
  { id: "admin", name: "Admin (admin.fsmarketing.pro)", url: "https://admin.fsmarketing.pro/health", expect: "json", binding: "WEB" },
  { id: "auth", name: "Auth (auth.fsmarketing.pro)", url: "https://auth.fsmarketing.pro/health", expect: "json", binding: "WEB" },
  { id: "oauth", name: "OAuth (oauth.fsmarketing.pro)", url: "https://oauth.fsmarketing.pro/health", expect: "json", binding: "WEB" },
  { id: "cdn", name: "CDN (cdn.fsmarketing.pro)", url: "https://cdn.fsmarketing.pro/health", expect: "json", binding: "WEB" }
];

async function probe(service, env) {
  const bound = service.binding && env && env[service.binding];
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  try {
    const init = {
      signal: controller.signal,
      headers: { "user-agent": "fsmarketing-status/1.0", accept: service.expect === "html" ? "text/html" : "application/json" },
      cf: { cacheTtl: 0, cacheEverything: false }
    };
    const response = bound ? await bound.fetch(service.url, init) : await fetch(service.url, init);
    clearTimeout(timer);
    const elapsed = Date.now() - started;
    let declared = null;
    let detail = null;
    if (service.expect === "json") {
      try {
        const body = await response.json();
        declared = body.status || null;
        detail = body.checks || null;
      } catch {
        declared = "invalid_body";
      }
    } else {
      const type = response.headers.get("content-type") || "";
      detail = { contentType: type.split(";")[0] };
      if (!type.includes("text/html")) declared = "invalid_body";
    }
    const healthy = response.status === 200 && (declared === null || declared === "ok" || declared === "ready");
    return {
      id: service.id,
      name: service.name,
      url: service.url,
      status: healthy ? "operational" : response.status >= 500 || response.status === 0 ? "outage" : "degraded",
      http: response.status,
      declared: declared,
      checks: detail,
      transport: bound ? "service-binding" : "public-fetch",
      attempts: 1,
      latency_ms: elapsed
    };
  } catch (error) {
    clearTimeout(timer);
    return {
      id: service.id,
      name: service.name,
      url: service.url,
      status: "outage",
      http: 0,
      declared: null,
      error: String(error && error.message ? error.message : error),
      latency_ms: Date.now() - started
    };
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Probes run one at a time and retry once: concurrent worker-to-worker
// subrequests on the same zone intermittently returned 522 from the edge even
// though the target service was healthy (verified by external probes).
async function probeWithRetry(service, env) {
  let last = null;
  for (let attempt = 1; attempt <= PROBE_ATTEMPTS; attempt += 1) {
    const result = await probe(service, env);
    result.attempts = attempt;
    if (result.status === "operational") return result;
    last = result;
    if (attempt < PROBE_ATTEMPTS) await sleep(PROBE_RETRY_DELAY_MS);
  }
  return last;
}

async function collect(env) {
  const results = [];
  for (const service of SERVICES) results.push(await probeWithRetry(service, env));
  const down = results.filter((r) => r.status === "outage").length;
  const degraded = results.filter((r) => r.status === "degraded").length;
  return {
    service: SERVICE,
    version: VERSION,
    standard: STANDARD,
    overall: down > 0 ? "outage" : degraded > 0 ? "degraded" : "operational",
    summary: { operational: results.length - down - degraded, degraded, outage: down, total: results.length },
    checked_at: new Date().toISOString(),
    components: results
  };
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });
}

function esc(value) {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function html(document) {
  const colour = { operational: "#3ecf8e", degraded: "#e8b85a", outage: "#f0687a" };
  const label = { operational: "Operational", degraded: "Degraded", outage: "Outage" };
  const rows = document.components
    .map(
      (c) => `<tr>
<td>${esc(c.name)}</td>
<td><span class="dot" style="background:${colour[c.status]}"></span>${esc(label[c.status])}</td>
<td>${c.status === "outage" ? "—" : esc(c.http)}</td>
<td>${esc(c.latency_ms)} ms</td>
<td><code>${esc(c.declared ?? c.error ?? "—")}</code></td>
</tr>`
    )
    .join("");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="refresh" content="60">
<title>FSMarketing Status — ${esc(label[document.overall] || document.overall)}</title>
<style>
:root{color-scheme:dark}
body{margin:0;background:#0b0d10;color:#d7dde5;font:15px/1.6 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:900px;margin:0 auto;padding:46px 22px 70px}
h1{font-size:26px;color:#fff;margin:0 0 4px;letter-spacing:-.01em}
.sub{color:#8593a2;margin:0 0 26px;font-size:13px}
.banner{border:1px solid #1e2932;border-radius:11px;padding:18px 20px;margin-bottom:22px;background:#0e141a;display:flex;gap:14px;align-items:center}
.banner strong{font-size:18px;color:#fff}
.dot{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:8px}
table{border-collapse:collapse;width:100%;font-size:14px}
th,td{text-align:left;padding:11px 10px;border-bottom:1px solid #1a222a}
th{font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:#8b97a5}
code{font:12.5px/1.5 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:#9fe6dc}
a{color:#6fd3c7;text-decoration:none}
footer{margin-top:30px;color:#69737f;font-size:12px}
</style></head>
<body><main>
<h1>FSMarketing service status</h1>
<p class="sub">Live readiness probes · checked ${esc(document.checked_at)} · auto-refreshes every 60 s</p>
<div class="banner"><span class="dot" style="background:${colour[document.overall]};width:12px;height:12px"></span><div><strong>${esc(label[document.overall] || document.overall)}</strong><div class="sub" style="margin:2px 0 0">${document.summary.operational} of ${document.summary.total} services operational</div></div></div>
<table><tr><th>Service</th><th>Status</th><th>HTTP</th><th>Latency</th><th>Detail</th></tr>${rows}</table>
<footer>fsmarketing-status v${esc(VERSION)} · ${esc(STANDARD)} · JSON: <a href="/api/status">/api/status</a> · <a href="https://docs.fsmarketing.pro">docs</a></footer>
</main></body></html>`;
}

const worker = {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    const environment = env.APP_ENV || "production";

    if (path === "/health" || path === "/live") {
      return jsonResponse({ status: "ok", service: SERVICE, version: VERSION });
    }
    if (path === "/ready") {
      return jsonResponse({ status: "ready", service: SERVICE, version: VERSION, checks: { probes: SERVICES.length }, timestamp: new Date().toISOString() });
    }
    if (path === "/version") {
      return jsonResponse({
        service: SERVICE,
        version: VERSION,
        standard: STANDARD,
        environment,
        status: { base: "https://status.fsmarketing.pro", json: "/api/status", probe_interval: "per request", probe_timeout_ms: PROBE_TIMEOUT_MS }
      });
    }

    if (path === "/api/status" || path === "/status.json") {
      return jsonResponse(await collect(env));
    }

    if (path === "/" && (request.method === "GET" || request.method === "HEAD")) {
      const document = await collect(env);
      return new Response(html(document), {
        status: 200,
        headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" }
      });
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method not allowed", { status: 405, headers: { allow: "GET, HEAD" } });
    }
    return jsonResponse({ error: "not_found" }, 404);
  }
};

export default worker;
