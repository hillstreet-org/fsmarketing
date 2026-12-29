// mcp-client.mjs — server-side OAuth client for the OAuth-protected MCP
// endpoint at https://mcp.fsmarketing.pro/mcp.
//
// The gateway accepts only Clerk-issued OAuth access tokens whose audience is
// the MCP resource, so the app Worker acts as a confidential OAuth client for
// the "FS Marketing MCP" Clerk application:
//
//   1. a refresh token (from a completed consent grant) is kept in KV — seeded
//      from the MCP_OAUTH_REFRESH_TOKEN Worker secret on first use;
//   2. the refresh grant returns a short-lived access token plus a rotated
//      refresh token, which is written back to KV immediately;
//   3. the access token is cached (in-memory + KV) and renewed shortly before
//      its `exp` claim;
//   4. a 401 from the gateway forces one refresh and one retry.
//
// Nothing here logs or returns token material.

const DEFAULT_ISSUER = "https://clerk.fsmarketing.pro";
const DEFAULT_MCP_URL = "https://mcp.fsmarketing.pro/mcp";
const DEFAULT_CLIENT_ID = "tbMLCcHrxugsppQh";

const KV_ACCESS = "mcp:oauth:access_token";
const KV_REFRESH = "mcp:oauth:refresh_token";
const KV_META = "mcp:oauth:token_meta";

// Renew this long before the access token's `exp` so an in-flight tool call
// never races the expiry boundary.
const REFRESH_SKEW_MS = 120 * 1000;
const requestTimeoutMs = 20000;

let memory = { token: "", expiresAt: 0 };
let refreshInFlight = null;
let refreshCount = 0;

function config(env) {
  const issuer = String(env.CLERK_ISSUER || DEFAULT_ISSUER).replace(/\/+$/, "");
  return {
    issuer,
    tokenEndpoint: `${issuer}/oauth/token`,
    mcpUrl: String(env.MCP_URL || DEFAULT_MCP_URL),
    clientId: String(env.MCP_OAUTH_CLIENT_ID || DEFAULT_CLIENT_ID).trim(),
    clientSecret: String(env.MCP_OAUTH_CLIENT_SECRET || "").trim(),
    seedRefreshToken: String(env.MCP_OAUTH_REFRESH_TOKEN || "").trim(),
  };
}

function kv(env) {
  return env && env.fsmarketing_wk ? env.fsmarketing_wk : null;
}

/** Read the `exp` (seconds) claim from a JWT without verifying it. */
export function readJwtExpiry(token) {
  try {
    const parts = String(token || "").split(".");
    if (parts.length !== 3) return 0;
    const normalized = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const claims = JSON.parse(new TextDecoder().decode(bytes));
    return Number(claims.exp || 0) * 1000;
  } catch {
    return 0;
  }
}

