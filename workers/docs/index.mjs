// fsmarketing-docs — developer documentation site for docs.fsmarketing.pro
// (HillStreet Domain Architecture v1.0.0).
//
// Self-contained worker: renders the documentation pages from the live
// OpenAPI document served by fsmarketing-api, so the reference can never drift
// from the deployed API surface.
//
//   GET /            -> overview + endpoint map
//   GET /api         -> REST reference (rendered from https://api.fsmarketing.pro/openapi.json)
//   GET /mcp         -> MCP endpoint, transport and authentication
//   GET /webhooks    -> inbound / outbound webhook gateway contract
//   GET /health      -> liveness
//   GET /ready       -> readiness
//   GET /version     -> build identity

const SERVICE = "fsmarketing-docs";
const VERSION = "1.0.0";
const STANDARD = "HillStreet Domain Architecture v1.0.0";
const API_BASE = "https://api.fsmarketing.pro";
const MCP_BASE = "https://mcp.fsmarketing.pro";
const HOOKS_BASE = "https://hooks.fsmarketing.pro";
const STATUS_URL = "https://status.fsmarketing.pro";

const NAV = [
  ["/", "Overview"],
  ["/api", "REST API"],
  ["/mcp", "MCP"],
  ["/webhooks", "Webhooks"]
];

const CSS = `
:root{color-scheme:dark}
*{box-sizing:border-box}
body{margin:0;background:#0b0d10;color:#d7dde5;font:15px/1.65 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}
a{color:#6fd3c7;text-decoration:none}
a:hover{text-decoration:underline}
.wrap{display:grid;grid-template-columns:230px minmax(0,1fr);min-height:100vh}
aside{border-right:1px solid #1c2229;padding:24px 18px;position:sticky;top:0;align-self:start;height:100vh}
.brand{font-weight:700;color:#fff;letter-spacing:.01em;margin-bottom:2px}
.brand small{display:block;font-weight:400;color:#7d8896;font-size:12px;margin-top:4px}
nav{margin-top:22px;display:flex;flex-direction:column;gap:2px}
nav a{padding:7px 10px;border-radius:7px;color:#aeb8c4}
nav a.on{background:#141b22;color:#fff}
nav a:hover{background:#111820;text-decoration:none}
main{padding:38px 46px 70px;max-width:1000px}
h1{font-size:28px;margin:0 0 6px;color:#fff;letter-spacing:-.01em}
h2{font-size:18px;margin:34px 0 10px;color:#fff;border-bottom:1px solid #1c2229;padding-bottom:7px}
h3{font-size:15px;margin:20px 0 8px;color:#e7edf4}
p{margin:0 0 12px;color:#c2ccd7}
.lead{color:#93a0ae;margin-bottom:24px}
code{font:13px/1.5 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;background:#11171e;border:1px solid #1d2630;border-radius:5px;padding:1px 6px;color:#9fe6dc}
pre{background:#0f151b;border:1px solid #1c2630;border-radius:9px;padding:14px 16px;overflow-x:auto}
pre code{background:none;border:0;padding:0;color:#c8d3de}
table{border-collapse:collapse;width:100%;margin:10px 0 18px;font-size:14px}
th,td{text-align:left;padding:8px 10px;border-bottom:1px solid #1a222a;vertical-align:top}
th{color:#8b97a5;font-weight:600;font-size:12px;text-transform:uppercase;letter-spacing:.05em}
.badge{display:inline-block;font-size:11px;font-weight:700;letter-spacing:.04em;border-radius:5px;padding:2px 7px;margin-right:5px}
.get{background:#12312c;color:#6fe0c8}.post{background:#122c3e;color:#7cc4f5}.patch{background:#33290f;color:#e8c26a}.delete{background:#36161b;color:#f08b93}
.pill{display:inline-block;border:1px solid #24303a;border-radius:99px;padding:3px 10px;font-size:12px;color:#9fb0c0;margin:0 6px 6px 0}
.card{border:1px solid #1c2630;border-radius:10px;padding:16px 18px;margin:12px 0;background:#0e141a}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px;margin:14px 0 6px}
footer{margin-top:44px;color:#69737f;font-size:12px;border-top:1px solid #1c2229;padding-top:14px}
@media(max-width:820px){.wrap{grid-template-columns:1fr}aside{position:static;height:auto;border-right:0;border-bottom:1px solid #1c2229}nav{flex-direction:row;flex-wrap:wrap}main{padding:26px 20px 60px}}
`;

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });
}

