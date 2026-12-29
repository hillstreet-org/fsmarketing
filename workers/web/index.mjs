/**
 * fsmarketing-web — HillStreet standard edge web worker.
 *
 * Responsibility (v1.0.0): canonical hostname enforcement for the website.
 *   www.fsmarketing.pro/*  ->  301 https://fsmarketing.pro/*  (path + query preserved)
 *
 * The apex/app/admin hostnames stay on their existing Cloudflare Workers / origins;
 * this worker only serves the canonical redirect hostname so the public site has a
 * single canonical origin. See standards/infrastructure/cloudflare/ for the map.
 */
const SERVICE = "fsmarketing-web";
const VERSION = "1.0.0";
const CANONICAL_HOST = "fsmarketing.pro";
const REDIRECT_HOSTS = new Set(["www.fsmarketing.pro"]);

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const host = url.hostname.toLowerCase();

    if (REDIRECT_HOSTS.has(host)) {
      // Always redirect to HTTPS on the canonical host; path and query are preserved.
      const target = new URL(url.pathname + url.search, `https://${CANONICAL_HOST}`);
      return new Response(null, {
        status: 301,
        headers: {
          location: target.toString(),
          "x-served-by": SERVICE,
          "cache-control": "public, max-age=3600",
        },
      });
    }

    if (url.pathname === "/health" || url.pathname === "/live") {
      return Response.json({ status: "ok", service: SERVICE, version: VERSION });
    }
    if (url.pathname === "/version") {
      return Response.json({
        service: SERVICE,
        version: VERSION,
        standard: "HillStreet Domain Architecture v1.0.0",
      });
    }
    if (url.pathname === "/ready") {
      return Response.json({ status: "ready", ready: true, service: SERVICE });
    }

    return Response.json(
      {
        service: SERVICE,
        version: VERSION,
        role: "canonical-hostname-redirect",
        canonical: `https://${CANONICAL_HOST}`,
      },
      { status: 404 }
    );
  },
};
