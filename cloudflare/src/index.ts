import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";

export interface Env {
  DB: D1Database;
  ASSETS: R2Bucket;
  JOB_QUEUE: Queue;
  CLERK_ISSUER?: string;
  CLERK_JWKS_URL?: string;
  CLERK_SECRET_KEY?: string;
  CLERK_AUTHORIZED_PARTIES?: string;
  DEFAULT_ORGANIZATION_ID?: string;
  R2_STORAGE_ENABLED?: string;
  OPEN_CONNECT_BASE_URL?: string;
  OPEN_CONNECT_API_KEY?: string;
  APP_ENV?: string;
}

interface Identity {
  userId: string;
  organizationId: string;
  role: string;
}

const OPEN_CONNECT_MODELS = new Set([
  "open-connect/auto",
  "open-connect/fast",
  "open-connect/balanced",
  "open-connect/reasoning",
  "open-connect/coding",
  "open-connect/vision",
]);

export function normalizeOpenConnectRequest(value: unknown): {
  model: string;
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>;
  max_tokens: number;
} | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  const model = typeof body.model === "string" && body.model.trim()
    ? body.model.trim()
    : "open-connect/auto";
  if (!OPEN_CONNECT_MODELS.has(model)) return null;
  if (!Array.isArray(body.messages) || body.messages.length < 1 || body.messages.length > 20) return null;
  const messages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [];
  for (const item of body.messages) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const message = item as Record<string, unknown>;
    if (message.role !== "system" && message.role !== "user" && message.role !== "assistant") return null;
    if (typeof message.content !== "string" || message.content.length < 1 || message.content.length > 4000) return null;
    messages.push({ role: message.role, content: message.content });
  }
  const maxTokens = body.max_tokens === undefined ? 512 : body.max_tokens;
  if (typeof maxTokens !== "number" || !Number.isInteger(maxTokens) || maxTokens < 1 || maxTokens > 2048) return null;
  return { model, messages, max_tokens: maxTokens };
}

const json = (data: unknown, status = 200): Response =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

function authorizedAdmin(
  payload: JWTPayload,
  publicMetadata: Record<string, unknown>,
  defaultOrganizationId?: string,
): Identity | null {
  const userId = typeof payload.sub === "string" ? payload.sub : "";
  const orgRole = typeof payload.org_role === "string" ? payload.org_role : "";
  const permissions = Array.isArray(payload.org_permissions) ? payload.org_permissions : [];
  const platformRole = typeof publicMetadata.role === "string" ? publicMetadata.role.toLowerCase() : "";
  const isPlatformAdmin = ["owner", "admin"].includes(platformRole);
  const isOrgAdmin = orgRole === "org:admin"
    || permissions.some((p) => ["org:sys_memberships:manage", "org:sys_profile:manage"].includes(String(p)));
  const claimOrganizationId = typeof payload.org_id === "string" ? payload.org_id : "";
  const organizationId = claimOrganizationId || (isPlatformAdmin ? defaultOrganizationId || "" : "");
  if (!userId || !organizationId || (!isPlatformAdmin && !isOrgAdmin)) return null;
  return { userId, organizationId, role: platformRole || orgRole || "admin" };
}

