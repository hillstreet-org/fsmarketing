const DEFAULT_ISSUER = "https://clerk.fsmarketing.pro";
const DEFAULT_RESOURCE = "https://mcp.fsmarketing.pro/mcp";
const METADATA_PATH = "/.well-known/oauth-protected-resource/mcp";
const LEGACY_METADATA_PATH = "/.well-known/oauth-protected-resource";
const AS_METADATA_PATHS = new Set([
  "/.well-known/oauth-authorization-server",
  "/.well-known/oauth-authorization-server/mcp",
  "/.well-known/openid-configuration",
]);
const JWKS_CACHE_TTL_MS = 5 * 60 * 1000;
const ALLOWED_MCP_METHODS = new Set(["GET", "POST", "DELETE"]);
const jwksCache = new Map();
const asMetadataCache = new Map();

// Authorization-server metadata for this resource. Served from the MCP host so
// clients that discover /.well-known/oauth-authorization-server on the resource
// origin get the Clerk issuer document (cached, with a static fallback).
async function authorizationServerMetadata(env) {
  const { issuer } = settings(env);
  const cached = asMetadataCache.get(issuer);
  if (cached && cached.expiresAt > Date.now()) return cached.doc;

  const fallback = {
    issuer,
    authorization_endpoint: `${issuer}/oauth/authorize`,
    token_endpoint: `${issuer}/oauth/token`,
    revocation_endpoint: `${issuer}/oauth/token/revoke`,
    registration_endpoint: `${issuer}/oauth/register`,
    jwks_uri: `${issuer}/.well-known/jwks.json`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["client_secret_basic", "none", "client_secret_post"],
  };

  try {
    const fetcher = env.JWKS_FETCH || fetch;
    const response = await fetcher(`${issuer}/.well-known/oauth-authorization-server`, {
      headers: { accept: "application/json" },
    });
    if (!response.ok) return fallback;
    const doc = await response.json();
    if (!doc || typeof doc !== "object" || !doc.issuer) return fallback;
    asMetadataCache.set(issuer, { doc, expiresAt: Date.now() + JWKS_CACHE_TTL_MS });
    return doc;
  } catch {
    return fallback;
  }
}

function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...headers,
    },
  });
}

function settings(env) {
  return {
    issuer: (env.CLERK_ISSUER || DEFAULT_ISSUER).replace(/\/$/, ""),
    resource: env.MCP_RESOURCE_URL || DEFAULT_RESOURCE,
  };
}

function metadata(env) {
  const { issuer, resource } = settings(env);
  return {
    resource,
    authorization_servers: [issuer],
    bearer_methods_supported: ["header"],
  };
}

function challenge(env, error) {
  const resourceMetadata = new URL(
    METADATA_PATH,
    new URL(settings(env).resource).origin,
  ).toString();
  const value = `Bearer resource_metadata="${resourceMetadata}", scope="openid profile email offline_access"${error ? `, error="${error}"` : ""}`;
  return json({ error: error || "unauthorized" }, 401, {
    "www-authenticate": value,
    ...corsHeaders(),
  });
}

function decodeBase64Url(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function decodeJsonSegment(segment) {
  return JSON.parse(new TextDecoder().decode(decodeBase64Url(segment)));
}

function readBearer(request) {
  const value = request.headers.get("authorization");
  if (!value) return null;
  const match = /^Bearer\s+([^\s]+)$/i.exec(value);
  return match?.[1] || null;
}

async function getJwks(issuer, env) {
  const url = `${issuer}/.well-known/jwks.json`;
  const cached = jwksCache.get(url);
  if (cached && cached.expiresAt > Date.now()) return cached.keys;

  const fetcher = env.JWKS_FETCH || fetch;
  const response = await fetcher(url, {
    headers: { accept: "application/json" },
  });
  if (!response.ok) throw new Error("clerk_jwks_unavailable");
  const body = await response.json();
  if (!Array.isArray(body.keys) || body.keys.length === 0) {
    throw new Error("clerk_jwks_invalid");
  }
  jwksCache.set(url, {
    keys: body.keys,
    expiresAt: Date.now() + JWKS_CACHE_TTL_MS,
  });
  return body.keys;
}

export async function verifyClerkToken(token, env) {
  const { issuer, resource } = settings(env);
  if (typeof token !== "string" || token.length > 16_384) {
    throw new Error("invalid_token");
  }

  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("invalid_token");

  let header;
  let claims;
  try {
    header = decodeJsonSegment(parts[0]);
    claims = decodeJsonSegment(parts[1]);
  } catch {
    throw new Error("invalid_token");
  }

  if (header.alg !== "RS256" || typeof header.kid !== "string" || !header.kid) {
    throw new Error("invalid_token");
  }
  if (claims.iss !== issuer) throw new Error("invalid_issuer");

  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!audiences.includes(resource)) throw new Error("invalid_audience");

  const now = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(claims.exp) || claims.exp <= now) {
    throw new Error("expired_token");
  }
  if (claims.nbf !== undefined && (!Number.isFinite(claims.nbf) || claims.nbf > now + 30)) {
    throw new Error("token_not_yet_valid");
  }
  if (typeof claims.sub !== "string" || !claims.sub.trim()) {
    throw new Error("invalid_subject");
  }

  let jwk;
  try {
    jwk = (await getJwks(issuer, env)).find((key) => key.kid === header.kid && key.kty === "RSA");
  } catch {
    throw new Error("jwks_unavailable");
  }
  if (!jwk) throw new Error("unknown_signing_key");

  try {
    const key = await crypto.subtle.importKey(
      "jwk",
      jwk,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"],
    );
    const valid = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      key,
      decodeBase64Url(parts[2]),
      new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
    );
    if (!valid) throw new Error("invalid_signature");
  } catch {
    throw new Error("invalid_signature");
  }

  return claims;
}