function layout(active, title, body) {
  const links = NAV.map(
    ([href, label]) => `<a href="${href}" class="${href === active ? "on" : ""}">${esc(label)}</a>`
  ).join("");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} — FSMarketing Docs</title>
<meta name="description" content="FSMarketing developer documentation: REST API, MCP endpoint, webhook gateway and standard domains.">
<style>${CSS}</style></head>
<body><div class="wrap">
<aside>
  <div class="brand">FSMarketing Docs<small>${esc(STANDARD)}</small></div>
  <nav>${links}
    <a href="${API_BASE}/docs">API reference ↗</a>
    <a href="${API_BASE}/openapi.json">OpenAPI 3.1 ↗</a>
    <a href="${STATUS_URL}/">Status ↗</a>
  </nav>
</aside>
<main>${body}
<footer>fsmarketing-docs v${esc(VERSION)} · ${esc(STANDARD)} · <a href="${API_BASE}/health">api health</a> · <a href="${MCP_BASE}/health">mcp health</a> · <a href="${HOOKS_BASE}/health">hooks health</a></footer>
</main></div></body></html>`;
}

const BODY = {
  "/": () => `
<h1>FSMarketing developer documentation</h1>
<p class="lead">One domain, one convention: <code>https://fsmarketing.pro</code> and its service hostnames. REST under <code>api.</code>, MCP under <code>mcp.</code>, webhooks under <code>hooks.</code>, docs under <code>docs.</code> and status under <code>status.</code></p>
<h2>Service hostnames</h2>
<table>
<tr><th>Hostname</th><th>Role</th><th>Health</th></tr>
<tr><td><a href="https://fsmarketing.pro">fsmarketing.pro</a></td><td>Public application (apex, canonical)</td><td><a href="${API_BASE}/health">/health</a></td></tr>
<tr><td><a href="https://www.fsmarketing.pro">www.fsmarketing.pro</a></td><td>301 canonical redirect to apex</td><td>—</td></tr>
<tr><td><a href="https://app.fsmarketing.pro">app.fsmarketing.pro</a></td><td>Application</td><td><a href="${API_BASE}/health">/health</a></td></tr>
<tr><td><a href="${API_BASE}">api.fsmarketing.pro</a></td><td>REST API (v1)</td><td><a href="${API_BASE}/health">/health</a> · <a href="${API_BASE}/ready">/ready</a> · <a href="${API_BASE}/version">/version</a></td></tr>
<tr><td><a href="${MCP_BASE}/mcp">mcp.fsmarketing.pro</a></td><td>MCP (Streamable HTTP)</td><td><a href="${MCP_BASE}/health">/health</a> · <a href="${MCP_BASE}/ready">/ready</a> · <a href="${MCP_BASE}/version">/version</a></td></tr>
<tr><td><a href="${HOOKS_BASE}">hooks.fsmarketing.pro</a></td><td>Webhook gateway</td><td><a href="${HOOKS_BASE}/health">/health</a> · <a href="${HOOKS_BASE}/ready">/ready</a> · <a href="${HOOKS_BASE}/version">/version</a></td></tr>
<tr><td><a href="https://docs.fsmarketing.pro">docs.fsmarketing.pro</a></td><td>This documentation site</td><td><a href="/health">/health</a></td></tr>
<tr><td><a href="${STATUS_URL}">status.fsmarketing.pro</a></td><td>Live service status</td><td><a href="${STATUS_URL}/health">/health</a></td></tr>
</table>
<h2>Quick start</h2>
<div class="card">
<p><strong>1. Authenticate.</strong> Send <code>Authorization: Bearer &lt;Clerk session JWT&gt;</code> or an FSMarketing agent token (<code>fsm_…</code>). Discovery: <a href="${API_BASE}/v1/auth"><code>GET /v1/auth</code></a>.</p>
<p><strong>2. Call the API.</strong> <code>GET ${API_BASE}/v1/products</code> — collections accept <code>limit</code> (1–100) and <code>cursor</code>.</p>
<p><strong>3. Or use MCP.</strong> <code>POST ${MCP_BASE}/mcp</code> with the same bearer token; OAuth metadata at <code>${MCP_BASE}/.well-known/oauth-protected-resource/mcp</code>.</p>
</div>
<div class="grid">
  <div class="card"><h3>REST API</h3><p>Versioned resources under <code>/v1</code>, health probes outside the version prefix.</p><a href="/api">Reference →</a></div>
  <div class="card"><h3>MCP</h3><p>Streamable HTTP endpoint with Clerk-verified OAuth and a private backend service.</p><a href="/mcp">Details →</a></div>
  <div class="card"><h3>Webhooks</h3><p>Signed inbound events for GitHub, TikTok, Zapier, Apify and Cloudflare; outbound dispatch.</p><a href="/webhooks">Details →</a></div>
