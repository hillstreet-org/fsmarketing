const TOOLS = [
  { name: "health", description: "Check the FS Marketing API health and build info.", inputSchema: { type: "object", properties: {}, additionalProperties: false } },
  { name: "list_products", description: "List products in the FS Marketing catalogue.", inputSchema: { type: "object", properties: { limit: { type: "number", description: "Max rows to return" } }, additionalProperties: false } },
  { name: "list_jobs", description: "List background jobs (imports, exports, renders) and their status.", inputSchema: { type: "object", properties: { limit: { type: "number" } }, additionalProperties: false } },
  { name: "list_assets", description: "List stored media assets.", inputSchema: { type: "object", properties: { limit: { type: "number" } }, additionalProperties: false } },
  { name: "list_videos", description: "List rendered videos.", inputSchema: { type: "object", properties: { limit: { type: "number" } }, additionalProperties: false } },
  { name: "export_products", description: "Export the product catalogue.", inputSchema: { type: "object", properties: {}, additionalProperties: false } },
  { name: "import_tiktok", description: "Queue a TikTok Shop import job for a product URL. Requires rights_confirmed=true: the caller confirms it owns the listing or has permission to import it.", inputSchema: { type: "object", properties: { url: { type: "string", description: "Product URL to import" }, rights_confirmed: { type: "boolean", description: "Must be true: confirms the caller owns the listing or has permission to import it" } }, required: ["url", "rights_confirmed"], additionalProperties: false } }
];

const ROUTES = {
  health: ["GET", "/health"],
  list_products: ["GET", "/api/v1/products"],
  list_jobs: ["GET", "/api/v1/jobs"],
  list_assets: ["GET", "/api/v1/assets"],
  list_videos: ["GET", "/api/v1/videos"],
  export_products: ["GET", "/api/v1/exports/products"],
  import_tiktok: ["POST", "/api/v1/imports/tiktok"]
};

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, content-type, mcp-session-id, mcp-protocol-version",
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Expose-Headers": "mcp-session-id"
  };
}

function json(body, status, extra) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: Object.assign({ "content-type": "application/json" }, corsHeaders(), extra || {})
  });
}

async function callTool(name, args, request, env) {
  const route = ROUTES[name];
  if (!route) throw new Error("Unknown tool: " + name);
  const method = route[0];
  let path = route[1];
  if (args && args.limit && method === "GET") path += "?limit=" + encodeURIComponent(args.limit);
  const headers = { "content-type": "application/json", accept: "application/json" };
  const auth = request.headers.get("authorization");
  if (auth) headers.authorization = auth;
  const init = { method: method, headers: headers };
  if (method === "POST") init.body = JSON.stringify(args || {});
  const res = await env.BACKEND.fetch(new Request("https://fsmarketing-api.internal" + path, init));
  const text = await res.text();
  if (!res.ok) throw new Error("backend " + res.status + ": " + text.slice(0, 500));
  try { return JSON.parse(text); } catch (e) { return text; }
}

async function handle(msg, request, env) {
  const id = msg.id;
  const method = msg.method;
  const params = msg.params || {};
  if (method === "initialize") {
    return { jsonrpc: "2.0", id: id, result: {
      protocolVersion: "2025-06-18",
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: "fsmarketing-mcp", version: "1.0.0" }
    } };
  }
  if (method === "notifications/initialized" || method === "notifications/cancelled") return null;
  if (method === "ping") return { jsonrpc: "2.0", id: id, result: {} };
  if (method === "tools/list") return { jsonrpc: "2.0", id: id, result: { tools: TOOLS } };
  if (method === "tools/call") {
    const name = params.name;
    if (!TOOLS.some(function (t) { return t.name === name; })) {
      return { jsonrpc: "2.0", id: id, error: { code: -32602, message: "Unknown tool: " + name } };
    }
    try {
      const out = await callTool(name, params.arguments || {}, request, env);
      const text = typeof out === "string" ? out : JSON.stringify(out, null, 2);
      return { jsonrpc: "2.0", id: id, result: { content: [{ type: "text", text: text }], isError: false } };
    } catch (e) {
      return { jsonrpc: "2.0", id: id, result: { content: [{ type: "text", text: "Error: " + e.message }], isError: true } };
    }
  }
  return { jsonrpc: "2.0", id: id, error: { code: -32601, message: "Method not found: " + method } };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders() });
    if (url.pathname !== "/mcp" && url.pathname !== "/mcp/") return json({ error: "not_found" }, 404);
    if (request.method === "DELETE") return new Response(null, { status: 204, headers: corsHeaders() });
    if (request.method === "GET") return json({ error: "method_not_allowed" }, 405, { allow: "POST, DELETE, OPTIONS" });
    if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405, { allow: "POST, DELETE, OPTIONS" });
    let body;
    try { body = await request.json(); } catch (e) {
      return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 200);
    }
    if (Array.isArray(body)) {
      const results = [];
      for (const m of body) { const r = await handle(m, request, env); if (r) results.push(r); }
      return json(results, 200);
    }
    const out = await handle(body, request, env);
    if (!out) return new Response(null, { status: 202, headers: corsHeaders() });
    return json(out, 200);
  }
};