function corsHeaders() {
  return {
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET, POST, DELETE, OPTIONS",
    "access-control-allow-headers":
      "Authorization, Content-Type, Accept, Mcp-Protocol-Version, Mcp-Session-Id, Last-Event-ID",
    "access-control-expose-headers": "Mcp-Session-Id, WWW-Authenticate",
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    const isMetadataPath = url.pathname === METADATA_PATH || url.pathname === LEGACY_METADATA_PATH;
    const isAsMetadataPath = AS_METADATA_PATHS.has(url.pathname);
    const isMcpPath = url.pathname === "/mcp";

    // Operational probes (HillStreet Domain Architecture v1.0.0). They are
    // unauthenticated by design and never expose configuration values.
    if (request.method === "GET" && url.pathname === "/health") {
      return json(
        { status: "ok", service: "fsmarketing-mcp", environment: env.APP_ENV || "production" },
        200,
        corsHeaders(),
      );
    }
    if (request.method === "GET" && url.pathname === "/ready") {
      const backend = Boolean(env.MCP_BACKEND && typeof env.MCP_BACKEND.fetch === "function");
      const auth = Boolean(env.CLERK_ISSUER && env.MCP_RESOURCE_URL);
      const ready = backend && auth;
      return json(
        {
          status: ready ? "ready" : "not_ready",
          service: "fsmarketing-mcp",
          environment: env.APP_ENV || "production",
          checks: { backend: backend ? "ok" : "missing", auth: auth ? "ok" : "missing" },
          timestamp: new Date().toISOString(),
        },
        ready ? 200 : 503,
        corsHeaders(),
      );
    }
    if (request.method === "GET" && url.pathname === "/version") {
      return json(
        {
          service: "fsmarketing-mcp",
          version: "1.2.0",
          standard: "HillStreet Domain Architecture v1.0.0",
          environment: env.APP_ENV || "production",
          mcp: { endpoint: settings(env).resource, transport: "streamable-http" },
          endpoints: {
            health: "/health",
            ready: "/ready",
            version: "/version",
            metadata: METADATA_PATH,
            authorizationServerMetadata: "/.well-known/oauth-authorization-server",
          },
        },
        200,
        corsHeaders(),
      );
    }

    if (request.method === "OPTIONS") {
      if (!isMcpPath) return json({ error: "not_found" }, 404, corsHeaders());
      return new Response(null, { status: 204, headers: corsHeaders() });
    }

    if (isAsMetadataPath) {
      if (request.method !== "GET") {
        return json({ error: "method_not_allowed" }, 405, {
          ...corsHeaders(),
          allow: "GET, OPTIONS",
        });
      }
      return json(await authorizationServerMetadata(env), 200, {
        ...corsHeaders(),
        "cache-control": "public, max-age=300",
      });
    }

    // Registered OAuth redirect URI for first-party clients: reports the
    // authorization code (and state) back to the caller. Token exchange and
    // PKCE verification stay at the issuer (/oauth/token).
    if (url.pathname === "/oauth/callback") {
      return json(
        {
          service: "fsmarketing-mcp",
          status: "callback_received",
          code: url.searchParams.get("code"),
          state: url.searchParams.get("state"),
          error: url.searchParams.get("error"),
          error_description: url.searchParams.get("error_description"),
          next: "POST the code to https://clerk.fsmarketing.pro/oauth/token with the PKCE code_verifier.",
        },
        200,
        corsHeaders(),
      );
    }

    if (isMetadataPath) {
      if (request.method !== "GET") {
        return json({ error: "method_not_allowed" }, 405, {
          ...corsHeaders(),
          allow: "GET, OPTIONS",
        });
      }
      return json(metadata(env), 200, corsHeaders());
    }

    if (!isMcpPath) {
      return json({ error: "not_found" }, 404, corsHeaders());
    }

    if (!ALLOWED_MCP_METHODS.has(request.method)) {
      return json({ error: "method_not_allowed" }, 405, {
        ...corsHeaders(),
        allow: "GET, POST, DELETE, OPTIONS",
      });
    }

    const token = readBearer(request);
    if (!token) return challenge(env);

    try {
      await verifyClerkToken(token, env);
    } catch {
      return challenge(env, "invalid_token");
    }

    if (!env.MCP_BACKEND || typeof env.MCP_BACKEND.fetch !== "function") {
      return json({ error: "mcp_backend_unavailable" }, 503, corsHeaders());
    }

    // Forward the original MCP request without rewriting its body, headers,
    // streaming response, session ID, or existing backend tool catalogue.
    return env.MCP_BACKEND.fetch(request);
  },
};
