// fsmarketing-api — standard domain surface (HillStreet Domain Architecture v1.0.0)
//
// This module is the deployment entry point for the existing `fsmarketing-api`
// Worker. It wraps the deployed application bundle (./index.js) without
// modifying it and adds the standard, backwards-compatible HTTP surface:
//
//   GET /health        -> delegated to the application (already standard)
//   GET /ready         -> readiness probe (D1, R2, Queue, KV bindings)
//   GET /version       -> service identity / build metadata
//   GET /docs          -> human readable API reference
//   GET /openapi.json  -> OpenAPI 3.1 description of the v1 surface
//   /v1/*              -> versioned alias for the application's /api/v1/*
//                         (the legacy /api/v1/* routes keep working)
//   OPTIONS /v1/*      -> CORS preflight using an explicit origin allowlist
//
// Everything else (/, /mcp, /.well-known/..., /api/v1/*) is passed through
// untouched.

import backend from "./index.js";

import { handleSpaApi } from "./spa-api.mjs";
const SERVICE = "fsmarketing-api";
const VERSION = "1.2.0";
const STANDARD = "HillStreet Domain Architecture v1.0.0";
const API_VERSION = "v1";
const DEFAULT_CORS_ORIGINS = [
  "https://fsmarketing.pro",
  "https://app.fsmarketing.pro",
  "https://admin.fsmarketing.pro"
];

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...headers
    }
  });
}

function allowedOrigin(request, env) {
  const origin = request.headers.get("origin");
  if (!origin) return null;
  const configured = (env.CORS_ORIGINS || DEFAULT_CORS_ORIGINS.join(","))
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  return configured.includes(origin) ? origin : null;
}

