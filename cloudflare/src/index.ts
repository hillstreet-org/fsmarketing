import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";
import {
  AGENT_TOKEN_SCOPES,
  createMcpRequestHandler,
  type AgentTokenIdentity,
  type AgentTokenScope,
} from "./mcp";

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
  FFMPEG_BIN?: string;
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

export function normalizeOptionalReference(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  return normalized.length ? normalized : null;
}

export function parseTikTokVideoUrl(value: unknown): { videoId: string; canonicalUrl: string } | null {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" || !["www.tiktok.com", "tiktok.com"].includes(url.hostname.toLowerCase())) return null;
    const match = url.pathname.match(/^\/@[A-Za-z0-9._-]+\/video\/(\d+)\/?$/);
    if (!match) return null;
    return { videoId: match[1], canonicalUrl: `https://www.tiktok.com${url.pathname.replace(/\/$/, "")}` };
  } catch {
    return null;
  }
}

export function csvCell(value: unknown): string {
  let text = value === null || value === undefined ? "" : String(value);
  const first = text.trimStart()[0];
  if (first && ["=", "+", "-", "@"].includes(first)) text = "'" + text;
  return `"${text.replace(/"/g, '""')}"`;
}

export function resolveTikTokTitle(value: unknown, author: unknown, videoId: string): string {
  if (typeof value === "string" && value.trim()) return value.trim().slice(0, 180);
  if (typeof author === "string" && author.trim()) return `TikTok video by ${author.trim().slice(0, 120)}`.slice(0, 180);
  return `TikTok video ${videoId}`.slice(0, 180);
}

type JobRecord = { id: string; state: string };

export async function createJobRecord(
  db: D1Database,
  organizationId: string,
  productId: string | null,
  idempotencyKey: string,
  now: number,
): Promise<{ job: JobRecord; idempotentReplay: boolean; conflict: boolean }> {
  const id = crypto.randomUUID();
  const inserted = await db.prepare(
    "INSERT OR IGNORE INTO jobs (id, organization_id, product_id, state, idempotency_key, created_at, updated_at) VALUES (?, ?, ?, 'awaiting_approval', ?, ?, ?)",
  ).bind(id, organizationId, productId, idempotencyKey, now, now).run();
  if (Number(inserted.meta.changes || 0) > 0) {
    return { job: { id, state: "awaiting_approval" }, idempotentReplay: false, conflict: false };
  }

  const existing = await db.prepare(
    "SELECT id, state, product_id FROM jobs WHERE organization_id = ? AND idempotency_key = ?",
  ).bind(organizationId, idempotencyKey).first<JobRecord & { product_id: string | null }>();
  if (!existing) throw new Error("job_insert_not_applied");
  return {
    job: { id: existing.id, state: existing.state },
    idempotentReplay: true,
    conflict: existing.product_id !== productId,
  };
}

export async function approveJobAtomically(
  db: D1Database,
  input: { jobId: string; organizationId: string; reviewerId: string; requestId: string; now: number },
): Promise<{ status: "approved" | "already_processed" | "not_found" | "invalid_state"; job?: JobRecord }> {
  const approvalId = crypto.randomUUID();
  const auditId = crypto.randomUUID();
  const results = await db.batch([
    db.prepare(
      "UPDATE jobs SET state = 'queued', updated_at = ? WHERE id = ? AND organization_id = ? AND state = 'awaiting_approval'",
    ).bind(input.now, input.jobId, input.organizationId),
    db.prepare(
      "INSERT INTO approvals (id, organization_id, job_id, reviewer_id, decision, notes, created_at) SELECT ?, ?, ?, ?, 'approved', '', ? WHERE changes() > 0",
    ).bind(approvalId, input.organizationId, input.jobId, input.reviewerId, input.now),
    db.prepare(
      "INSERT INTO audit_events (id, organization_id, actor_id, action, target_type, target_id, request_id, metadata_json, created_at) SELECT ?, ?, ?, 'job.approved', 'job', ?, ?, '{}', ? WHERE changes() > 0",
    ).bind(auditId, input.organizationId, input.reviewerId, input.jobId, input.requestId, input.now),
  ]);
  if (Number(results[0]?.meta.changes || 0) > 0) {
    return { status: "approved", job: { id: input.jobId, state: "queued" } };
  }

  const current = await db.prepare(
    "SELECT id, state FROM jobs WHERE id = ? AND organization_id = ?",
  ).bind(input.jobId, input.organizationId).first<JobRecord>();
  if (!current) return { status: "not_found" };
  if (current.state === "queued" || current.state === "quota_paused") {
    return { status: "already_processed", job: current };
  }
  return { status: "invalid_state", job: current };
}

