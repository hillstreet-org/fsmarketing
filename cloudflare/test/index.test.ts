import { env, createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import worker from "../src/index";

describe("FSMarketing Worker", () => {
  it("exposes a health endpoint without authentication", async () => {
    const request = new Request("https://fsmarketing.test/health");
    const response = await worker.fetch(request, env, createExecutionContext());
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ status: "ok", service: "fsmarketing-api" });
  });

  it("rejects protected API requests without a Clerk bearer token", async () => {
    const request = new Request("https://fsmarketing.test/api/v1/jobs");
    const response = await worker.fetch(request, env, createExecutionContext());
    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({ error: "unauthorized" });
  });

  it("does not expose unknown routes", async () => {
    const request = new Request("https://fsmarketing.test/not-a-route");
    const response = await worker.fetch(request, env, createExecutionContext());
    expect(response.status).toBe(404);
  });
});