export function readJwtClaims(token) {
  try {
    const parts = String(token || "").split(".");
    if (parts.length !== 3) return null;
    const normalized = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

// Same-zone subrequests to mcp.fsmarketing.pro are served by the gateway Worker
// through a service binding (a public fetch from the edge can land on the
// zone's null origin and time out with 522). Fall back to fetch when the
// binding is absent, e.g. in local runs.
function mcpTransport(env) {
  // Prefer the MCP backend binding: tool calls from the agent loop carry the
  // signed-in user's Clerk session JWT, which the backend forwards to the API.
  // The public gateway validates OAuth resource tokens only, so it is the
  // fallback when the backend binding is absent.
  const backend = env && env.MCP_BACKEND;
  if (backend && typeof backend.fetch === "function") {
    return (url, options) => backend.fetch(new Request(url, options));
  }
  const gateway = env && env.MCP_GATEWAY;
  if (gateway && typeof gateway.fetch === "function") {
    return (url, options) => gateway.fetch(new Request(url, options));
  }
  return (url, options) => fetch(url, options);
}

async function fetchWithTimeout(url, options, timeoutMs = requestTimeoutMs, env = null) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await mcpTransport(env)(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** True when the client has everything needed to mint access tokens. */
export function isMcpOAuthConfigured(env) {
  const cfg = config(env);
  return Boolean(cfg.clientId && cfg.clientSecret && cfg.tokenEndpoint);
}

/** Cached token without refreshing; used by diagnostics and the fast path. */
async function readCachedToken(env) {
  const now = Date.now();
  if (memory.token && memory.expiresAt - REFRESH_SKEW_MS > now) {
    return { token: memory.token, expiresAt: memory.expiresAt, source: "memory" };
  }
  const store = kv(env);
  if (!store) return null;
  const raw = await store.get(KV_ACCESS);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    const expiresAt = Number(parsed.expiresAt || 0);
    if (parsed.token && expiresAt - REFRESH_SKEW_MS > now) {
      memory = { token: parsed.token, expiresAt };
      return { token: parsed.token, expiresAt, source: "kv" };
    }
  } catch {
    return null;
  }
  return null;
}

async function readRefreshToken(env, cfg) {
  const store = kv(env);
  if (store) {
    const stored = await store.get(KV_REFRESH);
    if (stored) return stored.trim();
  }
  return cfg.seedRefreshToken;
}

async function persistTokens(env, { accessToken, refreshToken, expiresAt, scope }) {
  const store = kv(env);
  const meta = {
    expiresAt,
    scope: scope || "",
    refreshedAt: new Date().toISOString(),
    refreshCount: refreshCount,
  };
  if (store) {
    await store.put(KV_ACCESS, JSON.stringify({ token: accessToken, expiresAt }));
    await store.put(KV_META, JSON.stringify(meta));
    // Clerk rotates the refresh token on every grant; keep the newest one.
    if (refreshToken) await store.put(KV_REFRESH, refreshToken);
  }
  memory = { token: accessToken, expiresAt };
  return meta;
}

async function exchangeRefreshGrant(env, cfg) {
  const refreshToken = await readRefreshToken(env, cfg);
  if (!refreshToken) {
    const error = new Error("mcp_refresh_token_missing");
    error.code = "mcp_refresh_token_missing";
    throw error;
  }
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: refreshToken,
    client_id: cfg.clientId,
    client_secret: cfg.clientSecret,
  });
  const response = await fetchWithTimeout(cfg.tokenEndpoint, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      accept: "application/json",
      "user-agent": "fsmarketing-api/1.0",
    },
    body,
  });
  const text = await response.text();
  let payload = null;
  try {
    payload = JSON.parse(text);
  } catch {
    payload = null;
  }
  if (!response.ok || !payload || !payload.access_token) {
    const reason = payload?.error || `http_${response.status}`;
    const error = new Error(`mcp_token_refresh_failed:${reason}`);
    error.code = "mcp_token_refresh_failed";
    error.status = response.status;
    error.details = String(payload?.error_description || text).slice(0, 200);
    throw error;
  }
  const expiresAt = readJwtExpiry(payload.access_token) || Date.now() + Number(payload.expires_in || 3600) * 1000;
  refreshCount += 1;
  const meta = await persistTokens(env, {
    accessToken: payload.access_token,
    refreshToken: payload.refresh_token || "",
    expiresAt,
    scope: payload.scope || "",
  });
  return { token: payload.access_token, expiresAt, source: "refresh", ...meta };
}

/**
 * Return a valid MCP access token, renewing it through the refresh-token grant
 * when it is missing, expired, or about to expire.
 */
export async function getMcpAccessToken(env, { forceRefresh = false } = {}) {
  if (!isMcpOAuthConfigured(env)) {
    const error = new Error("mcp_oauth_not_configured");
    error.code = "mcp_oauth_not_configured";
    throw error;
  }
  if (!forceRefresh) {
    const cached = await readCachedToken(env);
    if (cached) return cached;
  }
  if (!refreshInFlight) {
    refreshInFlight = exchangeRefreshGrant(env, config(env)).finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

/**
 * Issue one JSON-RPC request to the MCP endpoint. A 401 means the gateway
 * rejected the bearer token (expired, revoked, or clock skew), so the token is
 * force-renewed once and the request replayed.
 */
export async function mcpRpc(env, method, params = {}, authOverride = "") {
  const override = typeof authOverride === "string" ? authOverride.trim() : "";
  if (!override && !isMcpOAuthConfigured(env)) return { ok: false, error: "mcp_oauth_not_configured" };
  const cfg = config(env);
  const body = JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method, params });

  const send = async (token) =>
    fetchWithTimeout(
      cfg.mcpUrl,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          authorization: `Bearer ${token}`,
        },
        body,
      },
      requestTimeoutMs,
      env
    );

  try {
    // Prefer the signed-in user's Clerk session JWT: the MCP backend forwards the
    // Authorization header to the FS Marketing API, which accepts session tokens
    // (authorized-party allow-list) but not OAuth access tokens. Without a caller
    // header (background jobs, diagnostics) the OAuth client token is used.
    let token;
    let response;
    if (override) {
      token = override.replace(/^Bearer\s+/i, "");
      response = await send(token);
    } else {
      token = (await getMcpAccessToken(env)).token;
      response = await send(token);
      if (response.status === 401) {
        token = (await getMcpAccessToken(env, { forceRefresh: true })).token;
        response = await send(token);
      }
    }
    const text = await response.text();
    let payload = null;
    try {
      payload = JSON.parse(text);
    } catch {
      const match = text.match(/data:\s*(\{[\s\S]*\})/);
      if (match) {
        try {
          payload = JSON.parse(match[1]);
        } catch {
          payload = null;
        }
      }
    }
    if (!response.ok) {
      return { ok: false, status: response.status, error: payload?.error || text.slice(0, 200) };
    }
    if (!payload) return { ok: false, status: response.status, error: "invalid_json_rpc_response" };
    if (payload.error) {
      return { ok: false, status: response.status, error: payload.error.message || "rpc_error", rpc: payload.error };
    }
    return { ok: true, status: response.status, result: payload.result };
  } catch (error) {
    return { ok: false, error: String(error?.code || error?.message || error).slice(0, 200) };
  }
}