function withCors(response, origin) {
  if (!origin) return response;
  const headers = new Headers(response.headers);
  headers.set("access-control-allow-origin", origin);
  headers.append("vary", "Origin");
  headers.set("access-control-allow-credentials", "true");
  headers.set("access-control-expose-headers", "x-fsmarketing-api-version");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

async function readiness(env) {
  const checks = { database: "unknown", storage: "unknown", queue: "unknown", cache: "unknown" };
  let ok = true;

  if (env.DB && typeof env.DB.prepare === "function") {
    try {
      const row = await env.DB.prepare("SELECT 1 AS ok").first();
      checks.database = row && (row.ok === 1 || row.ok === true) ? "ok" : "failed";
    } catch {
      checks.database = "failed";
    }
  } else {
    checks.database = "missing";
  }

  const bound = (value, probe) =>
    value && typeof value[probe] === "function" ? "ok" : "missing";

  checks.storage = bound(env.ASSETS, "get");
  checks.queue = env.JOB_QUEUE && typeof env.JOB_QUEUE.send === "function" ? "ok" : "missing";
  checks.cache = bound(env.fsmarketing_wk, "get");

  for (const value of Object.values(checks)) {
    if (value !== "ok") ok = false;
  }

  return {
    status: ok ? "ready" : "not_ready",
    service: SERVICE,
    environment: env.APP_ENV || "unknown",
    version: VERSION,
    checks,
    timestamp: new Date().toISOString()
  };
}

function versionInfo(env) {
  return {
    service: SERVICE,
    version: VERSION,
    standard: STANDARD,
    environment: env.APP_ENV || "unknown",
    api: { base: "https://api.fsmarketing.pro", version: API_VERSION, legacy_prefix: "/api/v1" },
    endpoints: {
      health: "/health",
      ready: "/ready",
      version: "/version",
      docs: "/docs",
      openapi: "/openapi.json",
      v1: "/v1"
    }
  };
}

function openapi(env) {
  const id = { type: "string", description: "Resource identifier" };
  const err = { type: "object", properties: { error: { type: "string" } }, required: ["error"] };
  const security = [{ clerkSession: [] }, { bearerAuth: [] }];
  const listParams = [
    { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 100, default: 25 } },
    { name: "cursor", in: "query", schema: { type: "string" } }
  ];

  return {
    openapi: "3.1.0",
    info: {
      title: "FSMarketing API",
      version: VERSION,
      description:
        "FSMarketing REST API. Base URL https://api.fsmarketing.pro. Resource routes live under /v1; /api/v1 is kept as a backwards-compatible alias. Authentication: Clerk session JWT or FSMarketing agent token (fsm_...)."
    },
    servers: [
      { url: "https://api.fsmarketing.pro", description: "production" },
      { url: env.API_STAGING_URL || "https://api.staging.fsmarketing.pro", description: "staging" }
    ],
    components: {
      securitySchemes: {
        clerkSession: { type: "http", scheme: "bearer", bearerFormat: "JWT", description: "Clerk session token" },
        bearerAuth: { type: "http", scheme: "bearer", description: "FSMarketing agent token (fsm_...)" }
      },
      parameters: {
        limit: listParams[0],
        cursor: listParams[1],
        id: { name: "id", in: "path", required: true, schema: { type: "string" } }
      }
    },
    paths: {
      "/health": {
        get: { summary: "Liveness probe", operationId: "getHealth", security: [], responses: { 200: { description: "Service alive" } } }
      },
      "/ready": {
        get: { summary: "Readiness probe", operationId: "getReady", security: [], responses: { 200: { description: "All dependencies ready" }, 503: { description: "Dependency unavailable" } } }
      },
      "/version": {
        get: { summary: "Service version and endpoint map", operationId: "getVersion", security: [], responses: { 200: { description: "Version metadata" } } }
      },
      "/openapi.json": {
        get: { summary: "OpenAPI document", operationId: "getOpenapi", security: [], responses: { 200: { description: "OpenAPI 3.1 document" } } }
      },
      "/v1/auth": {
        get: { summary: "Authentication discovery (Clerk OIDC metadata, token types)", operationId: "getAuth", security: [], responses: { 200: { description: "Auth metadata" } } }
      },
      "/v1/products": {
        get: { summary: "List products", operationId: "listProducts", security, parameters: [listParams[0], listParams[1]], responses: { 200: { description: "Product collection" }, 401: { description: "Unauthenticated", content: { "application/json": { schema: err } } } } },
        post: { summary: "Create product", operationId: "createProduct", security, responses: { 201: { description: "Created" }, 422: { description: "Validation error", content: { "application/json": { schema: err } } } } }
      },
      "/v1/products/{id}": {
        get: { summary: "Get product", operationId: "getProduct", security, parameters: [{ $ref: "#/components/parameters/id" }], responses: { 200: { description: "Product" }, 404: { description: "Not found" } } },
        patch: { summary: "Update product", operationId: "updateProduct", security, parameters: [{ $ref: "#/components/parameters/id" }], responses: { 200: { description: "Updated" }, 404: { description: "Not found" } } },
        delete: { summary: "Delete product", operationId: "deleteProduct", security, parameters: [{ $ref: "#/components/parameters/id" }], responses: { 204: { description: "Deleted" }, 404: { description: "Not found" } } }
      },
      "/v1/jobs": {
        get: { summary: "List jobs", operationId: "listJobs", security, parameters: [listParams[0], listParams[1]], responses: { 200: { description: "Job collection" }, 401: { description: "Unauthenticated" } } },
        post: { summary: "Create job", operationId: "createJob", security, responses: { 201: { description: "Created" }, 422: { description: "Validation error" } } }
      },
      "/v1/jobs/{id}": {
        get: { summary: "Get job", operationId: "getJob", security, parameters: [{ $ref: "#/components/parameters/id" }], responses: { 200: { description: "Job" }, 404: { description: "Not found" } } }
      },
      "/v1/videos": {
        get: { summary: "List videos", operationId: "listVideos", security, responses: { 200: { description: "Video collection" }, 401: { description: "Unauthenticated" } } },
        post: { summary: "Create video", operationId: "createVideo", security, responses: { 201: { description: "Created" }, 422: { description: "Validation error" } } }
      },
      "/v1/videos/{id}": {
        get: { summary: "Get video", operationId: "getVideo", security, parameters: [{ $ref: "#/components/parameters/id" }], responses: { 200: { description: "Video" }, 404: { description: "Not found" } } }
      },
      "/v1/assets": {
        get: { summary: "List assets", operationId: "listAssets", security, responses: { 200: { description: "Asset collection" }, 401: { description: "Unauthenticated" } } },
        post: { summary: "Upload asset", operationId: "createAsset", security, responses: { 201: { description: "Stored" }, 413: { description: "Payload too large" } } }
      },
      "/v1/assets/{id}": {
        get: { summary: "Get asset", operationId: "getAsset", security, parameters: [{ $ref: "#/components/parameters/id" }], responses: { 200: { description: "Asset" }, 404: { description: "Not found" } } }
      },
      "/v1/agent-tokens": {
        get: { summary: "List agent tokens", operationId: "listAgentTokens", security, responses: { 200: { description: "Token collection" }, 403: { description: "Forbidden for agent tokens" } } },
        post: { summary: "Create agent token", operationId: "createAgentToken", security, responses: { 201: { description: "Created" }, 422: { description: "Validation error" } } }
      },
      "/v1/agent-tokens/{id}": {
        delete: { summary: "Revoke agent token", operationId: "revokeAgentToken", security, parameters: [{ $ref: "#/components/parameters/id" }], responses: { 200: { description: "Revoked" }, 404: { description: "Not found" } } }
      },
      "/v1/ai/chat": {
        post: { summary: "AI chat completion", operationId: "createAiChat", security, responses: { 200: { description: "Completion" }, 422: { description: "Validation error" } } }
      },
      "/v1/imports/tiktok": {
        post: { summary: "Import a TikTok video", operationId: "importTiktok", security, responses: { 201: { description: "Imported" }, 422: { description: "Validation error" } } }
      },
      "/v1/exports/products": {
        get: { summary: "Export products as CSV", operationId: "exportProducts", security, responses: { 200: { description: "CSV document" } } }
      }
    }
  };
}

