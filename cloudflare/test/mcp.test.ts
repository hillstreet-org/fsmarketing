import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createExecutionContext, env } from "cloudflare:test";
import initialMigration from "../migrations/0001_initial.sql?raw";
import catalogIndexMigration from "../migrations/0002_products_catalog_index.sql?raw";
import agentTokensMigration from "../migrations/0003_agent_tokens.sql?raw";
import worker, { digestAgentToken } from "../src/index";

const organizationId = "org-fsmarketing-mcp-test";
const now = Math.floor(Date.now() / 1000);

beforeAll(async () => {
  for (const migration of [initialMigration, catalogIndexMigration, agentTokensMigration]) {
    for (const statement of migration.split(";")) {
      const sql = statement.trim();
      if (sql && !sql.startsWith("PRAGMA")) await env.DB.prepare(sql).run();
    }
  }
});

beforeEach(async () => {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM audit_events WHERE organization_id = ?").bind(organizationId),
    env.DB.prepare("DELETE FROM approvals WHERE organization_id = ?").bind(organizationId),
    env.DB.prepare("DELETE FROM assets WHERE organization_id = ?").bind(organizationId),
    env.DB.prepare("DELETE FROM jobs WHERE organization_id = ?").bind(organizationId),
    env.DB.prepare("DELETE FROM products WHERE organization_id = ?").bind(organizationId),
    env.DB.prepare("DELETE FROM agent_tokens WHERE organization_id = ?").bind(organizationId),
  ]);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function clerkAdminContext() {
  const issuer = "https://clerk.fsmarketing.test";
  const authorizedParty = "https://admin.fsmarketing.test";
  const jwksUrl = `${issuer}/${crypto.randomUUID()}/.well-known/jwks.json`;
  const { privateKey, publicKey } = await generateKeyPair("RS256");
  const publicJwk = {
    ...await exportJWK(publicKey),
    kid: "fsmarketing-test-key",
    alg: "RS256",
    use: "sig",
  };
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const requestUrl = input instanceof Request
      ? input.url
      : input instanceof URL
        ? input.href
        : input;
    if (requestUrl === jwksUrl) return Response.json({ keys: [publicJwk] });
    if (requestUrl.startsWith("https://api.clerk.com/v1/users/")) {
      return Response.json({ public_metadata: {} });
    }
    throw new Error(`Unexpected test fetch: ${requestUrl}`);
  });
  const token = await new SignJWT({
    org_id: organizationId,
    org_role: "org:admin",
    azp: authorizedParty,
  })
    .setProtectedHeader({ alg: "RS256", kid: "fsmarketing-test-key" })
    .setIssuer(issuer)
    .setSubject("user-clerk-admin-test")
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(privateKey);
  const authenticatedEnv = {
    DB: env.DB,
    ASSETS: env.ASSETS,
    JOB_QUEUE: env.JOB_QUEUE,
    CLERK_ISSUER: issuer,
    CLERK_JWKS_URL: jwksUrl,
    CLERK_SECRET_KEY: "clerk_test_secret",
    CLERK_AUTHORIZED_PARTIES: authorizedParty,
  };
  return { token, authenticatedEnv };
}

async function seedToken(
  raw: string,
  scopes: string[],
  expiresAt = now + 3600,
  revokedAt: number | null = null,
) {
  const digest = await digestAgentToken(raw);
  await env.DB.prepare(
    "INSERT INTO agent_tokens (id, organization_id, label, token_digest, scopes_json, created_by, created_at, expires_at, revoked_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
  ).bind(crypto.randomUUID(), organizationId, "MCP test", digest, JSON.stringify(scopes), "user-mcp-test", now, expiresAt, revokedAt).run();
}

function mcpRequest(token: string | null, id: number, method: string, params?: unknown) {
  const headers = new Headers({
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
    "MCP-Protocol-Version": "2025-06-18",
  });
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return new Request("https://fsmarketing.test/mcp", {
    method: "POST",
    headers,
    body: JSON.stringify({ jsonrpc: "2.0", id, method, ...(params ? { params } : {}) }),
  });
}

