// Skill executors: map A2A skill IDs onto FS Marketing MCP tools.
//
// Two executors share one contract: execute({skillId, input, task, signal}) ->
// {ok: true, data} | {ok: false, error, detail} | {canceled: true}.

export const SKILL_TO_TOOL = {
  health_check: "health",
  list_products: "list_products",
  list_jobs: "list_jobs",
  list_assets: "list_assets",
  list_videos: "list_videos",
  export_products: "export_products",
  import_tiktok: "import_tiktok",
};

function sleep(ms, signal) {
  return new Promise((resolve) => {
    if (!ms || ms <= 0) return resolve();
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(timer);
      resolve();
    }, { once: true });
  });
}

async function readRpcResponse(response, expectedId) {
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("text/event-stream")) {
    const text = await response.text();
    for (const block of text.split("\n\n")) {
      const line = block.split("\n").find((entry) => entry.startsWith("data:"));
      if (!line) continue;
      try {
        const payload = JSON.parse(line.slice(5).trim());
        if (payload.id === expectedId) return payload;
      } catch {
        // ignore malformed event
      }
    }
    throw new Error("MCP stream ended without a matching response");
  }
  return response.json();
}

function parseToolResult(result) {
  if (!result) return { ok: false, error: "empty_mcp_result" };
  if (result.structuredContent && typeof result.structuredContent === "object") {
    return { ok: !result.isError, data: result.structuredContent };
  }
  const textPart = (result.content || []).find((part) => part?.type === "text");
  if (textPart?.text) {
    try {
      return { ok: !result.isError, data: JSON.parse(textPart.text) };
    } catch {
      return { ok: !result.isError, data: { text: textPart.text } };
    }
  }
  return { ok: !result.isError, data: result };
}

export function createMcpExecutor({ gatewayUrl, token, extraHeaders = {}, fetchImpl = fetch, timeoutMs = 20000 }) {
  async function call(tool, args, signal) {
    const headers = {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...extraHeaders,
    };
    const init = await fetchImpl(gatewayUrl, {
      method: "POST",
      headers,
      signal,
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2025-06-18",
          capabilities: {},
          clientInfo: { name: "a2a-autopilot", version: "1.0.0" },
        },
      }),
    });
    if (!init.ok) {
      throw new Error(`MCP initialize failed with HTTP ${init.status}`);
    }
    const sessionId = init.headers.get("mcp-session-id");
    if (sessionId) headers["mcp-session-id"] = sessionId;
    await readRpcResponse(init, 1);

    await fetchImpl(gatewayUrl, {
      method: "POST",
      headers,
      signal,
      body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
    });

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    signal?.addEventListener("abort", () => controller.abort(), { once: true });
    try {
      const response = await fetchImpl(gatewayUrl, {
        method: "POST",
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 2,
          method: "tools/call",
          params: { name: tool, arguments: args || {} },
        }),
      });
      if (!response.ok) {
        return { ok: false, error: `mcp_http_${response.status}`, detail: `HTTP ${response.status}` };
      }
      const rpc = await readRpcResponse(response, 2);
      if (rpc.error) {
        return { ok: false, error: rpc.error.message || "mcp_error", detail: rpc.error.data ?? null };
      }
      return parseToolResult(rpc.result);
    } finally {
      clearTimeout(timer);
    }
  }

  return async function execute({ skillId, input, signal }) {
    const tool = SKILL_TO_TOOL[skillId];
    if (!tool) return { ok: false, error: `unknown_skill:${skillId}` };
    try {
      return await call(tool, input, signal);
    } catch (error) {
      if (signal?.aborted) return { canceled: true };
      return { ok: false, error: "mcp_call_failed", detail: String(error?.message || error) };
    }
  };
}

// Deterministic offline executor. Used when no gateway is configured and by tests.
export function createLocalExecutor({ defaultDelayMs = 0 } = {}) {
  const now = () => new Date().toISOString();
  return async function execute({ skillId, input = {}, signal }) {
    const delay = Number(input.delayMs ?? defaultDelayMs);
    await sleep(delay, signal);
    if (signal?.aborted) return { canceled: true };
    if (input.fail) return { ok: false, error: "forced_failure", detail: input.fail };

    switch (skillId) {
      case "health_check":
        return { ok: true, data: { status: "ok", service: "fsmarketing-mcp", environment: "local", checkedAt: now() } };
      case "list_products":
        return { ok: true, data: { products: [], count: 0, limit: input.limit ?? null, source: "local-stub" } };
      case "list_jobs":
        return { ok: true, data: { jobs: [], count: 0, source: "local-stub" } };
      case "list_assets":
        return { ok: true, data: { assets: [], count: 0, source: "local-stub" } };
      case "list_videos":
        return { ok: true, data: { videos: [], count: 0, source: "local-stub" } };
      case "export_products":
        return { ok: true, data: { exportId: "local-export", format: input.format || "csv", rows: 0, source: "local-stub" } };
      case "import_tiktok":
        return { ok: false, error: "rights_confirmation_required", detail: "The backend requires rights_confirmed: true" };
      default:
        return { ok: false, error: `unknown_skill:${skillId}` };
    }
  };
}
