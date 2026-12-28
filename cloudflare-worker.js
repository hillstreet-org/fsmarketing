/**
 * FSMarketing v1.0.0 — Cloudflare Worker Gateway
 * Project: FSMarketing (slug: fsmarketing, domain: fsmarketing.pro)
 *
 * Hostname routing (no redundant /api prefix on api.fsmarketing.pro):
 *   - fsmarketing.pro / www.*     -> canonical redirect to https://app.fsmarketing.pro
 *   - api.fsmarketing.pro/*       -> proxies /health, /ready, /version, /docs, /openapi.json, /v1/* to ORIGIN_URL
 *   - mcp.fsmarketing.pro/*       -> proxies /mcp, /health, /ready, /version to ORIGIN_URL
 *   - hooks.fsmarketing.pro/*     -> proxies /health, /ready, /v1/inbound/:provider, /v1/outbound to ORIGIN_URL
 *   - docs.fsmarketing.pro        -> redirects to API docs or GitBook URL when set
 *   - status.fsmarketing.pro      -> returns live health status JSON from ORIGIN_URL/health
 */

const ALLOWED_ORIGINS = new Set([
  'https://fsmarketing.pro',
  'https://www.fsmarketing.pro',
  'https://app.fsmarketing.pro',
  'https://admin.fsmarketing.pro',
  'https://api.fsmarketing.pro',
  'https://mcp.fsmarketing.pro',
  'https://hooks.fsmarketing.pro',
  'https://docs.fsmarketing.pro',
  'https://status.fsmarketing.pro',
]);

const STANDARD_ROUTES = {
  website: 'https://fsmarketing.pro/',
  app: 'https://app.fsmarketing.pro/',
  admin: 'https://admin.fsmarketing.pro/',
  api: 'https://api.fsmarketing.pro/v1/',
  apiHealth: 'https://api.fsmarketing.pro/health',
  apiDocs: 'https://api.fsmarketing.pro/docs',
  openApi: 'https://api.fsmarketing.pro/openapi.json',
  mcp: 'https://mcp.fsmarketing.pro/mcp',
  mcpHealth: 'https://mcp.fsmarketing.pro/health',
  hooks: 'https://hooks.fsmarketing.pro/v1/inbound/',
  docs: 'https://docs.fsmarketing.pro/',
  status: 'https://status.fsmarketing.pro/',
};

function isAllowedOrigin(origin) {
  if (!origin) return false;
  if (ALLOWED_ORIGINS.has(origin)) return true;
  try {
    return /\.fsmarketing\.pro$/i.test(new URL(origin).hostname);
  } catch {
    return false;
  }
}

function corsHeaders(origin) {
  const allowOrigin = isAllowedOrigin(origin) ? origin : 'https://app.fsmarketing.pro';
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers':
      'Content-Type, Authorization, Mcp-Session-Id, Idempotency-Key, X-Signature-256, X-Hub-Signature-256, X-Webhook-Signature',
    'Access-Control-Allow-Credentials': 'true',
    'X-HillStreet-Standard': '1.0.0',
    'X-Content-Type-Options': 'nosniff',
  };
}

function jsonResponse(payload, status, origin) {
  return new Response(JSON.stringify(payload, null, 2), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders(origin) },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const hostname = url.hostname.toLowerCase();
    const origin = request.headers.get('Origin') || '';

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    // Root & www -> canonical app
    if (hostname === 'fsmarketing.pro' || hostname === 'www.fsmarketing.pro') {
      return Response.redirect(`https://app.fsmarketing.pro${url.pathname}${url.search}`, 302);
    }

    // Docs shortcut -> configured GitBook URL or API docs
    if (hostname === 'docs.fsmarketing.pro') {
      const docsTarget = (env.DOCS_URL || 'https://api.fsmarketing.pro/docs').replace(/\/$/, '');
      return Response.redirect(`${docsTarget}${url.pathname === '/' ? '' : url.pathname}${url.search}`, 302);
    }

    const backendOrigin = (env.ORIGIN_URL || '').replace(/\/$/, '');
    if (!backendOrigin) {
      return jsonResponse(
        {
          ok: false,
          service: 'fsmarketing-gateway',
          standard: 'fsmarketing-standard@1.0.0',
          error: 'ORIGIN_URL is not configured yet in Cloudflare Worker variables.',
          routes: STANDARD_ROUTES,
        },
        503,
        origin
      );
    }

    // Route mapping per HillStreet Domain Standard v1.0.0
    let targetPath = url.pathname || '/';

    if (hostname === 'status.fsmarketing.pro') {
      targetPath = targetPath === '/ready' ? '/ready' : '/health';
    } else if (hostname === 'mcp.fsmarketing.pro') {
      if (targetPath === '/' || targetPath === '') targetPath = '/mcp';
    } else if (hostname === 'api.fsmarketing.pro') {
      // Never double-prefix /api/api or require /api/v1 — keep /health, /ready, /version, /docs, /openapi.json, /v1/* clean
      if (targetPath === '/' || targetPath === '') {
        return jsonResponse(
          {
            ok: true,
            service: 'fsmarketing-api',
            standard: 'fsmarketing-standard@1.0.0',
            version: 'v1',
            endpoints: {
              health: '/health',
              ready: '/ready',
              version: '/version',
              docs: '/docs',
              openapi: '/openapi.json',
              v1: '/v1',
            },
          },
          200,
          origin
        );
      }
      if (targetPath.startsWith('/api/v1/')) {
        // Guard against accidental redundant /api/v1 prefix
        targetPath = targetPath.replace(/^\/api\/v1\//, '/v1/');
      }
    } else if (hostname === 'hooks.fsmarketing.pro') {
      if (targetPath === '/' || targetPath === '') {
        return jsonResponse(
          {
            ok: true,
            service: 'fsmarketing-hooks',
            standard: 'fsmarketing-standard@1.0.0',
            endpoints: {
              health: '/health',
              ready: '/ready',
              inbound: '/v1/inbound/{provider}',
              outbound: '/v1/outbound',
            },
          },
          200,
          origin
        );
      }
    }

    const targetUrl = `${backendOrigin}${targetPath}${url.search}`;
    const proxyHeaders = new Headers(request.headers);
    proxyHeaders.set('X-Forwarded-Host', hostname);
    proxyHeaders.set('X-Forwarded-Proto', url.protocol.replace(':', ''));

    const proxyReq = new Request(targetUrl, {
      method: request.method,
      headers: proxyHeaders,
      body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
      redirect: 'follow',
    });

    const upstream = await fetch(proxyReq);
    const respHeaders = new Headers(upstream.headers);
    const extraCors = corsHeaders(origin);
    for (const [k, v] of Object.entries(extraCors)) {
      respHeaders.set(k, v);
    }

    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: respHeaders,
    });
  },
};