async function readMcpResponse(response: Response) {
  if (response.headers.get("Content-Type")?.includes("text/event-stream")) {
    const body = await response.text();
    const data = body.split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trim())
      .filter(Boolean)
      .at(-1);
    if (!data) throw new Error("MCP event stream contained no response data");
    return JSON.parse(data) as Record<string, unknown>;
  }
  return await response.json() as Record<string, unknown>;
}

describe("FSMarketing stateless MCP API", () => {
  it("requires a bearer token", async () => {
    const response = await worker.fetch(
      mcpRequest(null, 1, "initialize", {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "test-client", version: "1.0.0" },
      }),
      env,
      createExecutionContext(),
    );
    expect(response.status).toBe(401);
  });

  it("rejects expired and revoked bearer tokens", async () => {
    const expiredToken = "fsm_mcp_expired_test_token";
    const revokedToken = "fsm_mcp_revoked_test_token";
    await seedToken(expiredToken, ["mcp:read", "jobs:read"], now - 1);
    await seedToken(revokedToken, ["mcp:read", "jobs:read"], now + 3600, now);

    for (const token of [expiredToken, revokedToken]) {
      const response = await worker.fetch(
        mcpRequest(token, 2, "tools/list"),
        env,
        createExecutionContext(),
      );
      expect(response.status).toBe(401);
    }
  });

  it("requires mcp:read even when the token has a job scope", async () => {
    const token = "fsm_mcp_protocol_scope_test_token";
    await seedToken(token, ["jobs:read"]);
    const response = await worker.fetch(
      mcpRequest(token, 2, "tools/list"),
      env,
      createExecutionContext(),
    );
    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toMatchObject({
      error: "insufficient_scope",
      required_scope: "mcp:read",
    });
  });

  it("rejects tokens with malformed stored scope metadata", async () => {
    const token = "fsm_mcp_malformed_scopes_test_token";
    const digest = await digestAgentToken(token);
    await env.DB.prepare(
      "INSERT INTO agent_tokens (id, organization_id, label, token_digest, scopes_json, created_by, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    ).bind(crypto.randomUUID(), organizationId, "Malformed scopes", digest, "{", "user-mcp-test", now, now + 3600).run();

    const response = await worker.fetch(
      mcpRequest(token, 2, "tools/list"),
      env,
      createExecutionContext(),
    );
    expect(response.status).toBe(401);
  });

  it("supports a stateless MCP initialize handshake", async () => {
    const token = "fsm_mcp_initialize_test_token";
    await seedToken(token, ["mcp:read", "jobs:read"]);
    const response = await worker.fetch(
      mcpRequest(token, 3, "initialize", {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "test-client", version: "1.0.0" },
      }),
      env,
      createExecutionContext(),
    );
    expect(response.status).toBe(200);
    const payload = await readMcpResponse(response) as {
      result: { protocolVersion: string; serverInfo: { name: string } };
    };
    expect(payload.result.serverInfo.name).toBe("fsmarketing");
    expect(payload.result.protocolVersion).toBe("2025-06-18");
  });

  it("exposes only tools allowed by the token scopes", async () => {
    const token = "fsm_mcp_read_test_token";
    await seedToken(token, ["mcp:read", "jobs:read"]);
    const response = await worker.fetch(
      mcpRequest(token, 2, "tools/list"),
      env,
      createExecutionContext(),
    );
    expect(response.status).toBe(200);
    const payload = await readMcpResponse(response) as {
      result: { tools: Array<{ name: string }> };
    };
    const names = payload.result.tools.map((tool) => tool.name);
    expect(names).toContain("list_jobs");
    expect(names).toContain("get_job");
    expect(names).not.toContain("request_video_generation");
  });

  it("limits job listings to the token's organization", async () => {
    const token = "fsm_mcp_tenant_isolation_test_token";
    await seedToken(token, ["mcp:read", "jobs:read"]);
    await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO jobs (id, organization_id, state, idempotency_key, created_at, updated_at) VALUES (?, ?, 'queued', ?, ?, ?)",
      ).bind("job-visible-to-agent", organizationId, "tenant-visible-0001", now, now),
      env.DB.prepare(
        "INSERT INTO jobs (id, organization_id, state, idempotency_key, created_at, updated_at) VALUES (?, ?, 'queued', ?, ?, ?)",
      ).bind("job-hidden-from-agent", "org-another-tenant", "tenant-hidden-0001", now, now),
    ]);

    const response = await worker.fetch(
      mcpRequest(token, 4, "tools/call", {
        name: "list_jobs",
        arguments: { limit: 100 },
      }),
      env,
      createExecutionContext(),
    );
    expect(response.status).toBe(200);
    const payload = await readMcpResponse(response) as {
      result: { content: Array<{ text: string }> };
    };
    const result = JSON.parse(payload.result.content[0].text) as {
      jobs: Array<{ id: string }>;
    };
    expect(result.jobs.map((job) => job.id)).toEqual(["job-visible-to-agent"]);
  });

  it("creates an approval-gated job only for an approved product", async () => {
    const token = "fsm_mcp_create_test_token";
    await seedToken(token, ["mcp:read", "jobs:create"]);
    await env.DB.prepare(
      "INSERT INTO products (id, organization_id, source_type, title, description, review_state, created_at, updated_at) VALUES (?, ?, 'user_supplied', 'Approved product', '', 'approved', ?, ?)",
    ).bind("product-mcp-approved", organizationId, now, now).run();

    const response = await worker.fetch(
      mcpRequest(token, 3, "tools/call", {
        name: "request_video_generation",
        arguments: { product_id: "product-mcp-approved", idempotency_key: "mcp-request-0001" },
      }),
      env,
      createExecutionContext(),
    );
    expect(response.status).toBe(200);
    const payload = await readMcpResponse(response) as {
      result: { content: Array<{ text: string }> };
    };
    const result = JSON.parse(payload.result.content[0].text) as {
      job: { id: string; state: string };
      idempotent_replay: boolean;
      rendering: string;
    };
    expect(result.job.state).toBe("awaiting_approval");
    expect(result.idempotent_replay).toBe(false);
    expect(result.rendering).toBe("paused");

    const stored = await env.DB.prepare(
      "SELECT state FROM jobs WHERE organization_id = ? AND idempotency_key = ?",
    ).bind(organizationId, "mcp-request-0001").first<{ state: string }>();
    expect(stored?.state).toBe("awaiting_approval");

    await env.DB.prepare(
      "UPDATE jobs SET state = 'queued' WHERE organization_id = ? AND idempotency_key = ?",
    ).bind(organizationId, "mcp-request-0001").run();
    const replay = await worker.fetch(
      mcpRequest(token, 6, "tools/call", {
        name: "request_video_generation",
        arguments: { product_id: "product-mcp-approved", idempotency_key: "mcp-request-0001" },
      }),
      env,
      createExecutionContext(),
    );
    const replayPayload = await readMcpResponse(replay) as {
      result: { content: Array<{ text: string }> };
    };
    const replayResult = JSON.parse(replayPayload.result.content[0].text) as {
      job: { state: string };
      idempotent_replay: boolean;
      next_step: string;
    };
    expect(replayResult.job.state).toBe("queued");
    expect(replayResult.idempotent_replay).toBe(true);
    expect(replayResult.next_step).toContain("The job is queued");
    expect(replayResult.next_step).not.toContain("must approve");
  });

  it("rejects an idempotency key reused for another product", async () => {
    const token = "fsm_mcp_idempotency_conflict_test_token";
    await seedToken(token, ["mcp:read", "jobs:create"]);
    await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO products (id, organization_id, source_type, title, review_state, created_at, updated_at) VALUES (?, ?, 'user_supplied', 'First product', 'approved', ?, ?)",
      ).bind("product-mcp-first", organizationId, now, now),
      env.DB.prepare(
        "INSERT INTO products (id, organization_id, source_type, title, review_state, created_at, updated_at) VALUES (?, ?, 'user_supplied', 'Second product', 'approved', ?, ?)",
      ).bind("product-mcp-second", organizationId, now, now),
    ]);
    const request = (productId: string, id: number) => worker.fetch(
      mcpRequest(token, id, "tools/call", {
        name: "request_video_generation",
        arguments: { product_id: productId, idempotency_key: "mcp-conflict-0001" },
      }),
      env,
      createExecutionContext(),
    );

    const first = await request("product-mcp-first", 7);
    expect(first.status).toBe(200);
    const conflicting = await request("product-mcp-second", 8);
    const payload = await readMcpResponse(conflicting) as {
      result: { isError?: boolean; content: Array<{ text: string }> };
    };
    expect(payload.result.isError).toBe(true);
    expect(JSON.parse(payload.result.content[0].text)).toEqual({
      error: "idempotency_key_conflict",
    });
  });

  it("does not create jobs for products that still need review", async () => {
    const token = "fsm_mcp_unapproved_product_test_token";
    await seedToken(token, ["mcp:read", "jobs:create"]);
    await env.DB.prepare(
      "INSERT INTO products (id, organization_id, source_type, title, description, review_state, created_at, updated_at) VALUES (?, ?, 'user_supplied', 'Unreviewed product', '', 'needs_review', ?, ?)",
    ).bind("product-mcp-unreviewed", organizationId, now, now).run();

    const response = await worker.fetch(
      mcpRequest(token, 5, "tools/call", {
        name: "request_video_generation",
        arguments: { product_id: "product-mcp-unreviewed", idempotency_key: "mcp-request-0003" },
      }),
      env,
      createExecutionContext(),
    );
    expect(response.status).toBe(200);
    const payload = await readMcpResponse(response) as {
      result: { isError?: boolean; content: Array<{ text: string }> };
    };
    expect(payload.result.isError).toBe(true);
    expect(JSON.parse(payload.result.content[0].text)).toMatchObject({
      error: "product_needs_review",
      review_state: "needs_review",
    });

    const stored = await env.DB.prepare(
      "SELECT id FROM jobs WHERE organization_id = ? AND idempotency_key = ?",
    ).bind(organizationId, "mcp-request-0003").first();
    expect(stored).toBeNull();
  });

  it("denies agent REST operations outside the token's job scope", async () => {
    const token = "fsm_mcp_read_only_test_token";
    await seedToken(token, ["mcp:read", "jobs:read"]);
    const response = await worker.fetch(
      new Request("https://fsmarketing.test/api/v1/jobs", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ idempotency_key: "mcp-request-0002" }),
      }),
      env,
      createExecutionContext(),
    );
    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toMatchObject({
      error: "insufficient_scope",
      required_scope: "jobs:create",
    });
  });

  it("does not allow agent tokens to manage agent tokens", async () => {
    const token = "fsm_mcp_token_admin_denied_test_token";
    await seedToken(token, ["mcp:read", "jobs:read", "jobs:create"]);
    const response = await worker.fetch(
      new Request("https://fsmarketing.test/api/v1/agent-tokens", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          label: "Escalated agent",
          scopes: ["mcp:read", "jobs:read"],
          expires_days: 30,
        }),
      }),
      env,
      createExecutionContext(),
    );
    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toMatchObject({
      error: "insufficient_scope",
      required_scope: null,
    });
  });

  it("issues, lists, and revokes tokens only once while auditing mutations", async () => {
    const { token: clerkToken, authenticatedEnv } = await clerkAdminContext();
    const createdResponse = await worker.fetch(
      new Request("https://fsmarketing.test/api/v1/agent-tokens", {
        method: "POST",
        headers: { Authorization: `Bearer ${clerkToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          label: "CRUD test token",
          scopes: ["mcp:read", "jobs:read"],
          expires_days: 1,
        }),
      }),
      authenticatedEnv,
      createExecutionContext(),
    );
    expect(createdResponse.status).toBe(201);
    const created = await createdResponse.json() as { id: string; token: string };
    expect(created.token).toMatch(/^fsm_[A-Za-z0-9_-]{43}$/);

    const stored = await env.DB.prepare(
      "SELECT token_digest FROM agent_tokens WHERE id = ? AND organization_id = ?",
    ).bind(created.id, organizationId).first<{ token_digest: string }>();
    expect(stored?.token_digest).toBe(await digestAgentToken(created.token));
    expect(stored?.token_digest).not.toBe(created.token);

    const listedResponse = await worker.fetch(
      new Request("https://fsmarketing.test/api/v1/agent-tokens", {
        headers: { Authorization: `Bearer ${clerkToken}` },
      }),
      authenticatedEnv,
      createExecutionContext(),
    );
    expect(listedResponse.status).toBe(200);
    const listed = await listedResponse.json() as {
      tokens: Array<{ id: string; label: string; token?: string }>;
      next_cursor: string | null;
    };
    expect(listed.tokens).toContainEqual(expect.objectContaining({
      id: created.id,
      label: "CRUD test token",
    }));
    expect(listed.tokens[0]).not.toHaveProperty("token");
    expect(listed.next_cursor).toBeNull();

    const revokeRequest = () => worker.fetch(
      new Request(`https://fsmarketing.test/api/v1/agent-tokens/${created.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${clerkToken}` },
      }),
      authenticatedEnv,
      createExecutionContext(),
    );
    const revokedResponse = await revokeRequest();
    expect(revokedResponse.status).toBe(200);
    await expect(revokedResponse.json()).resolves.toMatchObject({
      revoked: true,
      already_revoked: false,
    });

    const repeatedResponse = await revokeRequest();
    await expect(repeatedResponse.json()).resolves.toMatchObject({
      revoked: true,
      already_revoked: true,
    });
    const auditCount = await env.DB.prepare(
      "SELECT COUNT(*) AS count FROM audit_events WHERE organization_id = ? AND target_id = ? AND action = 'agent_token.revoked'",
    ).bind(organizationId, created.id).first<{ count: number }>();
    expect(auditCount?.count).toBe(1);
  });

  it("paginates active tokens independently of newer revoked history", async () => {
    const { token: clerkToken, authenticatedEnv } = await clerkAdminContext();
    for (const [index, createdAt] of [now - 3, now - 2, now - 1].entries()) {
      const raw = `fsm_active_page_${index}`;
      await env.DB.prepare(
        "INSERT INTO agent_tokens (id, organization_id, label, token_digest, scopes_json, created_by, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      ).bind(
        crypto.randomUUID(),
        organizationId,
        `Active ${index}`,
        await digestAgentToken(raw),
        JSON.stringify(["mcp:read", "jobs:read"]),
        "user-mcp-test",
        createdAt,
        now + 3600,
      ).run();
    }

    const revokedRows = await Promise.all(Array.from({ length: 100 }, async (_, index) =>
      env.DB.prepare(
        "INSERT INTO agent_tokens (id, organization_id, label, token_digest, scopes_json, created_by, created_at, expires_at, revoked_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      ).bind(
        crypto.randomUUID(),
        organizationId,
        `Revoked ${index}`,
        await digestAgentToken(`fsm_revoked_page_${index}`),
        JSON.stringify(["mcp:read", "jobs:read"]),
        "user-mcp-test",
        now + index,
        now + 3600,
        now,
      ),
    ));
    await env.DB.batch(revokedRows);

    const firstPage = await worker.fetch(
      new Request("https://fsmarketing.test/api/v1/agent-tokens?limit=2", {
        headers: { Authorization: `Bearer ${clerkToken}` },
      }),
      authenticatedEnv,
      createExecutionContext(),
    );
    const firstPagePayload = await firstPage.json() as {
      tokens: Array<{ id: string; label: string }>;
      next_cursor: string | null;
    };
    expect(firstPage.status).toBe(200);
    expect(firstPagePayload.tokens.map((item) => item.label)).toEqual(["Active 2", "Active 1"]);
    expect(firstPagePayload.next_cursor).toBeTruthy();

    const secondPage = await worker.fetch(
      new Request(
        `https://fsmarketing.test/api/v1/agent-tokens?limit=2&cursor=${encodeURIComponent(firstPagePayload.next_cursor!)}`,
        { headers: { Authorization: `Bearer ${clerkToken}` } },
      ),
      authenticatedEnv,
      createExecutionContext(),
    );
    const secondPagePayload = await secondPage.json() as {
      tokens: Array<{ id: string; label: string }>;
      next_cursor: string | null;
    };
    expect(secondPage.status).toBe(200);
    expect(secondPagePayload.tokens.map((item) => item.label)).toEqual(["Active 0"]);
    expect(secondPagePayload.next_cursor).toBeNull();
  });
});
