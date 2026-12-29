/**
 * fsmarketing-web — HillStreet standard edge web worker (v2.0.0).
 *
 * Owns the auxiliary web hostnames of the fsmarketing.pro standard so they are
 * served by one edge worker instead of one Worker per hostname:
 *
 *   www.fsmarketing.pro    301 -> https://fsmarketing.pro (path + query preserved)
 *   admin.fsmarketing.pro  operations console (links to every standard endpoint)
 *   auth.fsmarketing.pro   redirects to the Clerk hosted sign-in / sign-up pages
 *   oauth.fsmarketing.pro  OAuth/OIDC discovery + authorize redirect to Clerk
 *   cdn.fsmarketing.pro    public media delivery from R2 (media/ and public/ prefixes only)
 *   agenthub.fsmarketing.pro 302 -> https://app.fsmarketing.pro/agenthub (Agent Hub mirror)
 *
 * Every hostname exposes /health, /live, /ready and /version.
 */
const SERVICE = "fsmarketing-web";
const VERSION = "2.1.0";
const CANONICAL_HOST = "fsmarketing.pro";
const REDIRECT_HOSTS = new Set(["www.fsmarketing.pro"]);
const CLERK_ACCOUNTS = "https://accounts.fsmarketing.pro";
const CLERK_ISSUER = "https://clerk.fsmarketing.pro";
const CDN_PREFIXES = ["media/", "public/"];

function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra },
  });
}

function endpoints(host) {
  return {
    website: `https://${host}`,
    app: "https://app.fsmarketing.pro",
    admin: "https://admin.fsmarketing.pro",
    api: "https://api.fsmarketing.pro",
    apiVersion: "/v1",
    mcp: "https://mcp.fsmarketing.pro/mcp",
    hooks: "https://hooks.fsmarketing.pro/v1",
    docs: "https://docs.fsmarketing.pro",
    status: "https://status.fsmarketing.pro",
    cdn: "https://cdn.fsmarketing.pro",
    auth: "https://auth.fsmarketing.pro",
    oauth: "https://oauth.fsmarketing.pro",
    agenthub: "https://agenthub.fsmarketing.pro",
  };
}

