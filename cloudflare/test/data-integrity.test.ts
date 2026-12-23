import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import initialMigration from "../migrations/0001_initial.sql?raw";
import catalogIndexMigration from "../migrations/0002_products_catalog_index.sql?raw";
import { env } from "cloudflare:test";
import {
  approveJobAtomically,
  createJobRecord,
  reviewProductAtomically,
  normalizeOptionalReference,
} from "../src/index";

const organizationId = "org-fsmarketing-test";
const now = 1_800_000_000;

beforeAll(async () => {
  for (const migration of [initialMigration, catalogIndexMigration]) {
    for (const statement of migration.split(";")) {
      const sql = statement.trim();
      if (sql && !sql.startsWith("PRAGMA")) await env.DB.prepare(sql).run();
    }
  }
});

async function resetTables() {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM audit_events"),
    env.DB.prepare("DELETE FROM approvals"),
    env.DB.prepare("DELETE FROM assets"),
    env.DB.prepare("DELETE FROM jobs"),
    env.DB.prepare("DELETE FROM products"),
  ]);
}

async function insertAwaitingApprovalJob(id: string, idempotencyKey: string) {
  await env.DB.prepare(
    "INSERT INTO jobs (id, organization_id, product_id, state, idempotency_key, created_at, updated_at) VALUES (?, ?, NULL, 'awaiting_approval', ?, ?, ?)",
  ).bind(id, organizationId, idempotencyKey, now, now).run();
}

describe("FSMarketing data integrity", () => {
  beforeEach(resetTables);

  it("normalizes blank optional references to SQL NULL", () => {
    expect(normalizeOptionalReference("   ")).toBeNull();
    expect(normalizeOptionalReference(undefined)).toBeNull();
    expect(normalizeOptionalReference(" product-42 ")).toBe("product-42");
  });

  it("allows multiple manually supplied products without source IDs", async () => {
    const sourceProductId = normalizeOptionalReference(" ");
    for (const [id, title] of [["p-1", "Manual one"], ["p-2", "Manual two"]]) {
      await env.DB.prepare(
        "INSERT INTO products (id, organization_id, source_type, source_product_id, title, description, created_at, updated_at) VALUES (?, ?, 'user_supplied', ?, ?, '', ?, ?)",
      ).bind(id, organizationId, sourceProductId, title, now, now).run();
    }
    const result = await env.DB.prepare(
      "SELECT COUNT(*) AS count FROM products WHERE organization_id = ? AND source_type = 'user_supplied' AND source_product_id IS NULL",
    ).bind(organizationId).first<{ count: number }>();
    expect(result?.count).toBe(2);
  });

  it("replays overlapping job submissions instead of raising a uniqueness error", async () => {
    const results = await Promise.all([
      createJobRecord(env.DB, organizationId, null, "overlap-request-001", now),
      createJobRecord(env.DB, organizationId, null, "overlap-request-001", now),
    ]);
    expect(results.map((result) => result.job.id).filter(Boolean)).toHaveLength(2);
    expect(results.filter((result) => result.idempotentReplay)).toHaveLength(1);
    const count = await env.DB.prepare(
      "SELECT COUNT(*) AS count FROM jobs WHERE organization_id = ? AND idempotency_key = ?",
    ).bind(organizationId, "overlap-request-001").first<{ count: number }>();
    expect(count?.count).toBe(1);
  });

  it("treats a blank optional product ID as no product reference", async () => {
    const result = await createJobRecord(
      env.DB,
      organizationId,
      normalizeOptionalReference("  "),
      "blank-product-ref-001",
      now,
    );
    expect(result.job.state).toBe("awaiting_approval");
    const row = await env.DB.prepare("SELECT product_id FROM jobs WHERE id = ?")
      .bind(result.job.id).first<{ product_id: string | null }>();
    expect(row?.product_id).toBeNull();
  });

  it("persists approval and its audit event atomically", async () => {
    const jobId = "job-approval-0000000000000000000000000001";
    await insertAwaitingApprovalJob(jobId, "approval-request-001");
    const result = await approveJobAtomically(env.DB, {
      jobId,
      organizationId,
      reviewerId: "user-reviewer",
      requestId: "request-approval-001",
      now,
    });
    expect(result.status).toBe("approved");
    const counts = await env.DB.prepare(
      "SELECT (SELECT COUNT(*) FROM approvals WHERE job_id = ?) AS approvals, (SELECT COUNT(*) FROM audit_events WHERE target_id = ? AND action = 'job.approved') AS audits",
    ).bind(jobId, jobId).first<{ approvals: number; audits: number }>();
    expect(counts).toEqual({ approvals: 1, audits: 1 });
  });

  it("does not create a second approval or audit event on replay", async () => {
    const jobId = "job-approval-0000000000000000000000000002";
    await insertAwaitingApprovalJob(jobId, "approval-request-002");
    const input = { jobId, organizationId, reviewerId: "user-reviewer", requestId: "request-approval-002", now };
    expect((await approveJobAtomically(env.DB, input)).status).toBe("approved");
    expect((await approveJobAtomically(env.DB, input)).status).toBe("already_processed");
    const counts = await env.DB.prepare(
      "SELECT (SELECT COUNT(*) FROM approvals WHERE job_id = ?) AS approvals, (SELECT COUNT(*) FROM audit_events WHERE target_id = ? AND action = 'job.approved') AS audits",
    ).bind(jobId, jobId).first<{ approvals: number; audits: number }>();
    expect(counts).toEqual({ approvals: 1, audits: 1 });
  });


  it("writes a product review and its audit event in one atomic batch", async () => {
    await env.DB.prepare(
      "INSERT INTO products (id, organization_id, source_type, title, description, created_at, updated_at) VALUES ('product-review-1', ?, 'user_supplied', 'Review me', '', ?, ?)",
    ).bind(organizationId, now, now).run();
    const result = await reviewProductAtomically(env.DB, {
      productId: "product-review-1",
      organizationId,
      actorId: "user-reviewer",
      decision: "approved",
      requestId: "request-product-review-1",
      now,
    });
    expect(result.status).toBe("updated");
    const counts = await env.DB.prepare(
      "SELECT (SELECT COUNT(*) FROM products WHERE id = 'product-review-1' AND review_state = 'approved') AS products, (SELECT COUNT(*) FROM audit_events WHERE target_id = 'product-review-1' AND action = 'product.approved') AS audits",
    ).first<{ products: number; audits: number }>();
    expect(counts).toEqual({ products: 1, audits: 1 });
  });

  it("does not create an audit event for a product that does not exist", async () => {
    const result = await reviewProductAtomically(env.DB, {
      productId: "missing-product",
      organizationId,
      actorId: "user-reviewer",
      decision: "approved",
      requestId: "request-product-review-missing",
      now,
    });
    expect(result.status).toBe("not_found");
    const count = await env.DB.prepare(
      "SELECT COUNT(*) AS count FROM audit_events WHERE target_id = 'missing-product'",
    ).first<{ count: number }>();
    expect(count?.count).toBe(0);
  });

  it("uses the organization-and-created index for product catalog ordering", async () => {
    const plan = await env.DB.prepare(
      "EXPLAIN QUERY PLAN SELECT id, title FROM products WHERE organization_id = ? ORDER BY created_at DESC, id DESC LIMIT ?",
    ).bind(organizationId, 25).all<{ detail: string }>();
    expect(plan.results.some((row) => row.detail.includes("idx_products_org_created"))).toBe(true);
  });
});
