import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";

interface Env {
  DB: D1Database;
  ASSETS: R2Bucket;
  JOB_QUEUE: Queue;
  CLERK_ISSUER?: string;
  CLERK_JWKS_URL?: string;
  CLERK_SECRET_KEY?: string;
  CLERK_AUTHORIZED_PARTIES?: string;
  APP_ENV?: string;
}

interface Identity {
  userId: string;
  organizationId: string;
  role: string;
}

const json = (data: unknown, status = 200): Response =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

function authorizedAdmin(payload: JWTPayload, publicMetadata: Record<string, unknown>): Identity | null {
  const userId = typeof payload.sub === "string" ? payload.sub : "";
  const orgId = typeof payload.org_id === "string" ? payload.org_id : "";
  const orgRole = typeof payload.org_role === "string" ? payload.org_role : "";
  const permissions = Array.isArray(payload.org_permissions) ? payload.org_permissions : [];
  const platformRole = typeof publicMetadata.role === "string" ? publicMetadata.role.toLowerCase() : "";
  const isAdmin = ["owner", "admin"].includes(platformRole)
    || orgRole === "org:admin"
    || permissions.some((p) => ["org:sys_memberships:manage", "org:sys_profile:manage"].includes(String(p)));
  if (!userId || !orgId || !isAdmin) return null;
  return { userId, organizationId: orgId, role: platformRole || orgRole || "admin" };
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
    return authorizedAdmin(payload, metadata);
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
        "INSERT INTO jobs (id, organization_id, product_id, state, idempotency_key, created_at, updated_at) VALUES (?, ?, ?, 'queued', ?, ?, ?)"
      ).bind(id, identity.organizationId, productId, idempotencyKey, now, now).run();
      await env.JOB_QUEUE.send({ jobId: id, organizationId: identity.organizationId, requestedBy: identity.userId });
      return json({ job: { id, state: "queued" }, idempotent_replay: false }, 202);
    }

    return json({ error: "not_found" }, 404);
  }
};