function adminPage() {
  const e = endpoints("fsmarketing.pro");
  const rows = Object.entries(e)
    .filter(([, v]) => String(v).startsWith("https://"))
    .map(([k, v]) => `<tr><td>${k}</td><td><a href="${v}">${v}</a></td></tr>`)
    .join("");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>FSMarketing Admin</title>
<style>
:root{color-scheme:dark}
body{margin:0;background:#0b0d10;color:#d7dde5;font:15px/1.6 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:860px;margin:0 auto;padding:44px 22px 70px}
h1{font-size:24px;margin:0 0 4px;color:#fff}
p.sub{color:#8593a2;font-size:13px;margin:0 0 22px}
table{border-collapse:collapse;width:100%;font-size:14px}
th,td{text-align:left;padding:10px 8px;border-bottom:1px solid #1a222a}
th{font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:#8b97a5}
a{color:#6fd3c7;text-decoration:none}
footer{margin-top:26px;color:#69737f;font-size:12px}
</style></head>
<body><main>
<h1>FSMarketing Admin</h1>
<p class="sub">Operations console · HillStreet Domain Architecture v1.0.0 · ${SERVICE} v${VERSION}</p>
<table><tr><th>Service</th><th>Endpoint</th></tr>${rows}</table>
<footer>Machine-readable: <a href="/api/endpoints">/api/endpoints</a> · <a href="https://status.fsmarketing.pro">live status</a></footer>
</main></body></html>`;
}

async function oauthDiscovery() {
  // Clerk is the identity provider; its OIDC metadata is the source of truth.
  try {
    const response = await fetch(`${CLERK_ISSUER}/.well-known/openid-configuration`, {
      headers: { "user-agent": `${SERVICE}/${VERSION}`, accept: "application/json" },
      cf: { cacheTtl: 300, cacheEverything: true },
    });
    if (response.ok) return await response.json();
  } catch {
    // fall through to the static fallback below
  }
  return {
    issuer: CLERK_ISSUER,
    authorization_endpoint: `${CLERK_ISSUER}/oauth/authorize`,
    token_endpoint: `${CLERK_ISSUER}/oauth/token`,
    userinfo_endpoint: `${CLERK_ISSUER}/oauth/userinfo`,
    jwks_uri: `${CLERK_ISSUER}/.well-known/jwks.json`,
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const host = url.hostname.toLowerCase();
    const path = url.pathname;

    // Canonical hostname enforcement for the public website.
    if (REDIRECT_HOSTS.has(host)) {
      if (path === "/health" || path === "/live" || path === "/ready" || path === "/version") {
        // handled by the shared health handler below
      } else {
        const target = new URL(path + url.search, `https://${CANONICAL_HOST}`);
        return new Response(null, {
          status: 301,
          headers: { location: target.toString(), "x-served-by": SERVICE, "cache-control": "public, max-age=3600" },
        });
      }
    }

    if (path === "/health" || path === "/live") {
      return json({ status: "ok", service: SERVICE, version: VERSION, host });
    }
    if (path === "/ready") {
      return json({ status: "ready", ready: true, service: SERVICE, version: VERSION, host });
    }
    if (path === "/version") {
      return json({
        service: SERVICE,
        version: VERSION,
        standard: "HillStreet Domain Architecture v1.0.0",
        host,
        roles: ["www-redirect", "admin", "auth", "oauth", "cdn", "agenthub"],
      });
    }

    // ---- agenthub.fsmarketing.pro ----------------------------------------
    if (host === "agenthub.fsmarketing.pro") {
      // Registered OAuth redirect URI for the Agent Hub client. Token exchange
      // and PKCE verification stay at the issuer (/oauth/token); this endpoint
      // only reports the authorization code and state back to the caller.
      if (path === "/oauth/callback") {
        return json({
          service: SERVICE,
          client: "fs-marketing-agent-hub",
          status: "callback_received",
          code: url.searchParams.get("code"),
          state: url.searchParams.get("state"),
          error: url.searchParams.get("error"),
          error_description: url.searchParams.get("error_description"),
          next: "POST the code to https://clerk.fsmarketing.pro/oauth/token with the PKCE code_verifier.",
        });
      }
      const target = new URL("/?view=agenthub", "https://app.fsmarketing.pro");
      if (url.search) target.search = `${target.search}&${url.search.replace(/^\?/, "")}`;
      return new Response(null, {
        status: 302,
        headers: { location: target.toString(), "x-served-by": SERVICE, "cache-control": "public, max-age=300" },
      });
    }

    // ---- admin.fsmarketing.pro -------------------------------------------
    if (host === "admin.fsmarketing.pro") {
      if (path === "/api/endpoints") return json({ endpoints: endpoints("fsmarketing.pro") });
      if (path === "/" && (request.method === "GET" || request.method === "HEAD")) {
        return new Response(adminPage(), {
          status: 200,
          headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" },
        });
      }
      return json({ error: "not_found", service: SERVICE, role: "admin" }, 404);
    }

    // ---- auth.fsmarketing.pro --------------------------------------------
    if (host === "auth.fsmarketing.pro") {
      if (path === "/" || path === "/sign-in") {
        return Response.redirect(`${CLERK_ACCOUNTS}/sign-in`, 302);
      }
      if (path === "/sign-up") return Response.redirect(`${CLERK_ACCOUNTS}/sign-up`, 302);
      if (path === "/sign-out") return Response.redirect(`${CLERK_ACCOUNTS}/sign-in`, 302);
      if (path === "/.well-known/openid-configuration") return json(await oauthDiscovery());
      return json({ error: "not_found", service: SERVICE, role: "auth", provider: "clerk", issuer: CLERK_ISSUER }, 404);
    }

    // ---- oauth.fsmarketing.pro -------------------------------------------
    if (host === "oauth.fsmarketing.pro") {
      if (path === "/.well-known/openid-configuration" || path === "/.well-known/oauth-authorization-server") {
        const doc = await oauthDiscovery();
        return json(doc, 200, { "cache-control": "public, max-age=300" });
      }
      if (path === "/") {
        return json(
          {
            service: SERVICE,
            role: "oauth",
            provider: CLERK_ISSUER,
            discovery: [
              "https://oauth.fsmarketing.pro/.well-known/oauth-authorization-server",
              "https://oauth.fsmarketing.pro/.well-known/openid-configuration",
            ],
            authorize: "https://oauth.fsmarketing.pro/authorize",
            token: `${CLERK_ISSUER}/oauth/token`,
            jwks: `${CLERK_ISSUER}/.well-known/jwks.json`,
            protectedResource: "https://mcp.fsmarketing.pro/.well-known/oauth-protected-resource/mcp",
            note: "Token exchange stays on the provider (https://clerk.fsmarketing.pro/oauth/token).",
          },
          200,
          { "cache-control": "public, max-age=300" }
        );
      }
      if (path === "/authorize" || path === "/oauth/authorize") {
        return Response.redirect(`${CLERK_ISSUER}/oauth/authorize${url.search}`, 302);
      }
      return json(
        {
          service: SERVICE,
          role: "oauth",
          discovery: "https://oauth.fsmarketing.pro/.well-known/oauth-authorization-server",
          authorize: "https://oauth.fsmarketing.pro/authorize",
          provider: CLERK_ISSUER,
          note: "Token exchange stays on the provider (https://clerk.fsmarketing.pro/oauth/token).",
        },
        404
      );
    }

    // ---- cdn.fsmarketing.pro ---------------------------------------------
    if (host === "cdn.fsmarketing.pro") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return json({ error: "method_not_allowed" }, 405, { allow: "GET, HEAD" });
      }
      const key = decodeURIComponent(path.replace(/^\/+/, ""));
      if (!key) {
        return json(
          {
            service: SERVICE,
            role: "cdn",
            storage: "r2:fsmarketing-media",
            publicPrefixes: CDN_PREFIXES,
            usage: "https://cdn.fsmarketing.pro/media/<path> or https://cdn.fsmarketing.pro/public/<path>",
            cacheControl: "public, max-age=31536000, immutable",
          },
          200,
          { "cache-control": "public, max-age=300" }
        );
      }
      if (!CDN_PREFIXES.some((prefix) => key.startsWith(prefix))) {
        // Webhook archives (events/*) and every non-public key are never exposed.
        return json({ error: "not_found", service: SERVICE, role: "cdn" }, 404);
      }
      if (!env || !env.MEDIA) return json({ error: "storage_unavailable" }, 503);
      const object = await env.MEDIA.get(key);
      if (!object) return json({ error: "not_found", service: SERVICE, role: "cdn" }, 404);
      const headers = new Headers();
      object.writeHttpMetadata(headers);
      headers.set("etag", object.httpEtag);
      headers.set("cache-control", "public, max-age=31536000, immutable");
      headers.set("access-control-allow-origin", "*");
      headers.set("x-served-by", SERVICE);
      return new Response(request.method === "HEAD" ? null : object.body, { status: 200, headers });
    }

    return json(
      { service: SERVICE, version: VERSION, role: "canonical-hostname-redirect", canonical: `https://${CANONICAL_HOST}` },
      404
    );
  },
};