</div>`,

  "/api": (openapi) => {
    if (!openapi) {
      return `<h1>REST API</h1><p class="lead">The live OpenAPI document could not be loaded from <code>${API_BASE}/openapi.json</code> at render time. Open it directly: <a href="${API_BASE}/openapi.json">${API_BASE}/openapi.json</a>.</p>`;
    }
    const groups = {};
    for (const [path, ops] of Object.entries(openapi.paths || {})) {
      const section = path.startsWith("/v1/") ? path.split("/")[2].split("{")[0] : "Service";
      (groups[section] ||= []).push([path, ops]);
    }
    const order = ["Service", "auth", "products", "jobs", "videos", "assets", "agent-tokens", "ai", "imports", "exports"];
    const keys = Object.keys(groups).sort((a, b) => {
      const ia = order.indexOf(a), ib = order.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
    });
    const sections = keys
      .map((section) => {
        const rows = groups[section]
          .map(([path, ops]) => {
            const methods = Object.keys(ops)
              .map((m) => `<span class="badge ${m}">${esc(m.toUpperCase())}</span><br>${esc(ops[m].summary || "")}`)
              .join("<hr style='border:0;margin:4px 0'>");
            return `<tr><td>${methods}</td><td><code>${esc(path)}</code></td></tr>`;
          })
          .join("");
        return `<h2>${esc(section === "Service" ? "Service endpoints" : section)}</h2><table><tr><th>Method</th><th>Path</th></tr>${rows}</table>`;
      })
      .join("");
    return `<h1>REST API</h1>
<p class="lead">Base URL <code>${API_BASE}</code> · API version <code>${esc(openapi.info?.version || "")}</code> · OpenAPI <code>${esc(openapi.openapi || "")}</code>. Rendered live from <a href="${API_BASE}/openapi.json">/openapi.json</a>.</p>
<h2>Authentication</h2>
<p>${esc(openapi.info?.description || "")}</p>
<p>Schemes: ${Object.entries(openapi.components?.securitySchemes || {})
      .map(([k, v]) => `<span class="pill">${esc(k)} — ${esc(v.bearerFormat || v.scheme || v.type)}</span>`)
      .join("")}</p>
<h2>Conventions</h2>
<ul>
<li>No redundant <code>/api</code> prefix: resource routes live at <code>/v1/…</code> (<code>/api/v1/…</code> remains a legacy alias).</li>
<li>Health endpoints stay outside the version prefix: <code>/health</code>, <code>/ready</code>, <code>/version</code>.</li>
<li>Collections accept <code>limit</code> (1–100) and <code>cursor</code>; validation failures return <code>422</code>, missing resources <code>404</code>, unauthenticated calls <code>401</code>.</li>
</ul>
${sections}`;
  },

  "/mcp": () => `
<h1>MCP server</h1>
<p class="lead">Model Context Protocol over <strong>Streamable HTTP</strong> at <code>${MCP_BASE}/mcp</code>.</p>
<table>
<tr><th>Endpoint</th><th>Purpose</th></tr>
<tr><td><code>POST /mcp</code></td><td>JSON-RPC requests (<code>initialize</code>, <code>tools/list</code>, <code>tools/call</code>, …)</td></tr>
<tr><td><code>GET /mcp</code></td><td>SSE stream for server notifications</td></tr>
<tr><td><code>DELETE /mcp</code></td><td>Terminate a session</td></tr>
<tr><td><code>GET /.well-known/oauth-protected-resource/mcp</code></td><td>OAuth protected-resource metadata</td></tr>
<tr><td><code>GET /health</code> · <code>/ready</code> · <code>/version</code></td><td>Service probes (no authentication)</td></tr>
</table>
<h2>Authentication</h2>
<p>Requests need <code>Authorization: Bearer &lt;Clerk access token&gt;</code> minted for the resource <code>${MCP_BASE}/mcp</code> by the authorization server <code>https://clerk.fsmarketing.pro</code>. Unauthenticated requests receive <code>401</code> with a <code>WWW-Authenticate</code> challenge pointing at the protected-resource metadata.</p>
<pre><code>GET ${MCP_BASE}/.well-known/oauth-protected-resource/mcp
# {"resource":"${MCP_BASE}/mcp","authorization_servers":["https://clerk.fsmarketing.pro"],"bearer_methods_supported":["header"]}</code></pre>
<h2>Separate from REST</h2>
<p>The MCP hostname is served by <code>fsmarketing-mcp-gateway</code>, which verifies the token and forwards the request over a service binding to the private <code>fsmarketing-mcp</code> service. No REST route is exposed here, and the gateway is not reachable without a valid token.</p>
<p>Related: <a href="/api">REST API</a> · <a href="${API_BASE}/v1/auth">/v1/auth</a></p>`,

  "/webhooks": () => `