async function authenticate(request: Request, env: Env): Promise<Identity | null> {
  const token = request.headers.get("Authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token || !env.CLERK_ISSUER || !env.CLERK_JWKS_URL || !env.CLERK_SECRET_KEY) return null;
  try {
    const issuer = env.CLERK_ISSUER.replace(/\/$/, "");
    const jwks = createRemoteJWKSet(new URL(env.CLERK_JWKS_URL));
    const allowed = (env.CLERK_AUTHORIZED_PARTIES || "").split(",").map((x) => x.trim()).filter(Boolean);
    if (!allowed.length) return null;
    const { payload } = await jwtVerify(token, jwks, { issuer });
    if (typeof payload.azp !== "string" || !allowed.includes(payload.azp)) return null;
    if (typeof payload.sub !== "string" || !payload.sub) return null;
    const userResponse = await fetch(`https://api.clerk.com/v1/users/${encodeURIComponent(payload.sub)}`, {
      headers: { Authorization: `Bearer ${env.CLERK_SECRET_KEY}`, Accept: "application/json" },
    });
    if (!userResponse.ok) return null;
    const user = await userResponse.json() as { public_metadata?: unknown };
    const metadata = user.public_metadata && typeof user.public_metadata === "object" && !Array.isArray(user.public_metadata)
      ? user.public_metadata as Record<string, unknown>
      : {};
    return authorizedAdmin(payload, metadata, env.DEFAULT_ORGANIZATION_ID);
  } catch {
    return null;
  }
}

export default {
  async fetch(request: Request, env: Env, _ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/health") {
      return json({ status: "ok", service: "fsmarketing-api", environment: env.APP_ENV || "unknown" });
    }

    if (!url.pathname.startsWith("/api/v1/")) return json({ error: "not_found" }, 404);
    const identity = await authenticate(request, env);
    if (!identity) return json({ error: "unauthorized" }, 401);

    if (request.method === "POST" && url.pathname === "/api/v1/ai/chat") {
      const normalized = await request.json().then(normalizeOpenConnectRequest).catch(() => null);
      if (!normalized) return json({ error: "invalid_or_disallowed_model_request" }, 422);
      if (!env.OPEN_CONNECT_API_KEY) return json({ error: "open_connect_not_configured" }, 503);
      let base = env.OPEN_CONNECT_BASE_URL || "https://open-connect.site/v1";
      while (base.endsWith("/")) base = base.slice(0, -1);
      let endpoint: URL;
      try {
        endpoint = new URL(base);
        if (endpoint.protocol !== "https:" || endpoint.hostname !== "open-connect.site" || endpoint.pathname !== "/v1") {
          return json({ error: "open_connect_endpoint_not_allowed" }, 503);
        }
      } catch {
        return json({ error: "open_connect_endpoint_not_allowed" }, 503);
      }
      try {
        const upstream = await fetch(new URL("/v1/chat/completions", endpoint.origin), {
          method: "POST",
          headers: { Authorization: `Bearer ${env.OPEN_CONNECT_API_KEY}`, "Content-Type": "application/json" },
          body: JSON.stringify(normalized),
          signal: AbortSignal.timeout(30_000),
          redirect: "manual"
        });
        const payload = await upstream.json().catch(() => null);
        if (!upstream.ok) {
          const upstreamCode = payload && typeof payload === "object"
            ? (payload as { error?: { code?: unknown } }).error?.code
            : undefined;
          const code = typeof upstreamCode === "string" ? upstreamCode : "open_connect_upstream_error";
          const status = [400, 401, 403, 429].includes(upstream.status) ? upstream.status : 502;
          return json({ error: code }, status);
        }
        return json(payload);
      } catch {
        return json({ error: "open_connect_unavailable" }, 502);
      }
    }

    if (request.method === "GET" && url.pathname === "/api/v1/products") {
      const limit = Math.min(Math.max(Number(url.searchParams.get("limit") || 25), 1), 100);
      const result = await env.DB.prepare(
        "SELECT id, source_type, source_product_id, canonical_url, title, description, review_state, created_at, updated_at FROM products WHERE organization_id = ? ORDER BY created_at DESC LIMIT ?"
      ).bind(identity.organizationId, limit).all();
      return json({ products: result.results });
    }

    if (request.method === "POST" && url.pathname === "/api/v1/products") {
      let body: Record<string, unknown>;
      try { body = await request.json() as Record<string, unknown>; }
      catch { return json({ error: "invalid_json" }, 400); }
      const title = typeof body.title === "string" ? body.title.trim() : "";
      const description = typeof body.description === "string" ? body.description.trim() : "";
      const sourceType = typeof body.source_type === "string" ? body.source_type : "user_supplied";
      const sourceProductId = typeof body.source_product_id === "string" ? body.source_product_id.trim() : null;
      const canonicalUrl = typeof body.canonical_url === "string" ? body.canonical_url.trim() : null;
      if (!title || title.length > 180 || description.length > 5000) return json({ error: "invalid_product_fields" }, 422);
      if (!["user_supplied", "official_api", "permitted_feed"].includes(sourceType)) {
        return json({ error: "unsupported_product_source" }, 422);
      }
      if (canonicalUrl) {
        try { if (new URL(canonicalUrl).protocol !== "https:") return json({ error: "https_url_required" }, 422); }
        catch { return json({ error: "invalid_canonical_url" }, 422); }
      }
      if (sourceProductId) {
        const existing = await env.DB.prepare(
          "SELECT id, review_state FROM products WHERE organization_id = ? AND source_type = ? AND source_product_id = ?"
        ).bind(identity.organizationId, sourceType, sourceProductId).first<{ id: string; review_state: string }>();
        if (existing) return json({ product: existing, idempotent_replay: true });
      }
      const id = crypto.randomUUID();
      const now = Math.floor(Date.now() / 1000);
      const requestId = request.headers.get("cf-ray") || crypto.randomUUID();
      await env.DB.batch([
        env.DB.prepare("INSERT INTO products (id, organization_id, source_type, source_product_id, canonical_url, title, description, provenance_json, review_state, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'needs_review', ?, ?)").bind(id, identity.organizationId, sourceType, sourceProductId, canonicalUrl, title, description, JSON.stringify({ source_type: sourceType, canonical_url: canonicalUrl }), now, now),
        env.DB.prepare("INSERT INTO audit_events (id, organization_id, actor_id, action, target_type, target_id, request_id, metadata_json, created_at) VALUES (?, ?, ?, 'product.created', 'product', ?, ?, ?, ?)").bind(crypto.randomUUID(), identity.organizationId, identity.userId, id, requestId, JSON.stringify({ source_type: sourceType }), now)
      ]);
      return json({ product: { id, title, review_state: "needs_review" }, idempotent_replay: false }, 201);
    }

    const productReviewPrefix = "/api/v1/products/";
    const productReviewSuffix = "/review";
    const isProductReview = url.pathname.startsWith(productReviewPrefix) && url.pathname.endsWith(productReviewSuffix);
    if (request.method === "POST" && isProductReview) {
      const productId = url.pathname.slice(productReviewPrefix.length, -productReviewSuffix.length);
      if (!/^[0-9a-f-]{36}$/i.test(productId)) return json({ error: "product_not_found" }, 404);
      let body: { decision?: unknown };
      try { body = await request.json() as typeof body; }
      catch { return json({ error: "invalid_json" }, 400); }
      if (body.decision !== "approved" && body.decision !== "rejected") return json({ error: "invalid_review_decision" }, 422);
      const product = await env.DB.prepare("SELECT id FROM products WHERE id = ? AND organization_id = ?").bind(productId, identity.organizationId).first();
      if (!product) return json({ error: "product_not_found" }, 404);
      const now = Math.floor(Date.now() / 1000);
      await env.DB.prepare("UPDATE products SET review_state = ?, updated_at = ? WHERE id = ? AND organization_id = ?").bind(body.decision, now, productId, identity.organizationId).run();
      await env.DB.prepare("INSERT INTO audit_events (id, organization_id, actor_id, action, target_type, target_id, request_id, metadata_json, created_at) VALUES (?, ?, ?, ?, 'product', ?, ?, '{}', ?)").bind(crypto.randomUUID(), identity.organizationId, identity.userId, `product.${body.decision}`, productId, request.headers.get("cf-ray") || crypto.randomUUID(), now).run();
      return json({ product: { id: productId, review_state: body.decision } });
    }

    if (request.method === "GET" && url.pathname === "/api/v1/jobs") {
      const limit = Math.min(Math.max(Number(url.searchParams.get("limit") || 25), 1), 100);
      const result = await env.DB.prepare(
        "SELECT id, product_id, state, attempts, error_code, created_at, updated_at FROM jobs WHERE organization_id = ? ORDER BY created_at DESC LIMIT ?"
      ).bind(identity.organizationId, limit).all();
      return json({ jobs: result.results });
    }

    if (request.method === "POST" && url.pathname === "/api/v1/jobs") {
      let body: { idempotency_key?: unknown; product_id?: unknown };
      try { body = await request.json() as typeof body; }
      catch { return json({ error: "invalid_json" }, 400); }
      const idempotencyKey = typeof body.idempotency_key === "string" ? body.idempotency_key.trim() : "";
      const productId = typeof body.product_id === "string" ? body.product_id : null;
      if (idempotencyKey.length < 8 || idempotencyKey.length > 128) {
        return json({ error: "invalid_idempotency_key" }, 422);
      }
      const existing = await env.DB.prepare(
        "SELECT id, state FROM jobs WHERE organization_id = ? AND idempotency_key = ?"
      ).bind(identity.organizationId, idempotencyKey).first<{ id: string; state: string }>();
      if (existing) return json({ job: existing, idempotent_replay: true });

      if (productId) {
        const product = await env.DB.prepare(
          "SELECT id, review_state FROM products WHERE id = ? AND organization_id = ?"
        ).bind(productId, identity.organizationId).first<{ id: string; review_state: string }>();
        if (!product) return json({ error: "product_not_found" }, 404);
        if (product.review_state !== "approved") return json({ error: "product_needs_review", review_state: product.review_state }, 409);
      }
      const id = crypto.randomUUID();
      const now = Math.floor(Date.now() / 1000);
      await env.DB.prepare(
        "INSERT INTO jobs (id, organization_id, product_id, state, idempotency_key, created_at, updated_at) VALUES (?, ?, ?, 'awaiting_approval', ?, ?, ?)"
      ).bind(id, identity.organizationId, productId, idempotencyKey, now, now).run();
      return json({ job: { id, state: "awaiting_approval" }, idempotent_replay: false }, 202);
    }

    const approvePrefix = "/api/v1/jobs/";
    const approveSuffix = "/approve";
    const isApprovePath = url.pathname.startsWith(approvePrefix) && url.pathname.endsWith(approveSuffix);
    if (request.method === "POST" && isApprovePath) {
      const jobId = url.pathname.slice(approvePrefix.length, -approveSuffix.length);
      if (!/^[0-9a-f-]{36}$/i.test(jobId)) return json({ error: "job_not_found" }, 404);
      const job = await env.DB.prepare(
        "SELECT id, state FROM jobs WHERE id = ? AND organization_id = ?"
      ).bind(jobId, identity.organizationId).first<{ id: string; state: string }>();
      if (!job) return json({ error: "job_not_found" }, 404);
      if (job.state === "queued" || job.state === "quota_paused") {
        return json({ job, idempotent_replay: true });
      }
      if (job.state !== "awaiting_approval") return json({ error: "invalid_job_state", state: job.state }, 409);
      const now = Math.floor(Date.now() / 1000);
      const approvalId = crypto.randomUUID();
      await env.DB.batch([
        env.DB.prepare("INSERT INTO approvals (id, organization_id, job_id, reviewer_id, decision, notes, created_at) VALUES (?, ?, ?, ?, 'approved', '', ?)").bind(approvalId, identity.organizationId, jobId, identity.userId, now),
        env.DB.prepare("UPDATE jobs SET state = 'queued', updated_at = ? WHERE id = ? AND organization_id = ? AND state = 'awaiting_approval'").bind(now, jobId, identity.organizationId)
      ]);
      try {
        await env.JOB_QUEUE.send({ jobId, organizationId: identity.organizationId, requestedBy: identity.userId });
      } catch {
        await env.DB.prepare("UPDATE jobs SET state = 'quota_paused', error_code = 'QUEUE_DISPATCH_FAILED', updated_at = ? WHERE id = ? AND organization_id = ?").bind(now, jobId, identity.organizationId).run();
        return json({ error: "queue_unavailable", job_id: jobId, state: "quota_paused" }, 503);
      }
      return json({ job: { id: jobId, state: "queued" }, idempotent_replay: false }, 202);
    }

    const assetUpload = url.pathname === "/api/v1/assets" && request.method === "POST";
    if (assetUpload) {
      if (env.R2_STORAGE_ENABLED !== "true") return json({ error: "storage_paused", message: "R2 writes are disabled until account spend controls are verified." }, 503);
      const jobId = url.searchParams.get("job_id") || "";
      const job = await env.DB.prepare("SELECT id, state FROM jobs WHERE id = ? AND organization_id = ?").bind(jobId, identity.organizationId).first<{ id: string; state: string }>();
      if (!job) return json({ error: "job_not_found" }, 404);
      if (job.state === "cancelled" || job.state === "failed") return json({ error: "invalid_job_state" }, 409);
      const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() || "";
      const extensionByType: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "video/mp4": "mp4" };
      const extension = extensionByType[contentType];
      if (!extension) return json({ error: "unsupported_media_type" }, 415);
      const maxBytes = 25 * 1024 * 1024;
      const declaredLength = Number(request.headers.get("content-length") || 0);
      if (declaredLength > maxBytes) return json({ error: "asset_size_limit", max_bytes: maxBytes }, 413);
      const bytes = await request.arrayBuffer();
      if (bytes.byteLength < 1 || bytes.byteLength > maxBytes) return json({ error: "asset_size_limit", max_bytes: maxBytes }, 413);
      const digest = await crypto.subtle.digest("SHA-256", bytes);
      const sha256 = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
      const id = crypto.randomUUID();
      const objectKey = `${identity.organizationId}/${jobId}/${id}.${extension}`;
      await env.ASSETS.put(objectKey, bytes, { httpMetadata: { contentType } });
      const now = Math.floor(Date.now() / 1000);
      try {
        await env.DB.prepare("INSERT INTO assets (id, organization_id, job_id, object_key, media_type, byte_size, sha256, visibility, lifecycle_state, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'private', 'active', ?)").bind(id, identity.organizationId, jobId, objectKey, contentType, bytes.byteLength, sha256, now).run();
      } catch (error) {
        await env.ASSETS.delete(objectKey);
        throw error;
      }
      return json({ asset: { id, job_id: jobId, media_type: contentType, byte_size: bytes.byteLength, sha256 } }, 201);
    }

    const assetPrefix = "/api/v1/assets/";
    const isAssetGet = url.pathname.startsWith(assetPrefix) && !url.pathname.slice(assetPrefix.length).includes("/");
    if (request.method === "GET" && isAssetGet) {
      if (env.R2_STORAGE_ENABLED !== "true") return json({ error: "storage_paused" }, 503);
      const assetId = url.pathname.slice(assetPrefix.length);
      if (!/^[0-9a-f-]{36}$/i.test(assetId)) return json({ error: "asset_not_found" }, 404);
      const asset = await env.DB.prepare("SELECT object_key, media_type, byte_size FROM assets WHERE id = ? AND organization_id = ? AND lifecycle_state = 'active'").bind(assetId, identity.organizationId).first<{ object_key: string; media_type: string; byte_size: number }>();
      if (!asset) return json({ error: "asset_not_found" }, 404);
      const object = await env.ASSETS.get(asset.object_key);
      if (!object) return json({ error: "asset_object_missing" }, 404);
      return new Response(object.body, { headers: { "Content-Type": asset.media_type, "Content-Length": String(asset.byte_size), "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
    }

    return json({ error: "not_found" }, 404);
  },

  async queue(batch: MessageBatch<{ jobId: string; organizationId: string }>, env: Env): Promise<void> {
    for (const message of batch.messages) {
      const payload = message.body;
      if (!payload?.jobId || !payload?.organizationId) {
        message.ack();
        continue;
      }
      // Fail closed until the quota gate and remote renderer have been deployed.
      await env.DB.prepare(
        "UPDATE jobs SET state = 'quota_paused', error_code = 'REMOTE_RENDERER_NOT_CONFIGURED', updated_at = ? WHERE id = ? AND organization_id = ? AND state = 'queued'"
      ).bind(Math.floor(Date.now() / 1000), payload.jobId, payload.organizationId).run();
      message.ack();
    }
  }
};
