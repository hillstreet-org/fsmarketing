// fsmarketing-hooks — HillStreet standard webhook gateway
// Hostname: https://hooks.fsmarketing.pro
// Routes:   /health /ready /version
//           /v1/inbound/{github|tiktok|zapier|apify|cloudflare}
//           /v1/outbound
// Design:   HMAC-SHA256 signature verification, timestamp replay window,
//           KV-backed idempotency, R2 event archive, structured JSON logs.

const SERVICE = "fsmarketing-hooks";
const VERSION = "1.0.0";
const PROVIDERS = ["github", "tiktok", "zapier", "apify", "cloudflare"];
const MAX_BODY_BYTES = 1024 * 1024; // 1 MiB
const REPLAY_WINDOW_SECONDS = 300;
const IDEMPOTENCY_TTL_SECONDS = 60 * 60 * 24;

const SIGNATURE_HEADERS = {
  github: ["x-hub-signature-256"],
  tiktok: ["x-tiktok-signature", "x-fsmarketing-signature"],
  zapier: ["x-fsmarketing-signature", "x-zapier-signature"],
  apify: ["x-apify-signature", "x-fsmarketing-signature"],
  cloudflare: ["x-fsmarketing-signature", "x-cloudflare-signature"],
};

const SECRET_BINDING = {
  github: "GITHUB_WEBHOOK_SECRET",
  tiktok: "TIKTOK_WEBHOOK_SECRET",
  zapier: "ZAPIER_WEBHOOK_SECRET",
  apify: "APIFY_WEBHOOK_SECRET",
  cloudflare: "CLOUDFLARE_WEBHOOK_SECRET",
};

const DEFAULT_CORS = "https://fsmarketing.pro,https://app.fsmarketing.pro";

function jsonResponse(data, status = 200, request = null, env = null) {
  const headers = { "content-type": "application/json; charset=utf-8" };
  const origin = request?.headers.get("origin");
  if (origin && corsAllowed(origin, env)) {
    headers["access-control-allow-origin"] = origin;
    headers["vary"] = "Origin";
    headers["access-control-allow-headers"] = "content-type, x-fsmarketing-signature, x-fsmarketing-timestamp, x-fsmarketing-delivery";
    headers["access-control-allow-methods"] = "POST, GET, OPTIONS";
  }
  return new Response(JSON.stringify(data), { status, headers });
}

function corsAllowed(origin, env) {
  const raw = env?.CORS_ORIGINS || DEFAULT_CORS;
  return raw.split(",").map((s) => s.trim()).filter(Boolean).includes(origin);
}

function log(event, fields) {
  console.log(JSON.stringify({ service: SERVICE, version: VERSION, event, ts: new Date().toISOString(), ...fields }));
}

function toHex(buf) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function sha256Hex(text) {
  return toHex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
}

async function hmacHex(secret, bodyBytes) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return toHex(await crypto.subtle.sign("HMAC", key, bodyBytes));
}

function constantTimeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let out = 0;
  for (let i = 0; i < a.length; i += 1) out |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return out === 0;
}

function normalizeSignature(value) {
  if (!value) return null;
  const trimmed = value.trim();
  const eq = trimmed.indexOf("=");
  return (eq > -1 ? trimmed.slice(eq + 1) : trimmed).toLowerCase();
}

function checkReplay(request) {
  const raw = request.headers.get("x-fsmarketing-timestamp");
  if (!raw) return { ok: true, skipped: true };
  const seconds = Number(raw);
  if (!Number.isFinite(seconds)) return { ok: false, reason: "invalid_timestamp" };
  const skew = Math.abs(Math.floor(Date.now() / 1000) - seconds);
  if (skew > REPLAY_WINDOW_SECONDS) return { ok: false, reason: "replay_window_exceeded", skew };
  return { ok: true, skew };
}