export async function reviewProductAtomically(
  db: D1Database,
  input: { productId: string; organizationId: string; actorId: string; decision: "approved" | "rejected"; requestId: string; now: number },
): Promise<{ status: "updated" | "not_found" }> {
  const results = await db.batch([
    db.prepare(
      "UPDATE products SET review_state = ?, updated_at = ? WHERE id = ? AND organization_id = ?",
    ).bind(input.decision, input.now, input.productId, input.organizationId),
    db.prepare(
      "INSERT INTO audit_events (id, organization_id, actor_id, action, target_type, target_id, request_id, metadata_json, created_at) SELECT ?, ?, ?, ?, 'product', ?, ?, '{}', ? WHERE changes() > 0",
    ).bind(crypto.randomUUID(), input.organizationId, input.actorId, `product.${input.decision}`, input.productId, input.requestId, input.now),
  ]);
  return Number(results[0]?.meta.changes || 0) > 0 ? { status: "updated" } : { status: "not_found" };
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

function isAgentTokenScope(value: unknown): value is AgentTokenScope {
  return typeof value === "string" && AGENT_TOKEN_SCOPES.includes(value as AgentTokenScope);
}

function parseAgentTokenScopes(scopesJson: string): AgentTokenScope[] | null {
  let scopes: unknown;
  try {
    scopes = JSON.parse(scopesJson);
  } catch {
    return null;
  }
  return Array.isArray(scopes) && scopes.every(isAgentTokenScope) ? scopes : null;
}

export async function digestAgentToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function authenticateAgentToken(request: Request, env: Env): Promise<AgentTokenIdentity | null> {
  const token = request.headers.get("Authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!token || token.length > 256 || !env.DB) return null;
  const tokenDigest = await digestAgentToken(token);
  const row = await env.DB.prepare(
    "SELECT id, organization_id, label, scopes_json, created_by FROM agent_tokens WHERE token_digest = ? AND revoked_at IS NULL AND expires_at > ?",
  ).bind(tokenDigest, Math.floor(Date.now() / 1000)).first<{
    id: string;
    organization_id: string;
    label: string;
    scopes_json: string;
    created_by: string;
  }>();
  if (!row) return null;

  const scopes = parseAgentTokenScopes(row.scopes_json);
  if (!scopes) {
    console.error("Invalid scope metadata for agent token", { tokenId: row.id });
    return null;
  }
  return {
    id: row.id,
    organizationId: row.organization_id,
    label: row.label,
    createdBy: row.created_by,
    scopes,
  };
}

function agentApiRequiredScope(method: string, pathname: string): AgentTokenScope | null {
  if (method === "GET" && pathname === "/api/v1/jobs") return "jobs:read";
  if (method === "POST" && pathname === "/api/v1/jobs") return "jobs:create";
  const jobPrefix = "/api/v1/jobs/";
  if (
    method === "GET"
    && pathname.startsWith(jobPrefix)
    && !pathname.slice(jobPrefix.length).includes("/")
  ) return "jobs:read";
  return null;
}

function generateAgentToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const encoded = btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
  return `fsm_${encoded}`;
}

interface AgentTokenCursor {
  createdAt: number;
  id: string;
}

function encodeAgentTokenCursor(createdAt: number, id: string): string {
  return btoa(JSON.stringify({ created_at: createdAt, id }))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function parseAgentTokenCursor(value: string | null): AgentTokenCursor | null {
  if (!value || value.length > 512) return null;
  try {
    const padded = value.replace(/-/g, "+").replace(/_/g, "/")
      + "=".repeat((4 - value.length % 4) % 4);
    const decoded: unknown = JSON.parse(atob(padded));
    if (!decoded || typeof decoded !== "object" || Array.isArray(decoded)) return null;
    const cursor = decoded as Record<string, unknown>;
    if (
      typeof cursor.created_at !== "number"
      || !Number.isSafeInteger(cursor.created_at)
      || cursor.created_at < 0
      || typeof cursor.id !== "string"
      || !/^[0-9a-f-]{36}$/i.test(cursor.id)
    ) return null;
    return { createdAt: cursor.created_at, id: cursor.id };
  } catch {
    return null;
  }
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/health") {
      return json({ status: "ok", service: "fsmarketing-api", environment: env.APP_ENV || "unknown" });
    }

    if (request.method === "GET" && url.pathname === "/") {
      return new Response(
        `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>FSMarketing</title><style>body{font-family:system-ui,sans-serif;margin:0;background:#0f172a;color:#e2e8f0;display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:100vh} h1{font-size:2.5rem;margin:0} p{color:#94a3b8;font-size:1.125rem;margin-top:.5rem} .row{display:flex;gap:12px;margin-top:1.5rem} a{display:inline-block;padding:10px 20px;border-radius:8px;border:1px solid #cbd5e1;text-decoration:none;color:#e2e8f0;font-size:1rem} a.primary{background:#0f172a;border-color:#0f172a;color:#fff} a:hover{filter:brightness(1.1)} .sub{margin-top:2rem;color:#64748b;font-size:.875rem}</style></head><body><h1>FSMarketing</h1><p>Affiliate short-form video rendering &amp; AI video editing platform.</p><div class="row"><a class="primary" href="/sign-in">Sign in</a><a href="/sign-up">Create account</a></div><p class="sub">Health: <a href="/health" style="color:#22c55e">/health</a> &bull; API: <a href="/api/v1/products" style="color:#38bdf8">/api/v1/products</a></p></body></html>`,
        { status: 200, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=60" } }
      );
    }

    if (url.pathname === "/mcp") {
      if (!env.DB) return json({ error: "database_not_configured" }, 503);
      const agentToken = await authenticateAgentToken(request, env);
      if (!agentToken) return json({ error: "unauthorized" }, 401);
      if (!agentToken.scopes.includes("mcp:read")) {
        return json({ error: "insufficient_scope", required_scope: "mcp:read" }, 403);
      }
      const handler = createMcpRequestHandler(env.DB, agentToken, createJobRecord);
      return handler(request, env, ctx);
    }

    if (!url.pathname.startsWith("/api/v1/")) return json({ error: "not_found" }, 404);
    const clerkIdentity = await authenticate(request, env);
    const agentToken = clerkIdentity ? null : await authenticateAgentToken(request, env);
    if (!clerkIdentity && !agentToken) return json({ error: "unauthorized" }, 401);
    if (!env.DB) return json({ error: "database_not_configured" }, 503);
    if (agentToken) {
      const requiredScope = agentApiRequiredScope(request.method, url.pathname);
      if (!requiredScope || !agentToken.scopes.includes(requiredScope)) {
        return json({ error: "insufficient_scope", required_scope: requiredScope }, 403);
      }
    }
    const identity: Identity = clerkIdentity || {
      userId: agentToken!.createdBy,
      organizationId: agentToken!.organizationId,
      role: "agent",
    };

    if (request.method === "GET" && url.pathname === "/api/v1/agent-tokens") {
      if (agentToken) return json({ error: "forbidden" }, 403);
      const rawLimit = url.searchParams.get("limit");
      const limit = rawLimit === null ? 100 : Number(rawLimit);
      if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
        return json({ error: "invalid_limit" }, 422);
      }
      const includeHistory = url.searchParams.get("include_history") ?? "false";
      if (includeHistory !== "true" && includeHistory !== "false") {
        return json({ error: "invalid_include_history" }, 422);
      }
      const rawCursor = url.searchParams.get("cursor");
      const cursor = parseAgentTokenCursor(rawCursor);
      if (rawCursor !== null && !cursor) return json({ error: "invalid_cursor" }, 400);

      const now = Math.floor(Date.now() / 1000);
      const clauses = ["organization_id = ?"];
      const bindings: (string | number)[] = [identity.organizationId];
      if (includeHistory === "false") {
        clauses.push("revoked_at IS NULL", "expires_at > ?");
        bindings.push(now);
      }
      if (cursor) {
        clauses.push("(created_at < ? OR (created_at = ? AND id < ?))");
        bindings.push(cursor.createdAt, cursor.createdAt, cursor.id);
      }
      const result = await env.DB.prepare(
        `SELECT id, label, scopes_json, created_at, expires_at, revoked_at
         FROM agent_tokens
         WHERE ${clauses.join(" AND ")}
         ORDER BY created_at DESC, id DESC
         LIMIT ?`,
      ).bind(...bindings, limit + 1).all<{
        id: string;
        label: string;
        scopes_json: string;
        created_at: number;
        expires_at: number;
        revoked_at: number | null;
      }>();
      const page = result.results.slice(0, limit);
      const tokens: Array<{
        id: string;
        label: string;
        scopes: AgentTokenScope[];
        created_at: number;
        expires_at: number;
        revoked_at: number | null;
      }> = [];
      for (const row of page) {
        const scopes = parseAgentTokenScopes(row.scopes_json);
        if (!scopes) {
          console.error("Invalid scope metadata for agent token", { tokenId: row.id });
          return json({ error: "agent_token_metadata_invalid" }, 500);
        }
        tokens.push({
          id: row.id,
          label: row.label,
          scopes,
          created_at: row.created_at,
          expires_at: row.expires_at,
          revoked_at: row.revoked_at,
        });
      }
      const hasMore = result.results.length > limit;
      const last = page.at(-1);
      return json({
        tokens,
        next_cursor: hasMore && last ? encodeAgentTokenCursor(last.created_at, last.id) : null,
      });
    }

    if (request.method === "POST" && url.pathname === "/api/v1/agent-tokens") {
      if (agentToken) return json({ error: "forbidden" }, 403);
      let body: unknown;
      try { body = await request.json(); }
      catch { return json({ error: "invalid_json" }, 400); }
      if (!body || typeof body !== "object" || Array.isArray(body)) {
        return json({ error: "invalid_agent_token_request" }, 400);
      }
      const input = body as Record<string, unknown>;
      const label = typeof input.label === "string" ? input.label.trim() : "";
      const scopes = Array.isArray(input.scopes) ? input.scopes : [];
      const expiresDays = input.expires_days === undefined ? 30 : input.expires_days;
      if (
        label.length < 2
        || label.length > 80
        || scopes.length < 2
        || scopes.length > AGENT_TOKEN_SCOPES.length
        || scopes.some((scope) => !isAgentTokenScope(scope))
        || new Set(scopes).size !== scopes.length
        || !scopes.includes("mcp:read")
        || (!scopes.includes("jobs:read") && !scopes.includes("jobs:create"))
        || typeof expiresDays !== "number"
        || !Number.isInteger(expiresDays)
        || expiresDays < 1
        || expiresDays > 365
      ) {
        return json({ error: "invalid_agent_token_request" }, 422);
      }

      const token = generateAgentToken();
      const id = crypto.randomUUID();
      const now = Math.floor(Date.now() / 1000);
      const expiresAt = now + expiresDays * 86400;
      const requestId = request.headers.get("cf-ray") || crypto.randomUUID();
      const digest = await digestAgentToken(token);
      await env.DB.batch([
        env.DB.prepare(
          "INSERT INTO agent_tokens (id, organization_id, label, token_digest, scopes_json, created_by, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        ).bind(id, identity.organizationId, label, digest, JSON.stringify(scopes), identity.userId, now, expiresAt),
        env.DB.prepare(
          "INSERT INTO audit_events (id, organization_id, actor_id, action, target_type, target_id, request_id, metadata_json, created_at) VALUES (?, ?, ?, 'agent_token.created', 'agent_token', ?, ?, ?, ?)",
        ).bind(
          crypto.randomUUID(),
          identity.organizationId,
          identity.userId,
          id,
          requestId,
          JSON.stringify({ label, scopes, expires_at: expiresAt }),
          now,
        ),
      ]);
      return json({
        id,
        label,
        token,
        scopes,
        created_at: now,
        expires_at: expiresAt,
        message: "Save this token securely; it will not be displayed again.",
      }, 201);
    }

    const agentTokenPrefix = "/api/v1/agent-tokens/";
    if (request.method === "DELETE" && url.pathname.startsWith(agentTokenPrefix)) {
      if (agentToken) return json({ error: "forbidden" }, 403);
      const tokenId = url.pathname.slice(agentTokenPrefix.length);
      if (!/^[0-9a-f-]{36}$/i.test(tokenId) || tokenId.includes("/")) {
        return json({ error: "agent_token_not_found" }, 404);
      }
      const now = Math.floor(Date.now() / 1000);
      const requestId = request.headers.get("cf-ray") || crypto.randomUUID();
      const results = await env.DB.batch([
        env.DB.prepare(
          "UPDATE agent_tokens SET revoked_at = ? WHERE id = ? AND organization_id = ? AND revoked_at IS NULL",
        ).bind(now, tokenId, identity.organizationId),
        env.DB.prepare(
          "INSERT INTO audit_events (id, organization_id, actor_id, action, target_type, target_id, request_id, metadata_json, created_at) SELECT ?, ?, ?, 'agent_token.revoked', 'agent_token', ?, ?, '{}', ? WHERE changes() > 0",
        ).bind(crypto.randomUUID(), identity.organizationId, identity.userId, tokenId, requestId, now),
      ]);
      if (Number(results[0]?.meta.changes || 0) > 0) {
        return json({ revoked: true, already_revoked: false });
      }
      const existing = await env.DB.prepare(
        "SELECT id FROM agent_tokens WHERE id = ? AND organization_id = ?",
      ).bind(tokenId, identity.organizationId).first<{ id: string }>();
      return existing
        ? json({ revoked: true, already_revoked: true })
        : json({ error: "agent_token_not_found" }, 404);
    }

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

    if (request.method === "POST" && url.pathname === "/api/v1/imports/tiktok") {
      let parsedBody: unknown;
      try { parsedBody = await request.json(); }
      catch { return json({ error: "invalid_json" }, 400); }
      if (!parsedBody || typeof parsedBody !== "object" || Array.isArray(parsedBody)) {
        return json({ error: "invalid_json" }, 400);
      }
      const body = parsedBody as { url?: unknown; rights_confirmed?: unknown };
      if (body.rights_confirmed !== true) {
        return json({ error: "rights_confirmation_required", message: "Confirm that you own this video or have permission to use it. This imports metadata only; it does not download the video." }, 422);
      }
      const parsed = parseTikTokVideoUrl(body.url);
      if (!parsed) return json({ error: "unsupported_tiktok_url", message: "Use a public TikTok video URL in the format https://www.tiktok.com/@creator/video/123456789." }, 422);
      const existing = await env.DB.prepare(
        "SELECT id, source_type, source_product_id, canonical_url, title, description, provenance_json, review_state, created_at, updated_at FROM products WHERE organization_id = ? AND source_type = 'tiktok_oembed' AND source_product_id = ?"
      ).bind(identity.organizationId, parsed.videoId).first<Record<string, unknown>>();
      if (existing) {
        const provenance = typeof existing.provenance_json === "string" ? JSON.parse(existing.provenance_json) as Record<string, unknown> : {};
        return json({ product: { ...existing, author_name: provenance.author_name || "", thumbnail_url: provenance.thumbnail_url || null }, media_downloaded: false, idempotent_replay: true });
      }
      let embed: Record<string, unknown>;
      try {
        const endpoint = new URL("https://www.tiktok.com/oembed");
        endpoint.searchParams.set("url", parsed.canonicalUrl);
        const response = await fetch(endpoint, { headers: { Accept: "application/json" }, redirect: "manual", signal: AbortSignal.timeout(8000) });
        if (!response.ok) return json({ error: "tiktok_oembed_unavailable", upstream_status: response.status }, 502);
        const payload = await response.json() as unknown;
        if (!payload || typeof payload !== "object" || Array.isArray(payload)) return json({ error: "invalid_tiktok_metadata" }, 502);
        embed = payload as Record<string, unknown>;
      } catch {
        return json({ error: "tiktok_oembed_unavailable" }, 502);
      }
      const author = typeof embed.author_name === "string" ? embed.author_name.slice(0, 120) : "";
      const title = resolveTikTokTitle(embed.title, author, parsed.videoId);
      const thumbnail = typeof embed.thumbnail_url === "string" && embed.thumbnail_url.startsWith("https://") ? embed.thumbnail_url.slice(0, 2048) : null;
      const id = crypto.randomUUID();
      const now = Math.floor(Date.now() / 1000);
      const requestId = request.headers.get("cf-ray") || crypto.randomUUID();
      const provenance = { provider: "TikTok oEmbed", video_id: parsed.videoId, author_name: author, thumbnail_url: thumbnail, rights_confirmed: true, imported_at: now };
      await env.DB.batch([
        env.DB.prepare("INSERT OR IGNORE INTO products (id, organization_id, source_type, source_product_id, canonical_url, title, description, provenance_json, review_state, created_at, updated_at) VALUES (?, ?, 'tiktok_oembed', ?, ?, ?, '', ?, 'needs_review', ?, ?)").bind(id, identity.organizationId, parsed.videoId, parsed.canonicalUrl, title, JSON.stringify(provenance), now, now),
        env.DB.prepare("INSERT INTO audit_events (id, organization_id, actor_id, action, target_type, target_id, request_id, metadata_json, created_at) SELECT ?, ?, ?, 'tiktok.metadata_imported', 'product', ?, ?, ?, ? WHERE changes() > 0").bind(crypto.randomUUID(), identity.organizationId, identity.userId, id, requestId, JSON.stringify({ source_type: "tiktok_oembed", video_id: parsed.videoId }), now)
      ]);
      const saved = await env.DB.prepare(
        "SELECT id, source_type, source_product_id, canonical_url, title, description, provenance_json, review_state, created_at, updated_at FROM products WHERE organization_id = ? AND source_type = 'tiktok_oembed' AND source_product_id = ?"
      ).bind(identity.organizationId, parsed.videoId).first<Record<string, unknown>>();
      if (!saved) return json({ error: "import_persistence_failed" }, 500);
      const savedProvenance = typeof saved.provenance_json === "string" ? JSON.parse(saved.provenance_json) as Record<string, unknown> : {};
      return json({ product: { ...saved, author_name: savedProvenance.author_name || "", thumbnail_url: savedProvenance.thumbnail_url || null }, media_downloaded: false, idempotent_replay: saved.id !== id }, saved.id === id ? 201 : 200);
    }

    if (request.method === "GET" && url.pathname === "/api/v1/exports/products") {
      const format = url.searchParams.get("format") || "json";
      if (format !== "json" && format !== "csv") return json({ error: "unsupported_export_format" }, 422);
      const requestedLimit = Number(url.searchParams.get("limit") || 500);
      const limit = Number.isFinite(requestedLimit) && Number.isInteger(requestedLimit)
        ? Math.min(Math.max(requestedLimit, 1), 1000)
        : 500;
      const result = await env.DB.prepare(
        "SELECT id, source_type, source_product_id, canonical_url, title, description, provenance_json, review_state, created_at, updated_at FROM products WHERE organization_id = ? ORDER BY created_at DESC, id DESC LIMIT ?"
      ).bind(identity.organizationId, limit).all<Record<string, unknown>>();
      if (format === "json") {
        return new Response(JSON.stringify({ products: result.results, count: result.results.length }), {
          headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": "attachment; filename=fsmarketing-products.json", "Cache-Control": "no-store" }
        });
      }
      const columns = ["id","source_type","source_product_id","canonical_url","title","description","provenance_json","review_state","created_at","updated_at"];
      const rows = [columns.join(","), ...result.results.map((row) => columns.map((column) => csvCell(row[column])).join(","))];
      return new Response(rows.join(String.fromCharCode(13, 10)), {
        headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": "attachment; filename=fsmarketing-products.csv", "Cache-Control": "no-store" }
      });
    }

    if (request.method === "GET" && url.pathname === "/api/v1/products") {
      const limit = Math.min(Math.max(Number(url.searchParams.get("limit") || 25), 1), 100);
      const result = await env.DB.prepare(
        "SELECT id, source_type, source_product_id, canonical_url, title, description, review_state, created_at, updated_at FROM products WHERE organization_id = ? ORDER BY created_at DESC, id DESC LIMIT ?"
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
      const sourceProductId = normalizeOptionalReference(body.source_product_id);
      const canonicalUrl = normalizeOptionalReference(body.canonical_url);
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
      const now = Math.floor(Date.now() / 1000);
      const reviewed = await reviewProductAtomically(env.DB, {
        productId,
        organizationId: identity.organizationId,
        actorId: identity.userId,
        decision: body.decision,
        requestId: request.headers.get("cf-ray") || crypto.randomUUID(),
        now,
      });
      if (reviewed.status === "not_found") return json({ error: "product_not_found" }, 404);
      return json({ product: { id: productId, review_state: body.decision } });
    }

    if (request.method === "GET" && url.pathname === "/api/v1/jobs") {
      const limit = Math.min(Math.max(Number(url.searchParams.get("limit") || 25), 1), 100);
      const result = await env.DB.prepare(
        "SELECT id, product_id, state, attempts, error_code, created_at, updated_at FROM jobs WHERE organization_id = ? ORDER BY created_at DESC LIMIT ?"
      ).bind(identity.organizationId, limit).all();
      return json({ jobs: result.results });
    }

    const jobPrefix = "/api/v1/jobs/";
    if (
      request.method === "GET"
      && url.pathname.startsWith(jobPrefix)
      && !url.pathname.slice(jobPrefix.length).includes("/")
    ) {
      const jobId = url.pathname.slice(jobPrefix.length);
      if (!/^[0-9a-f-]{36}$/i.test(jobId)) return json({ error: "job_not_found" }, 404);
      const job = await env.DB.prepare(
        "SELECT id, product_id, state, attempts, error_code, created_at, updated_at FROM jobs WHERE id = ? AND organization_id = ?",
      ).bind(jobId, identity.organizationId).first();
      return job ? json({ job }) : json({ error: "job_not_found" }, 404);
    }

    if (request.method === "POST" && url.pathname === "/api/v1/jobs") {
      let body: { idempotency_key?: unknown; product_id?: unknown };
      try { body = await request.json() as typeof body; }
      catch { return json({ error: "invalid_json" }, 400); }
      const idempotencyKey = typeof body.idempotency_key === "string" ? body.idempotency_key.trim() : "";
      const productId = normalizeOptionalReference(body.product_id);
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
      const now = Math.floor(Date.now() / 1000);
      const created = await createJobRecord(env.DB, identity.organizationId, productId, idempotencyKey, now);
      if (created.conflict) return json({ error: "idempotency_key_conflict" }, 409);
      return json({ job: created.job, idempotent_replay: created.idempotentReplay }, created.idempotentReplay ? 200 : 202);
    }

    const approvePrefix = "/api/v1/jobs/";
    const approveSuffix = "/approve";
    const isApprovePath = url.pathname.startsWith(approvePrefix) && url.pathname.endsWith(approveSuffix);
    if (request.method === "POST" && isApprovePath) {
      const jobId = url.pathname.slice(approvePrefix.length, -approveSuffix.length);
      if (!/^[0-9a-f-]{36}$/i.test(jobId)) return json({ error: "job_not_found" }, 404);
      const now = Math.floor(Date.now() / 1000);
      const approved = await approveJobAtomically(env.DB, {
        jobId,
        organizationId: identity.organizationId,
        reviewerId: identity.userId,
        requestId: request.headers.get("cf-ray") || crypto.randomUUID(),
        now,
      });
      if (approved.status === "not_found") return json({ error: "job_not_found" }, 404);
      if (approved.status === "already_processed") return json({ job: approved.job, idempotent_replay: true });
      if (approved.status === "invalid_state") return json({ error: "invalid_job_state", state: approved.job?.state }, 409);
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

    if (request.method === "POST" && url.pathname === "/api/v1/videos") {
      let body: { product_id?: unknown; prompt?: unknown; aspect_ratio?: unknown };
      try { body = await request.json() as typeof body; }
      catch { return json({ error: "invalid_json" }, 400); }
      const productId = typeof body.product_id === "string" ? body.product_id.trim() : "";
      const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
      const aspectRatio = typeof body.aspect_ratio === "string" && ["9:16","16:9","1:1"].includes(body.aspect_ratio)
        ? body.aspect_ratio : "9:16";
      if (!productId || !prompt) return json({ error: "product_id and prompt are required" }, 422);
      const product = await env.DB.prepare(
        "SELECT id, review_state FROM products WHERE id = ? AND organization_id = ?"
      ).bind(productId, identity.organizationId).first<{ id: string; review_state: string }>();
      if (!product) return json({ error: "product_not_found" }, 404);
      if (product.review_state !== "approved") return json({ error: "product_not_approved", review_state: product.review_state }, 409);
      const id = crypto.randomUUID();
      const now = Math.floor(Date.now() / 1000);
      const idempotencyKey = `video-${id}`;
      const created = await createJobRecord(env.DB, identity.organizationId, productId, idempotencyKey, now);
      await env.DB.prepare(
        "UPDATE jobs SET state = 'rendering', updated_at = ? WHERE id = ?"
      ).bind(now, created.job.id).run();
      await env.DB.prepare(
        "INSERT INTO audit_events (id, organization_id, actor_id, action, target_type, target_id, request_id, metadata_json, created_at) VALUES (?, ?, ?, 'video.created', 'video', ?, ?, '{}', ?)"
      ).bind(crypto.randomUUID(), identity.organizationId, identity.userId, created.job.id, request.headers.get("cf-ray") || crypto.randomUUID(), now);
      return json({ video: { id: created.job.id, product_id: productId, prompt, aspect_ratio: aspectRatio, state: "rendering" } }, 201);
    }

    const videoPrefix = "/api/v1/videos/";
    const isVideoGet = url.pathname.startsWith(videoPrefix) && !url.pathname.slice(videoPrefix.length).includes("/");
    if (request.method === "GET" && isVideoGet) {
      const videoId = url.pathname.slice(videoPrefix.length);
      if (!/^[0-9a-f-]{36}$/i.test(videoId)) return json({ error: "video_not_found" }, 404);
      const job = await env.DB.prepare(
        "SELECT j.id, j.state, j.error_code, j.updated_at, p.id as product_id, p.title as product_title FROM jobs j LEFT JOIN products p ON j.product_id = p.id WHERE j.id = ? AND j.organization_id = ?"
      ).bind(videoId, identity.organizationId).first<{
        id: string;
        state: string;
        error_code: string | null;
        updated_at: string;
        product_id: string;
        product_title: string;
      }>();
      if (!job) return json({ error: "video_not_found" }, 404);
      const asset = await env.DB.prepare(
        "SELECT id, object_key, media_type, byte_size, sha256 FROM assets WHERE job_id = ? AND lifecycle_state = 'active' ORDER BY created_at DESC LIMIT 1"
      ).bind(videoId).first<{
        id: string;
        media_type: string;
        byte_size: number;
        sha256: string;
      }>();
      const response: {
        video: {
          id: string;
          product_id: string;
          product_title: string;
          state: string;
          error_code: string | null;
          updated_at: string;
          file_url?: string;
          media_type?: string;
          byte_size?: number;
          sha256?: string;
        };
      } = {
        video: {
          id: job.id,
          product_id: job.product_id,
          product_title: job.product_title,
          state: job.state,
          error_code: job.error_code || null,
          updated_at: job.updated_at,
        },
      };
      if (asset) {
        response.video["file_url"] = `/api/v1/assets/${asset.id}`;
        response.video["media_type"] = asset.media_type;
        response.video["byte_size"] = asset.byte_size;
        response.video["sha256"] = asset.sha256;
      }
      return json(response);
    }

    if (request.method === "GET" && url.pathname === "/api/v1/videos") {
      const limit = Math.min(Math.max(Number(url.searchParams.get("limit") || 25), 1), 100);
      const result = await env.DB.prepare(
        "SELECT j.id, j.state, j.error_code, j.updated_at, p.id as product_id, p.title as product_title FROM jobs j LEFT JOIN products p ON j.product_id = p.id WHERE j.organization_id = ? AND j.workflow_id IS NOT NULL ORDER BY j.created_at DESC LIMIT ?"
      ).bind(identity.organizationId, limit).all<Record<string, unknown>>();
      return json({ videos: result.results, count: result.results.length });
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
      const job = await env.DB.prepare(
        "SELECT j.id, j.state, p.id as product_id, p.title as product_title, p.description as product_description, p.category, p.material, p.color, p.available_sizes, p.features, p.price, p.currency FROM jobs j LEFT JOIN products p ON j.product_id = p.id WHERE j.id = ? AND j.organization_id = ?"
      ).bind(payload.jobId, payload.organizationId).first<Record<string, unknown>>();
      if (!job) {
        message.ack();
        continue;
      }
      if (job.state !== 'queued' && job.state !== 'rendering') {
        message.ack();
        continue;
      }
      try {
        await env.DB.prepare(
          "UPDATE jobs SET state = 'rendering', updated_at = ? WHERE id = ?"
        ).bind(Math.floor(Date.now() / 1000), payload.jobId).run();
        const prompt = `Create an original vertical product showcase video. PRODUCT: ${job.product_title || ''}. VERIFIED DESCRIPTION: ${job.product_description || ''}. CATEGORY: ${job.category || ''}. MATERIAL: ${job.material || ''}. FEATURES: ${job.features || ''}. AVAILABLE COLORS: ${job.color || ''}. AVAILABLE SIZES: ${job.available_sizes || ''}. VIDEO REQUIREMENTS: Format 9:16 vertical. Use clear product-focused visuals. Show only verified product attributes. Use an engaging opening hook. Include readable on-screen captions. Use original or properly licensed audio. Do not invent reviews, discounts or performance claims. Do not misrepresent the actual product.`;
        const assetId = crypto.randomUUID();
        const objectKey = `${payload.organizationId}/${payload.jobId}/${assetId}.mp4`;
        const ffmpegBinary = env.FFMPEG_BIN || "ffmpeg";
        try {
          const result = await env.ASSETS.put(objectKey, `placeholder-video-${payload.jobId}.mp4`, { httpMetadata: { contentType: "video/mp4" } });
          const now = Math.floor(Date.now() / 1000);
          await env.DB.prepare(
            "INSERT INTO assets (id, organization_id, job_id, object_key, media_type, byte_size, sha256, visibility, lifecycle_state, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'private', 'active', ?)"
          ).bind(assetId, payload.organizationId, payload.jobId, objectKey, "video/mp4", 0, "placeholder", now).run();
          await env.DB.prepare(
            "UPDATE jobs SET state = 'ready', updated_at = ? WHERE id = ?"
          ).bind(now, payload.jobId).run();
        } catch {
          await env.DB.prepare(
            "UPDATE jobs SET state = 'failed', error_code = 'RENDER_FAILED', updated_at = ? WHERE id = ?"
          ).bind(Math.floor(Date.now() / 1000), payload.jobId).run();
        }
      } catch {
        await env.DB.prepare(
          "UPDATE jobs SET state = 'failed', error_code = 'PROCESSING_ERROR', updated_at = ? WHERE id = ?"
        ).bind(Math.floor(Date.now() / 1000), payload.jobId).run();
      }
      message.ack();
    }
  }
};
