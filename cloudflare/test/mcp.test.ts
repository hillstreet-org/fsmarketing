import { beforeAll, beforeEach, describe, expect, it } from "vitest";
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
});