<h1>Webhook gateway</h1>
<p class="lead">Signed event intake and outbound dispatch at <code>${HOOKS_BASE}</code>.</p>
<table>
<tr><th>Endpoint</th><th>Behaviour</th></tr>
<tr><td><code>POST /v1/inbound/github</code></td><td>GitHub delivery events (<code>X-Hub-Signature-256</code>)</td></tr>
<tr><td><code>POST /v1/inbound/tiktok</code></td><td>TikTok events</td></tr>
<tr><td><code>POST /v1/inbound/zapier</code></td><td>Zapier webhook payloads</td></tr>
<tr><td><code>POST /v1/inbound/apify</code></td><td>Apify actor completion events</td></tr>
<tr><td><code>POST /v1/inbound/cloudflare</code></td><td>Cloudflare notifications</td></tr>
<tr><td><code>POST /v1/outbound</code></td><td>Queue an outbound event; returns <code>202</code> with a dispatch id</td></tr>
<tr><td><code>GET /health</code> · <code>/ready</code> · <code>/version</code></td><td>Service probes</td></tr>
</table>
<h2>Processing contract</h2>
<ul>
<li><strong>Signature verification</strong> — each provider has its own secret binding (<code>GITHUB_WEBHOOK_SECRET</code>, <code>TIKTOK_WEBHOOK_SECRET</code>, <code>ZAPIER_WEBHOOK_SECRET</code>, <code>APIFY_WEBHOOK_SECRET</code>, <code>CLOUDFLARE_WEBHOOK_SECRET</code>). Unconfigured providers answer <code>503 provider_not_configured</code>; bad signatures answer <code>401 invalid_signature</code>.</li>
<li><strong>Replay protection</strong> — timestamps outside a 300-second window are rejected with <code>401 replay_protection</code>.</li>
<li><strong>Idempotency</strong> — delivery ids are recorded in KV for 24 hours; duplicates answer <code>200</code> with <code>duplicate: true</code>.</li>
<li><strong>Durable intake</strong> — accepted payloads are stored in R2 under <code>events/inbound/{provider}/{date}/{deliveryId}.json</code>; outbound dispatches under <code>events/outbound/{dispatchId}.json</code>. Work is processed asynchronously.</li>
<li><strong>Limits</strong> — request bodies above 1 MiB are rejected with <code>413</code>; unexpected content types answer <code>415</code>.</li>
</ul>
<pre><code>POST ${HOOKS_BASE}/v1/inbound/github
202 {"received":true,"duplicate":false,"deliveryId":"…","provider":"github","receivedAt":"…"}</code></pre>`
};

async function loadOpenapi() {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const response = await fetch(`${API_BASE}/openapi.json`, {
      signal: controller.signal,
      headers: { accept: "application/json", "user-agent": "fsmarketing-docs/1.0" }
    });
    clearTimeout(timer);
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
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
      return jsonResponse({ status: "ready", service: SERVICE, version: VERSION, checks: { openapi: "optional" }, timestamp: new Date().toISOString() });
    }
    if (path === "/version") {
      return jsonResponse({
        service: SERVICE,
        version: VERSION,
        standard: STANDARD,
        environment,
        docs: { base: "https://docs.fsmarketing.pro", pages: ["/", "/api", "/mcp", "/webhooks"] }
      });
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method not allowed", { status: 405, headers: { allow: "GET, HEAD" } });
    }

    const render = BODY[path];
    if (!render) {
      return new Response(layout("", "Not found", `<h1>Page not found</h1><p class="lead"><code>${esc(path)}</code> is not a documentation page. Try the <a href="/">overview</a>.</p>`), {
        status: 404,
        headers: { "content-type": "text/html; charset=utf-8" }
      });
    }

    const openapi = path === "/api" ? await loadOpenapi() : null;
    const titles = { "/": "Overview", "/api": "REST API", "/mcp": "MCP", "/webhooks": "Webhooks" };
    return new Response(layout(path, titles[path] || "Docs", render(openapi)), {
      status: 200,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": path === "/api" ? "public, max-age=300" : "public, max-age=600",
        "x-content-type-options": "nosniff"
      }
    });
  }
};

export default worker;
