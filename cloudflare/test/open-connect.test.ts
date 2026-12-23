import { describe, expect, it } from "vitest";
import { normalizeOpenConnectRequest } from "../src/index";

describe("Open Connect request policy", () => {
  it("defaults to the managed free-only alias", () => {
    expect(normalizeOpenConnectRequest({
      messages: [{ role: "user", content: "Write a neutral product summary." }]
    })).toMatchObject({ model: "open-connect/auto", max_tokens: 512 });
  });

  it("rejects explicit models outside the managed alias allowlist", () => {
    expect(normalizeOpenConnectRequest({
      model: "provider/paid-model",
      messages: [{ role: "user", content: "Hello" }]
    })).toBeNull();
  });

  it("rejects invalid roles and oversized message content", () => {
    expect(normalizeOpenConnectRequest({
      messages: [{ role: "tool", content: "not permitted" }]
    })).toBeNull();
    expect(normalizeOpenConnectRequest({
      messages: [{ role: "user", content: "x".repeat(4001) }]
    })).toBeNull();
  });

  it("rejects token requests outside the configured cap", () => {
    expect(normalizeOpenConnectRequest({
      messages: [{ role: "user", content: "Hello" }],
      max_tokens: 2049
    })).toBeNull();
  });
});