/** tools/list — the live MCP tool catalogue (7 tools). */
export async function listMcpTools(env) {
  const response = await mcpRpc(env, "tools/list", {});
  if (!response.ok) return { ok: false, error: response.error, tools: [] };
  const tools = Array.isArray(response.result?.tools) ? response.result.tools : [];
  return { ok: true, tools };
}

/**
 * tools/call — invoke one MCP tool and flatten the MCP content blocks into the
 * plain-string result the agent loop expects.
 */
export async function callMcpTool(env, name, args = {}, authOverride = "") {
  const response = await mcpRpc(env, "tools/call", { name, arguments: args || {} }, authOverride);
  if (!response.ok) return `MCP tool ${name} failed: ${response.error}`;
  const content = response.result?.content;
  if (Array.isArray(content)) {
    const text = content
      .map((block) => (block?.type === "text" ? block.text : JSON.stringify(block)))
      .filter(Boolean)
      .join("\n");
    if (text) return response.result?.isError ? `MCP tool ${name} error: ${text}` : text;
  }
  return JSON.stringify(response.result ?? {});
}

/**
 * Force the cached access token to look expired (KV + isolate memory). The next
 * getMcpAccessToken() call then takes the normal expiry-driven renewal path.
 * Used by the /api/mcp/status?expire=1 diagnostic.
 */
export async function expireCachedMcpToken(env) {
  memory = { token: "", expiresAt: 0 };
  const store = kv(env);
  if (store) {
    await store.put(KV_ACCESS, JSON.stringify({ token: "expired", expiresAt: Date.now() - 1000 }));
  }
  return true;
}

/** Diagnostics for /api/mcp/status — never returns token material. */
export async function mcpOAuthStatus(env, { probe = true } = {}) {
  const cfg = config(env);
  const configured = isMcpOAuthConfigured(env);

  // Probe first: a token renewal triggered by the probe must be reflected in
  // the state reported below.
  let probeResult = null;
  if (probe && configured) {
    const listed = await listMcpTools(env);
    probeResult = listed.ok
      ? { ok: true, toolCount: listed.tools.length, tools: listed.tools.map((t) => t.name) }
      : { ok: false, error: listed.error };
  }

  const store = kv(env);
  const metaRaw = store ? await store.get(KV_META) : null;
  let meta = null;
  try {
    meta = metaRaw ? JSON.parse(metaRaw) : null;
  } catch {
    meta = null;
  }
  const cached = await readCachedToken(env);
  const refreshToken = await readRefreshToken(env, cfg);
  const status = {
    configured,
    endpoint: cfg.mcpUrl,
    tokenEndpoint: cfg.tokenEndpoint,
    clientId: cfg.clientId ? `${cfg.clientId.slice(0, 4)}…${cfg.clientId.slice(-4)}` : "",
    refreshTokenPresent: Boolean(refreshToken),
    cachedAccessToken: Boolean(cached),
    expiresAt: cached?.expiresAt ? new Date(cached.expiresAt).toISOString() : null,
    expiresInSeconds: cached ? Math.max(0, Math.round((cached.expiresAt - Date.now()) / 1000)) : null,
    lastRefreshAt: meta?.refreshedAt || null,
    refreshCount: meta?.refreshCount ?? refreshCount,
    scope: meta?.scope || "",
  };
  if (probeResult) status.probe = probeResult;
  return status;
}