function docsPage(env) {
  const info = versionInfo(env);
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>FSMarketing API — Docs</title>
<style>
:root{color-scheme:dark}
body{margin:0;background:#0b0d10;color:#e6e9ee;font:15px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
main{max-width:860px;margin:0 auto;padding:48px 24px 80px}
h1{font-size:28px;margin:0 0 4px}h2{font-size:18px;margin:36px 0 10px;color:#9fe870}
p,li{color:#b6bdc9}code{background:#151a21;border:1px solid #222a34;border-radius:5px;padding:1px 6px;font-size:13px}
table{width:100%;border-collapse:collapse;margin-top:8px}td,th{border-bottom:1px solid #1d242d;padding:8px 6px;text-align:left;font-size:14px}
th{color:#8d96a5;font-weight:600}a{color:#7cc4ff;text-decoration:none}a:hover{text-decoration:underline}
.badge{display:inline-block;border:1px solid #2b3542;border-radius:999px;padding:2px 10px;font-size:12px;color:#9aa4b2}
</style></head><body><main>
<h1>FSMarketing API</h1>
<p><span class="badge">${STANDARD}</span> <span class="badge">API ${API_VERSION}</span> <span class="badge">${info.environment}</span></p>
<p>Base URL <code>https://api.fsmarketing.pro</code>. Versioned resource routes live under <code>/v1</code>; <code>/api/v1</code> remains available as a backwards-compatible alias. Machine-readable schema: <a href="/openapi.json">/openapi.json</a>.</p>
<h2>Service endpoints</h2>
<table><tr><th>Endpoint</th><th>Purpose</th></tr>
<tr><td><a href="/health">/health</a></td><td>Liveness probe</td></tr>
<tr><td><a href="/ready">/ready</a></td><td>Readiness probe (database, storage, queue, cache)</td></tr>
<tr><td><a href="/version">/version</a></td><td>Service version and endpoint map</td></tr>
<tr><td><a href="/openapi.json">/openapi.json</a></td><td>OpenAPI 3.1 document</td></tr>
</table>
<h2>Resources</h2>
<table><tr><th>Resource</th><th>Methods</th></tr>
<tr><td><code>/v1/auth</code></td><td>GET</td></tr>
<tr><td><code>/v1/products</code>, <code>/v1/products/{id}</code></td><td>GET, POST, PATCH, DELETE</td></tr>
<tr><td><code>/v1/jobs</code>, <code>/v1/jobs/{id}</code></td><td>GET, POST</td></tr>
<tr><td><code>/v1/videos</code>, <code>/v1/videos/{id}</code></td><td>GET, POST</td></tr>
<tr><td><code>/v1/assets</code>, <code>/v1/assets/{id}</code></td><td>GET, POST</td></tr>
<tr><td><code>/v1/agent-tokens</code>, <code>/v1/agent-tokens/{id}</code></td><td>GET, POST, DELETE</td></tr>
<tr><td><code>/v1/ai/chat</code></td><td>POST</td></tr>
<tr><td><code>/v1/imports/tiktok</code></td><td>POST</td></tr>
<tr><td><code>/v1/exports/products</code></td><td>GET</td></tr>
</table>
<h2>Authentication</h2>
<p>Send <code>Authorization: Bearer &lt;Clerk session JWT&gt;</code> or an FSMarketing agent token (<code>fsm_…</code>). Unauthenticated requests receive <code>401</code>. Agent tokens are scope limited (<code>jobs:read</code>, <code>jobs:create</code>).</p>
<h2>Conventions</h2>
<ul><li>Resource identifiers are opaque strings.</li><li>Collections accept <code>limit</code> (1–100) and <code>cursor</code>; responses return <code>next_cursor</code>.</li><li>Validation failures return <code>422</code> with <code>{"error":"…"}</code>; missing resources return <code>404</code>.</li><li>CORS is restricted to an explicit origin allowlist.</li></ul>
<p>Related services: <a href="https://mcp.fsmarketing.pro/health">mcp.fsmarketing.pro</a> · <a href="https://hooks.fsmarketing.pro/health">hooks.fsmarketing.pro</a>.</p>
</main></body></html>`;
}

async function authInfo(env) {
  const issuer = (env.CLERK_ISSUER || "https://clerk.fsmarketing.pro").replace(/\/$/, "");
  const info = {
    service: SERVICE,
    environment: env.APP_ENV || "unknown",
    authentication: {
      provider: "clerk",
      issuer,
      jwks_uri: `${issuer}/.well-known/jwks.json`,
      discovery: `${issuer}/.well-known/openid-configuration`,
      header: "Authorization: Bearer <token>",
      token_types: [
        { type: "clerk_session_jwt", format: "RS256 JWT issued by Clerk", use: "end-user requests" },
        { type: "agent_token", format: "fsm_... token created via /v1/agent-tokens", use: "machine / agent requests" }
      ]
    },
    mcp: {
      resource: "https://mcp.fsmarketing.pro/mcp",
      metadata: "https://mcp.fsmarketing.pro/.well-known/oauth-protected-resource/mcp"
    },
    oidc: null
  };
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2000);
    const response = await fetch(`${issuer}/.well-known/openid-configuration`, {
      signal: controller.signal,
      headers: { accept: "application/json" }
    });
    clearTimeout(timer);
    if (response.ok) {
      const doc = await response.json();
      info.oidc = {
        authorization_endpoint: doc.authorization_endpoint,
        token_endpoint: doc.token_endpoint,
        userinfo_endpoint: doc.userinfo_endpoint,
        revocation_endpoint: doc.revocation_endpoint,
        jwks_uri: doc.jwks_uri,
        scopes_supported: doc.scopes_supported
      };
    }
  } catch {
    // discovery is best-effort; static fields above are always returned
  }
  return info;
}

const worker = {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const { pathname } = url;
    const host = url.hostname.toLowerCase();
    // Public marketing site lives on the apex; the workspace lives on app.
    const isApexHost = host === "fsmarketing.pro" || host === "www.fsmarketing.pro";
    const isAppHost = host === "app.fsmarketing.pro";
    const origin = allowedOrigin(request, env);
    const method = request.method;

    if (method === "OPTIONS" && (pathname === "/v1" || pathname.startsWith("/v1/"))) {
      if (!origin) return new Response(null, { status: 403 });
      return new Response(null, {
        status: 204,
        headers: {
          "access-control-allow-origin": origin,
          "access-control-allow-credentials": "true",
          "access-control-allow-methods": "GET,POST,PATCH,DELETE,OPTIONS",
          "access-control-allow-headers": "authorization,content-type,x-requested-with",
          "access-control-max-age": "86400",
          vary: "Origin"
        }
      });
    }

    if (method === "GET" && pathname === "/version") {
      return json(versionInfo(env));
    }

    if (method === "GET" && pathname === "/ready") {
      const result = await readiness(env);
      return json(result, result.status === "ready" ? 200 : 503);
    }

    if (method === "GET" && pathname === "/openapi.json") {
      return json(openapi(env), 200, { "cache-control": "public, max-age=300" });
    }

    if (method === "GET" && pathname === "/docs") {
      return new Response(docsPage(env), {
        status: 200,
        headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" }
      });
    }

    // GET /v1/auth — authentication discovery (identity lives at https://clerk.fsmarketing.pro).
    // The backend does not implement /v1/auth, so the standard surface answers here with the
    // provider metadata taken from Clerk's OIDC discovery document (live, cached 5 min).
    if (method === "GET" && pathname === "/v1/auth") {
      const authResponse = json(await authInfo(env), 200, {
        "cache-control": "public, max-age=300",
        "x-fsmarketing-api-version": API_VERSION
      });
      return withCors(authResponse, origin);
    }

    if (pathname === "/v1" || pathname.startsWith("/v1/")) {
      const target = new URL(url.toString());
      target.pathname = `/api${pathname}`;
      const forwarded = new Request(target.toString(), request);
      const response = await backend.fetch(forwarded, env, ctx);
      const headers = new Headers(response.headers);
      headers.set("x-fsmarketing-api-version", API_VERSION);
      const wrapped = new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers
      });
      return withCors(wrapped, origin);
    }

    // Legacy application REST surface (/api/v1/*) belongs to the application
    // bundle (products, jobs, assets, videos, exports) and is also the surface the
    // MCP backend calls. Hand it over before the SPA helper, which only owns the
    // workspace endpoints it implements.
    if (pathname.startsWith("/api/v1/")) {
      return backend.fetch(request, env, ctx);
    }

    // Same-origin application backend used by the SPA (workspace, SSE chat, generators).
    if (pathname.startsWith("/api/")) {
      const handled = await handleSpaApi(request, env, ctx);
      if (handled) return handled;
    }

    // Host split: apex serves the public landing page, app serves the workspace.
    // Deep links that belong to the workspace are sent to app.fsmarketing.pro.
    if (isAppHost && pathname === "/landing.html") {
      return Response.redirect("https://fsmarketing.pro/", 302);
    }
    if (
      isApexHost &&
      (method === "GET" || method === "HEAD") &&
      pathname !== "/" &&
      pathname !== "/index.html" &&
      pathname !== "/landing.html" &&
      pathname !== "/health" &&
      pathname !== "/live" &&
      !pathname.startsWith("/assets/")
    ) {
      return Response.redirect(`https://app.fsmarketing.pro${pathname}${url.search}`, 302);
    }

    // Static SPA (Accio Work clone) published from R2 under the `site/` prefix.
    // Reserved service paths above keep their API semantics; every other GET/HEAD
    // is resolved against the SPA bundle with an HTML navigation fallback.
    const reserved = ["/health", "/api", "/mcp", "/ready", "/version", "/openapi.json", "/docs"];
    const isReserved =
      reserved.includes(pathname) ||
      pathname.startsWith("/api/") ||
      pathname.startsWith("/mcp/") ||
      pathname.startsWith("/.well-known/") ||
      pathname.startsWith("/v1/");
    if ((method === "GET" || method === "HEAD") && !isReserved && env.ASSETS) {
      const indexKey = isApexHost ? "site/landing.html" : "site/index.html";
      const assetPath = pathname === "/" ? "/index.html" : pathname;
      let object = pathname === "/" ? await env.ASSETS.get(indexKey) : await env.ASSETS.get(`site${assetPath}`);
      if (!object) {
        const accept = request.headers.get("accept") || "";
        // Extensionless paths are SPA routes (/agenthub, /help, /sso-callback,
        // /agents, ...) and fall back to the app shell even when a client sends
        // a generic Accept header. Files with an extension keep real 404s.
        const lastSegment = pathname.split("/").pop() || "";
        const isRoutePath = !lastSegment.includes(".");
        if (pathname === "/" || isRoutePath || accept.includes("text/html")) {
          object = await env.ASSETS.get(indexKey);
        }
      }
      if (object) {
        const headers = new Headers();
        object.writeHttpMetadata(headers);
        headers.set("etag", object.httpEtag);
        headers.set(
          "cache-control",
          pathname.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "public, max-age=300"
        );
        headers.set("x-served-by", "fsmarketing-api/spa");
        return new Response(method === "HEAD" ? null : object.body, { status: 200, headers });
      }
    }

    return backend.fetch(request, env, ctx);
  },

  // The JOB_QUEUE consumer lives in the application bundle. Cloudflare requires
  // every handler declared by a bound queue to exist on the exported object, so
  // forward it unchanged.
  async queue(batch, env, ctx) {
    if (typeof backend.queue === "function") {
      return backend.queue(batch, env, ctx);
    }
  }
};

export default worker;
