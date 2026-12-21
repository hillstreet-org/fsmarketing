import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";

interface Env {
  DB: D1Database;
  ASSETS: R2Bucket;
  JOB_QUEUE: Queue;
  CLERK_ISSUER?: string;
  CLERK_JWKS_URL?: string;
  CLERK_SECRET_KEY?: string;
  CLERK_AUTHORIZED_PARTIES?: string;
  DEFAULT_ORGANIZATION_ID?: string;
  APP_ENV?: string;
}

interface Identity {
  userId: string;
  organizationId: string;
  role: string;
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
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/health") {
      return json({ status: "ok", service: "fsmarketing-api", environment: env.APP_ENV || "unknown" });
    }

    if (!url.pathname.startsWith("/api/v1/")) return json({ error: "not_found" }, 404);
    const identity = await authenticate(request, env);
    if (!identity) return json({ error: "unauthorized" }, 401);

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
          "SELECT id FROM products WHERE id = ? AND organization_id = ?"
        ).bind(productId, identity.organizationId).first();
        if (!product) return json({ error: "product_not_found" }, 404);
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