async function handleInbound(request, env, provider) {
  if (request.method !== "POST") {
    return jsonResponse({ error: "method_not_allowed" }, 405, request, env);
  }
  const secret = env[SECRET_BINDING[provider]];
  if (!secret) {
    log("inbound_not_configured", { provider });
    return jsonResponse({ error: "provider_not_configured", provider }, 503, request, env);
  }

  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > MAX_BODY_BYTES) {
    return jsonResponse({ error: "payload_too_large" }, 413, request, env);
  }
  const bodyBytes = await request.arrayBuffer();
  if (bodyBytes.byteLength === 0) return jsonResponse({ error: "empty_body" }, 400, request, env);
  if (bodyBytes.byteLength > MAX_BODY_BYTES) {
    return jsonResponse({ error: "payload_too_large" }, 413, request, env);
  }

  const replay = checkReplay(request);
  if (!replay.ok) {
    log("inbound_rejected", { provider, reason: replay.reason });
    return jsonResponse({ error: "replay_protection", reason: replay.reason }, 401, request, env);
  }

  let provided = null;
  for (const header of SIGNATURE_HEADERS[provider]) {
    const value = request.headers.get(header);
    if (value) {
      provided = normalizeSignature(value);
      break;
    }
  }
  if (!provided) return jsonResponse({ error: "missing_signature" }, 401, request, env);

  const expected = await hmacHex(secret, bodyBytes);
  if (!constantTimeEqual(provided, expected)) {
    log("inbound_rejected", { provider, reason: "invalid_signature" });
    return jsonResponse({ error: "invalid_signature" }, 401, request, env);
  }

  const contentType = request.headers.get("content-type") || "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return jsonResponse({ error: "unsupported_media_type", expected: "application/json" }, 415, request, env);
  }
  let payload;
  try {
    payload = JSON.parse(new TextDecoder().decode(bodyBytes));
  } catch {
    return jsonResponse({ error: "invalid_json" }, 400, request, env);
  }

  const deliveryId =
    request.headers.get("x-fsmarketing-delivery") ||
    request.headers.get("x-github-delivery") ||
    request.headers.get("webhook-id") ||
    (await sha256Hex(new TextDecoder().decode(bodyBytes))).slice(0, 32);
  const idempotencyKey = `hooks:idem:${provider}:${deliveryId}`;

  if (env.IDEMPOTENCY) {
    const seen = await env.IDEMPOTENCY.get(idempotencyKey);
    if (seen) {
      log("inbound_duplicate", { provider, deliveryId });
      return jsonResponse({ received: true, duplicate: true, deliveryId, provider }, 200, request, env);
    }
  }

  const receivedAt = new Date().toISOString();
  if (env.MEDIA) {
    try {
      await env.MEDIA.put(
        `events/inbound/${provider}/${receivedAt.slice(0, 10)}/${deliveryId}.json`,
        JSON.stringify({ provider, deliveryId, receivedAt, signatureVerified: true, payload }),
        { httpMetadata: { contentType: "application/json" } },
      );
    } catch (err) {
      log("archive_failed", { provider, deliveryId, error: String(err) });
    }
  }
  if (env.IDEMPOTENCY) {
    await env.IDEMPOTENCY.put(idempotencyKey, JSON.stringify({ provider, deliveryId, receivedAt }), {
      expirationTtl: IDEMPOTENCY_TTL_SECONDS,
    });
  }

  log("inbound_accepted", { provider, deliveryId, bytes: bodyBytes.byteLength });
  return jsonResponse({ received: true, duplicate: false, deliveryId, provider, receivedAt }, 202, request, env);
}

async function handleOutbound(request, env) {
  if (request.method !== "POST") {
    return jsonResponse({ error: "method_not_allowed" }, 405, request, env);
  }
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "invalid_json" }, 400, request, env);
  }
  if (!body || typeof body !== "object" || !body.type) {
    return jsonResponse({ error: "validation_failed", detail: "type is required" }, 400, request, env);
  }
  const dispatchId = `out_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
  const record = { dispatchId, createdAt: new Date().toISOString(), type: String(body.type), data: body.data ?? null };
  if (env.MEDIA) {
    try {
      await env.MEDIA.put(`events/outbound/${dispatchId}.json`, JSON.stringify(record), {
        httpMetadata: { contentType: "application/json" },
      });
    } catch (err) {
      log("outbound_archive_failed", { dispatchId, error: String(err) });
    }
  }
  log("outbound_queued", { dispatchId, type: record.type });
  return jsonResponse({ queued: true, dispatchId }, 202, request, env);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";

    if (request.method === "OPTIONS") {
      const origin = request.headers.get("origin");
      if (origin && corsAllowed(origin, env)) {
        return new Response(null, {
          status: 204,
          headers: {
            "access-control-allow-origin": origin,
            "access-control-allow-methods": "POST, GET, OPTIONS",
            "access-control-allow-headers": "content-type, x-fsmarketing-signature, x-fsmarketing-timestamp, x-fsmarketing-delivery",
            "access-control-max-age": "86400",
            vary: "Origin",
          },
        });
      }
      return new Response(null, { status: 204 });
    }

    if (path === "/") {
      return jsonResponse({ service: SERVICE, version: VERSION, providers: PROVIDERS, endpoints: ["/health", "/ready", "/version", "/v1/inbound/{provider}", "/v1/outbound"] }, 200, request, env);
    }
    if (path === "/health" || path === "/live") {
      return jsonResponse({ status: "ok", service: SERVICE, version: VERSION }, 200, request, env);
    }
    if (path === "/ready") {
      const checks = {
        idempotency: Boolean(env.IDEMPOTENCY),
        archive: Boolean(env.MEDIA),
        providersConfigured: PROVIDERS.filter((p) => Boolean(env[SECRET_BINDING[p]])),
      };
      const ready = checks.idempotency && checks.archive;
      return jsonResponse({ status: ready ? "ready" : "degraded", ready, service: SERVICE, checks }, ready ? 200 : 503, request, env);
    }
    if (path === "/version") {
      return jsonResponse({ service: SERVICE, version: VERSION, standard: "HillStreet Domain Architecture v1.0.0" }, 200, request, env);
    }

    const inbound = path.match(/^\/v1\/inbound\/([a-z0-9-]+)$/);
    if (inbound) {
      const provider = inbound[1];
      if (!PROVIDERS.includes(provider)) {
        return jsonResponse({ error: "unknown_provider", supported: PROVIDERS }, 404, request, env);
      }
      return handleInbound(request, env, provider);
    }

    if (path === "/v1/outbound") return handleOutbound(request, env);

    return jsonResponse({ error: "not_found", path }, 404, request, env);
  },
};
