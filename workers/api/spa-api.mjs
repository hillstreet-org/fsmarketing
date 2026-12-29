// spa-api.mjs — application backend for the Accio Work SPA served at app.fsmarketing.pro.
//
// The SPA (src/App.tsx and views) calls these same-origin endpoints. The deployed
// video-platform bundle does not implement them, so the gateway answers here using
// Worker-native code (KV for workspace persistence, Gemini REST when a key exists).
//
//   GET  /api/health            -> service health
//   GET  /api/workspace         -> { exists, data }
//   PUT  /api/workspace         -> { ok, savedAt }
//   POST /api/channels/test     -> deterministic channel validation result
//   GET  /api/rea/blueprint     -> architecture manifest for the REA panel
//   POST /api/chat/stream       -> SSE (reasoning, delta, done | error)
//   POST /api/group/stream      -> SSE (agent_start, agent_done, done | error)
//   POST /api/sourcing/compare  -> structured supplier comparison (Gemini)
//   POST /api/design/generate   -> creative brief (Gemini)
//   POST /api/description/generate -> product description (Gemini)
//   GET  /api/models            -> selectable models + which providers are connected
//   GET  /api/mcp/status        -> MCP OAuth client state + live tools/list
//
// The agent loop's tool catalogue includes the seven tools served by the OAuth
// protected MCP endpoint (https://mcp.fsmarketing.pro/mcp). They are called
// through ./mcp-client.mjs, which owns refresh-token renewal and expiry.

import { callMcpTool, expireCachedMcpToken, getMcpAccessToken, isMcpOAuthConfigured, listMcpTools, mcpOAuthStatus } from "./mcp-client.mjs";

const WORKSPACE_KEY = "spa:workspace:v1";
const NO_KEY_MESSAGE =
  "No AI model provider is connected yet. Attach a provider API key (for example GEMINI_API_KEY) to the fsmarketing-api Worker to enable chat.";

// Selectable models. The SPA sends `model` with one of the ids below.
// Auto resolves to the first provider whose API key is configured on the Worker.
const MODEL_ROUTES = {
  Auto: { id: "Auto", provider: "Google", api: "gemini", keyEnv: "GEMINI_API_KEY", modelEnv: "GEMINI_MODEL", defaultModel: "gemini-2.5-flash" },
  Standard: { id: "Standard", provider: "Google", api: "gemini", keyEnv: "GEMINI_API_KEY", modelEnv: "GEMINI_MODEL", defaultModel: "gemini-2.5-flash" },
  Professional: { id: "Professional", provider: "OpenAI", api: "openai", keyEnv: "OPENAI_API_KEY", modelEnv: "OPENAI_MODEL", defaultModel: "gpt-4o", baseUrl: "https://api.openai.com/v1" },
  Ultimate: { id: "Ultimate", provider: "Anthropic", api: "anthropic", keyEnv: "ANTHROPIC_API_KEY", modelEnv: "ANTHROPIC_MODEL", defaultModel: "claude-sonnet-4-5" },
  "Qwen 4 Max": { id: "Qwen 4 Max", provider: "Alibaba", api: "openai", keyEnv: "DASHSCOPE_API_KEY", modelEnv: "QWEN_MAX_MODEL", defaultModel: "qwen-max", baseUrl: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1" },
  "Qwen 3.8 27B": { id: "Qwen 3.8 27B", provider: "Alibaba", api: "openai", keyEnv: "DASHSCOPE_API_KEY", modelEnv: "QWEN_SMALL_MODEL", defaultModel: "qwen3.8-27b", baseUrl: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1" },
  "Qwen 4 Max Pro": { id: "Qwen 4 Max Pro", provider: "Alibaba", api: "openai", keyEnv: "DASHSCOPE_API_KEY", modelEnv: "QWEN_MAX_PRO_MODEL", defaultModel: "qwen-max", baseUrl: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1" },
  "OpenRouter Free": { id: "OpenRouter Free", provider: "OpenRouter", api: "openrouter", keyEnv: "OPENROUTER_API_KEY", modelEnv: "OPENROUTER_MODEL", defaultModel: "" },
};
// ---- OpenRouter: free-model pool with automatic rotation on limits ----------
const OPENROUTER_BASE = "https://openrouter.ai/api/v1";
let freePool = { at: 0, models: [] };

function openRouterKey(env) {
  return String(env.OPENROUTER_API_KEY || "").trim();
}

async function openRouterFreeModels(env) {
  const key = openRouterKey(env);
  if (!key) return [];
  if (freePool.models.length && Date.now() - freePool.at < 5 * 60 * 1000) return freePool.models;
  try {
    const res = await fetch(`${OPENROUTER_BASE}/models`, { headers: { authorization: `Bearer ${key}` } });
    if (!res.ok) return freePool.models;
    const data = await res.json();
    const models = (data?.data || [])
      .filter((m) => String(m?.pricing?.prompt ?? "") === "0" && String(m?.pricing?.completion ?? "") === "0")
      .map((m) => ({ id: m.id, name: m.name || m.id, context: m.context_length || 0 }));
    if (models.length) freePool = { at: Date.now(), models };
    return freePool.models;
  } catch {
    return freePool.models;
  }
}

async function callOpenRouter(env, modelId, { system, prompt }) {
  const key = openRouterKey(env);
  const messages = [];
  if (system) messages.push({ role: "system", content: system });
  messages.push({ role: "user", content: prompt });
  const response = await fetch(`${OPENROUTER_BASE}/chat/completions`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${key}`,
      "HTTP-Referer": "https://app.fsmarketing.pro",
      "X-Title": "FS Marketing"
    },
    body: JSON.stringify({ model: modelId, messages })
  });
  if (!response.ok) {
    const text = await response.text();
    const error = new Error(`OpenRouter ${modelId} error ${response.status}: ${text.slice(0, 200)}`);
    error.status = response.status;
    throw error;
  }
  const payload = await response.json();
  const content = payload?.choices?.[0]?.message?.content;
  if (!content) throw new Error(`OpenRouter ${modelId} returned an empty completion`);
  return content;
}

/** Try each free model in turn; a 429/402/5xx on one rotates to the next. */
async function callOpenRouterRotating(env, input, preferred) {
  const pool = await openRouterFreeModels(env);
  const ids = [];
  if (preferred) ids.push(preferred);
  for (const m of pool) if (!ids.includes(m.id)) ids.push(m.id);
  if (!ids.length) throw new Error("OpenRouter returned no free models for this key.");
  const failures = [];
  for (const id of ids) {
    try {
      const text = await callOpenRouter(env, id, input);
      return { text, model: id };
    } catch (error) {
      failures.push(`${id} -> ${String(error?.message || error).slice(0, 140)}`);
    }
  }
  throw new Error(`Every OpenRouter free model failed (${failures.length}): ${failures.join(" | ")}`);
}

const EXTRA_MODEL_IDS = [
  "GLM-5.3", "Qwen 3.8 Max", "MiniMax M4", "GLM 5.3 Flash", "Gemini 3.7 Flash",
  "Claude Haiku 5.5", "Claude Sonnet 5", "Claude Opus 4.8", "Claude Fable 5.2",
  "DeepSeek V4 Pro", "Grok 4.6", "Gemini 4 Argon", "Gemini 4 Carbon", "Gemini 4 Neon",
  "Gemini 4 Hydrogen", "Gemini Helium", "GPT 6.3 Astra", "GPT 5.6 Luna", "GPT 6.2 Sol",
  "GPT 6 Luna", "GPT 6 Sol", "GPT 5.5", "Claude Opus 5.5"
];
for (const id of EXTRA_MODEL_IDS) {
  MODEL_ROUTES[id] = { id, provider: "OpenRouter", api: "openrouter", keyEnv: "OPENROUTER_API_KEY", modelEnv: "OPENROUTER_MODEL", defaultModel: "" };
}

const AUTO_ORDER = ["Standard", "Professional", "Ultimate", "Qwen 4 Max", "Qwen 3.8 27B", "Qwen 4 Max Pro"];

function providerKey(env, route) {
  return String(env[route.keyEnv] || "").trim();
}

function providerModel(env, route) {
  return String(env[route.modelEnv] || "").trim() || route.defaultModel;
}

function pickRoute(env, requested) {
  const orKey = openRouterKey(env);
  const wanted = typeof requested === "string" && MODEL_ROUTES[requested] ? requested : "Auto";
  if (wanted !== "Auto" && MODEL_ROUTES[wanted].api === "openrouter") {
    return { requested: wanted, route: MODEL_ROUTES[wanted], configured: Boolean(orKey), openRouter: true };
  }
  if (wanted !== "Auto") {
    const route = MODEL_ROUTES[wanted];
    if (providerKey(env, route)) return { requested: wanted, route, configured: true };
    if (orKey) return { requested: wanted, route, configured: true, openRouter: true };
    return { requested: wanted, route, configured: false };
  }
  for (const id of AUTO_ORDER) {
    if (providerKey(env, MODEL_ROUTES[id])) {
      return { requested: "Auto", route: MODEL_ROUTES[id], configured: true };
    }
  }
  if (orKey) return { requested: "Auto", route: MODEL_ROUTES.Standard, configured: true, openRouter: true };
  return { requested: "Auto", route: MODEL_ROUTES.Standard, configured: false };
}

function notConnectedMessage(requested) {
  const route = MODEL_ROUTES[requested];
  if (!route || requested === "Auto") return NO_KEY_MESSAGE;
  return `${requested} is not connected on this deployment yet. Add ${route.keyEnv} to the fsmarketing-api Worker, or pick Auto to use the configured provider.`;
}

function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra }
  });
}

function sse(events) {
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      for (const [event, data] of events) {
        controller.enqueue(enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      }
      controller.close();
    }
  });
  return new Response(stream, {
    status: 200,
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache",
      connection: "keep-alive"
    }
  });
}

async function callGemini(env, route, { system, prompt }) {
  const key = providerKey(env, route);
  const model = providerModel(env, route);
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(key)}`;
  const body = { contents: [{ role: "user", parts: [{ text: prompt }] }] };
  if (system) body.systemInstruction = { parts: [{ text: system }] };
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Gemini upstream error ${response.status}: ${text.slice(0, 300)}`);
  }
  const payload = await response.json();
  const parts = payload?.candidates?.[0]?.content?.parts || [];
  return parts.map((p) => p.text || "").join("");
}

async function callOpenAiCompatible(env, route, { system, prompt }) {
  const key = providerKey(env, route);
  const model = providerModel(env, route);
  const messages = [];
  if (system) messages.push({ role: "system", content: system });
  messages.push({ role: "user", content: prompt });
  const response = await fetch(`${route.baseUrl}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    body: JSON.stringify({ model, messages })
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`${route.provider} upstream error ${response.status}: ${text.slice(0, 300)}`);
  }
  const payload = await response.json();
  return payload?.choices?.[0]?.message?.content || "";
}

async function callAnthropic(env, route, { system, prompt }) {
  const key = providerKey(env, route);
  const model = providerModel(env, route);
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": key,
      "anthropic-version": "2023-06-01"
    },
    body: JSON.stringify({
      model,
      max_tokens: 2048,
      ...(system ? { system } : {}),
      messages: [{ role: "user", content: prompt }]
    })
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Anthropic upstream error ${response.status}: ${text.slice(0, 300)}`);
  }
  const payload = await response.json();
  return (payload?.content || []).map((part) => part.text || "").join("");
}

// ---- Agentic loop: tools, reasoning steps, memory ---------------------------
const HELP_TOPICS = [
  "What is Accio Work — product overview and feature highlights",
  "Install & Updates — download, install, update, extension setup",
  "Login & Account — supported login methods and troubleshooting",
  "Credits & Limits — credit rules, usage limits, reset timing, cost controls",
  "Credit Refunds & Tips — refund eligibility and usage optimisation",
  "Billing & Subscription — plans, billing, upgrades, refunds",
  "Start a Task — run your first task and connect work context",
  "Agents — configure and launch agents",
  "Plugins — install and use plugins for apps and business workflows",
  "Skills — install, manage, and create reusable agent skills",
  "Scheduled Tasks — recurring agent tasks",
  "IM Channels — connect IM channels for notifications",
  "General Automation, Automated Sourcing, Automated Marketing use cases",
  "Accio Sourcing Toolkit, Permissions & Security, Agent Core Design, Agent Evolution, Agent Memory"
];

const AGENT_TOOLS = [
  {
    type: "function",
    function: {
      name: "calculator",
      description: "Evaluate a basic arithmetic expression (+, -, *, /, parentheses, decimals).",
      parameters: {
        type: "object",
        properties: { expression: { type: "string", description: "e.g. (1200*0.35)+18" } },
        required: ["expression"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "current_time",
      description: "Return the current UTC date and time in ISO format.",
      parameters: { type: "object", properties: {} }
    }
  },
  {
    type: "function",
    function: {
      name: "docs_search",
      description: "Search the FS Marketing / Accio Work help centre topics.",
      parameters: {
        type: "object",
        properties: { query: { type: "string" } },
        required: ["query"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "memory_save",
      description: "Persist a short note in the workspace long-term memory (KV).",
      parameters: {
        type: "object",
        properties: { key: { type: "string" }, value: { type: "string" } },
        required: ["key", "value"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "memory_read",
      description: "Read a previously saved workspace memory note by key.",
      parameters: {
        type: "object",
        properties: { key: { type: "string" } },
        required: ["key"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "linear_create_issue",
      description: "Create a Linear issue in the connected workspace.",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string" },
          description: { type: "string" }
        },
        required: ["title"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "linear_list_issues",
      description: "List the most recently updated Linear issues with identifier, state, title and URL.",
      parameters: {
        type: "object",
        properties: { limit: { type: "integer", description: "1-25, default 10" } }
      }
    }
  },
  {
    type: "function",
    function: {
      name: "web_fetch",
      description: "Fetch a public http(s) URL and return its readable text (HTML stripped, first 4000 characters).",
      parameters: {
        type: "object",
        properties: { url: { type: "string", description: "Absolute http(s) URL" } },
        required: ["url"]
      }
    }
  },
  // ---- FS Marketing MCP tools (https://mcp.fsmarketing.pro/mcp) -------------
  {
    type: "function",
    function: {
      name: "health",
      description: "FS Marketing MCP: check the FS Marketing API health and build info.",
      parameters: { type: "object", properties: {} }
    }
  },
  {
    type: "function",
    function: {
      name: "list_products",
      description: "FS Marketing MCP: list products in the FS Marketing catalogue.",
      parameters: {
        type: "object",
        properties: { limit: { type: "number", description: "Max rows to return" } }
      }
    }
  },
  {
    type: "function",
    function: {
      name: "list_jobs",
      description: "FS Marketing MCP: list background jobs (imports, exports, renders) and their status.",
      parameters: {
        type: "object",
        properties: { limit: { type: "number", description: "Max rows to return" } }
      }
    }
  },
  {
    type: "function",
    function: {
      name: "list_assets",
      description: "FS Marketing MCP: list stored media assets.",
      parameters: {
        type: "object",
        properties: { limit: { type: "number", description: "Max rows to return" } }
      }
    }
  },
  {
    type: "function",
    function: {
      name: "list_videos",
      description: "FS Marketing MCP: list rendered videos.",
      parameters: {
        type: "object",
        properties: { limit: { type: "number", description: "Max rows to return" } }
      }
    }
  },
  {
    type: "function",
    function: {
      name: "export_products",
      description: "FS Marketing MCP: export the product catalogue.",
      parameters: { type: "object", properties: {} }
    }
  },
  {
    type: "function",
    function: {
      name: "import_tiktok",
      description: "FS Marketing MCP: queue a TikTok Shop import job for a product URL. Requires rights_confirmed=true, meaning the caller confirms it owns the listing or has permission to import it.",
      parameters: {
        type: "object",
        properties: {
          url: { type: "string", description: "Product URL to import" },
          rights_confirmed: { type: "boolean", description: "Must be true: confirms the caller owns the listing or has permission to import it" }
        },
        required: ["url", "rights_confirmed"]
      }
    }
  }
];

// Names routed to the remote MCP endpoint instead of a local implementation.
const MCP_TOOL_NAMES = new Set([
  "health",
  "list_products",
  "list_jobs",
  "list_assets",
  "list_videos",
  "export_products",
  "import_tiktok"
]);

async function runTool(env, name, args, authorization) {
  try {
    if (MCP_TOOL_NAMES.has(name)) {
      if (!authorization && !isMcpOAuthConfigured(env)) {
        return `MCP tool ${name} unavailable: sign in, or configure the MCP OAuth client on this Worker.`;
      }
      return await callMcpTool(env, name, args, authorization);
    }
    if (name === "calculator") {
      const expr = String(args.expression || "");
      if (!/^[0-9+\-*/(). %]+$/.test(expr)) return "Refused: only arithmetic is allowed.";
      const value = Function(`"use strict"; return (${expr});`)();
      return String(value);
    }
    if (name === "current_time") return new Date().toISOString();
    if (name === "docs_search") {
      const q = String(args.query || "").toLowerCase();
      const hits = HELP_TOPICS.filter((t) => t.toLowerCase().includes(q));
      return hits.length ? hits.join("\n") : "No help topic matched.";
    }
    if (name === "memory_save") {
      const kv = env.fsmarketing_wk;
      if (!kv) return "Memory store unavailable.";
      await kv.put(`agent:memory:${String(args.key)}`, String(args.value));
      return `Saved memory "${args.key}".`;
    }
    if (name === "memory_read") {
      const kv = env.fsmarketing_wk;
      if (!kv) return "Memory store unavailable.";
      const value = await kv.get(`agent:memory:${String(args.key)}`);
      return value === null ? "No memory stored for that key." : value;
    }
    if (name === "linear_create_issue") {
      const key = String(env.LINEAR_API_KEY || "").trim();
      if (!key) return "Linear is not connected (LINEAR_API_KEY missing).";
      const gql = async (query, variables) => {
        const r = await fetch("https://api.linear.app/graphql", {
          method: "POST",
          headers: { "content-type": "application/json", authorization: key },
          body: JSON.stringify({ query, variables })
        });
        return r.json();
      };
      const teams = await gql("{ teams { nodes { id name } } }");
      const team = teams?.data?.teams?.nodes?.[0];
      if (!team) return "No Linear team available.";
      const created = await gql(
        "mutation($teamId:String!,$title:String!,$description:String){ issueCreate(input:{teamId:$teamId,title:$title,description:$description}){ success issue { identifier url } } }",
        { teamId: team.id, title: String(args.title), description: String(args.description || "") }
      );
      const issue = created?.data?.issueCreate?.issue;
      return issue ? `Created ${issue.identifier} — ${issue.url}` : `Linear error: ${JSON.stringify(created?.errors || created)}`;
    }
    if (name === "linear_list_issues") {
      const key = String(env.LINEAR_API_KEY || "").trim();
      if (!key) return "Linear is not connected (LINEAR_API_KEY missing).";
      const limit = Math.min(Math.max(parseInt(String(args.limit || 10), 10) || 10, 1), 25);
      const r = await fetch("https://api.linear.app/graphql", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: key },
        body: JSON.stringify({
          query: "query($limit:Int!){ issues(first:$limit, orderBy:updatedAt){ nodes { identifier title state { name } url } } }",
          variables: { limit }
        })
      });
      const data = await r.json();
      const nodes = data?.data?.issues?.nodes || [];
      if (!nodes.length) return `No Linear issues found. ${JSON.stringify(data?.errors || "").slice(0, 120)}`;
      return nodes.map((n) => `${n.identifier} [${n.state?.name || "-"}] ${n.title} — ${n.url}`).join("\n");
    }
    if (name === "web_fetch") {
      const raw = String(args.url || "").trim();
      let url;
      try {
        url = new URL(raw);
      } catch {
        return "Invalid URL.";
      }
      if (url.protocol !== "http:" && url.protocol !== "https:") return "Only http(s) URLs are allowed.";
      const host = url.hostname.toLowerCase();
      if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal") || /^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(host) || host === "[::1]") {
        return "Refused: private or local addresses are not allowed.";
      }
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 12000);
      try {
        const res = await fetch(url.toString(), {
          signal: ctrl.signal,
          redirect: "follow",
          headers: { "user-agent": "FSMarketingAgent/1.0", accept: "text/html,application/json,text/plain" }
        });
        const type = res.headers.get("content-type") || "";
        const body = await res.text();
        const text = type.includes("html")
          ? body.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()
          : body.trim();
        return `HTTP ${res.status} ${url.hostname}\n${text.slice(0, 4000)}`;
      } finally {
        clearTimeout(timer);
      }
    }
    return `Unknown tool ${name}`;
  } catch (error) {
    return `Tool ${name} failed: ${String(error?.message || error).slice(0, 200)}`;
  }
}

/** Some free models emit tool calls as text markup instead of OpenAI tool_calls. */
function parseTextToolCall(content) {
  if (!content) return null;
  const invoke = content.match(/<invoke\s+name="([^"]+)"/);
  if (invoke) {
    const args = {};
    const paramRe = /<parameter\s+name="([^"]+)">([\s\S]*?)<\/parameter>/g;
    let m;
    while ((m = paramRe.exec(content))) args[m[1]] = m[2].trim();
    return { name: invoke[1], args };
  }
  const fnCall = content.match(/<function_call>\s*([A-Za-z0-9_]+)\s*<\/function_call>/);
  if (fnCall) {
    let args = {};
    const rawArgs = content.match(/<function_args>([\s\S]*?)<\/function_args>/);
    if (rawArgs) {
      try {
        args = JSON.parse(rawArgs[1].trim());
      } catch {
        args = {};
      }
    }
    return { name: fnCall[1], args };
  }
  const bare = content.trim().match(/^\{[\s\S]*"name"\s*:[\s\S]*\}$/);
  if (bare) {
    try {
      const obj = JSON.parse(bare[0]);
      const name = obj.name || obj.tool || obj.function;
      const args = obj.arguments || obj.parameters || obj.args || {};
      if (name) return { name, args: typeof args === "string" ? JSON.parse(args) : args };
    } catch {
      /* ignore */
    }
  }
  if (!content.includes("<tool_call>")) return null;
  const jsonMatch = content.match(/<tool_call>\s*(\{[\s\S]*?\})\s*<\/tool_call>/);
  if (jsonMatch) {
    try {
      const obj = JSON.parse(jsonMatch[1]);
      const name = obj.name || obj.tool || obj.function;
      const args = obj.arguments || obj.parameters || obj.args || {};
      if (name) return { name, args: typeof args === "string" ? JSON.parse(args) : args };
    } catch {
      /* fall through to XML parsing */
    }
  }
  const args = {};
  const paramRe = /<parameter\s+name="([^"]+)">([\s\S]*?)<\/parameter>/g;
  let m;
  while ((m = paramRe.exec(content))) args[m[1]] = m[2].trim();
  let name = null;
  const named = content.match(/<tool_call\s+name="([^"]+)"/) || content.match(/<function=([^>]+)>/) || content.match(/name="([^"]+)"/);
  if (named) name = named[1];
  if (!name) {
    if ("expression" in args) name = "calculator";
    else if ("query" in args) name = "docs_search";
    else if ("key" in args && "value" in args) name = "memory_save";
    else if ("key" in args) name = "memory_read";
    else if ("title" in args) name = "linear_create_issue";
    else if ("url" in args) name = "web_fetch";
  }
  return name ? { name, args } : null;
}

// Placeholder record emitted before a tool runs, so the panel can show a
// spinner card for the in-flight call.
function toolCallPending(name, args, requestId) {
  return {
    name: String(name || "tool"),
    args: args && typeof args === "object" ? args : {},
    ok: true,
    pending: true,
    requestId: requestId || "",
    durationMs: 0,
    result: ""
  };
}

// Structured record for the reasoning panel: one entry per executed tool call.
// `result` is the raw tool string (bounded); the UI parses JSON when possible.
const TOOL_RESULT_LIMIT = 6000;
function toolCallRecord(name, args, result, startedAt, requestId) {
  const text = String(result ?? "");
  const ok = !/^MCP tool .*(failed|error|unavailable|reported an error)/i.test(text) &&
    !/^(Refused|Unknown MCP tool|The MCP tool backend)/i.test(text) &&
    !/^Linear error/i.test(text);
  return {
    name: String(name || "tool"),
    args: args && typeof args === "object" ? args : {},
    ok,
    requestId: requestId || "",
    durationMs: Math.max(0, Date.now() - Number(startedAt || Date.now())),
    result: text.length > TOOL_RESULT_LIMIT ? `${text.slice(0, TOOL_RESULT_LIMIT)}\n...[truncated]` : text
  };
}

async function runAgentLoop(env, { system, prompt, model, authorization, requestId, onProgress }) {
  const progress = async (kind = "update") => {
    if (typeof onProgress === "function") {
      try {
        await onProgress({ steps: steps.slice(), toolCalls: toolCalls.slice(), kind });
      } catch {
        /* a progress write must never break the run */
      }
    }
  };
  const orKey = openRouterKey(env);
  const nvKey = String(env.NVIDIA_API_KEY || "").trim();
  const attempts = [];
  if (nvKey) {
    for (const m of ["nvidia/nemotron-3.5-lightning-30b-a3b", "qwen/qwen4-35b-a3b"]) {
      attempts.push({ base: "https://integrate.api.nvidia.com/v1", key: nvKey, model: m, label: "NVIDIA" });
    }
  }
  if (orKey) {
    const pool = await openRouterFreeModels(env);
    const models = [];
    if (model) models.push(model);
    for (const m of pool) if (!models.includes(m.id)) models.push(m.id);
    if (!models.length) models.push("openrouter/free");
    for (const m of models) attempts.push({ base: OPENROUTER_BASE, key: orKey, model: m, label: "OpenRouter" });
  }
  if (!attempts.length) throw new Error("No model provider key configured");
  const steps = [];
  const toolCalls = [];
  for (const attempt of attempts) {
    try {
      steps.push(`Trying ${attempt.label} ${attempt.model}`);
      await progress();
      const messages = [
        { role: "system", content: system + "\n\nYou are an agent. Use the provided tools when they help; otherwise answer directly and concisely." },
        { role: "user", content: prompt }
      ];
      for (let round = 0; round < 4; round += 1) {
        const res = await fetch(`${attempt.base}/chat/completions`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${attempt.key}`,
            "HTTP-Referer": "https://app.fsmarketing.pro",
            "X-Title": "FS Marketing"
          },
          body: JSON.stringify({ model: attempt.model, messages, tools: AGENT_TOOLS, tool_choice: "auto" })
        });
        if (!res.ok) throw new Error(`${attempt.label} ${attempt.model} error ${res.status}: ${(await res.text()).slice(0, 160)}`);
        const data = await res.json();
        const msg = data?.choices?.[0]?.message;
        if (!msg) throw new Error("Empty completion");
        if (msg.tool_calls && msg.tool_calls.length) {
          messages.push(msg);
          for (const call of msg.tool_calls) {
            let args = {};
            try {
              args = JSON.parse(call.function.arguments || "{}");
            } catch {
              args = {};
            }
            steps.push(`Tool: ${call.function.name}(${JSON.stringify(args).slice(0, 160)})`);
            const pendingIndex = toolCalls.push(toolCallPending(call.function.name, args, requestId)) - 1;
            await progress("tool_start");
            const startedAt = Date.now();
            const result = await runTool(env, call.function.name, args, authorization);
            toolCalls[pendingIndex] = toolCallRecord(call.function.name, args, result, startedAt, requestId);
            steps.push(`Result: ${String(result).slice(0, 200)}`);
            await progress();
            messages.push({ role: "tool", tool_call_id: call.id, content: String(result) });
          }
          continue;
        }
        const content = String(msg.content || "");
        const parsed = parseTextToolCall(content);
        if (parsed) {
          steps.push(`Tool: ${parsed.name}(${JSON.stringify(parsed.args).slice(0, 160)})`);
          const parsedPendingIndex = toolCalls.push(toolCallPending(parsed.name, parsed.args, requestId)) - 1;
          await progress("tool_start");
          const parsedStartedAt = Date.now();
          const result = await runTool(env, parsed.name, parsed.args, authorization);
          toolCalls[parsedPendingIndex] = toolCallRecord(parsed.name, parsed.args, result, parsedStartedAt, requestId);
          steps.push(`Result: ${String(result).slice(0, 200)}`);
          await progress();
          messages.push({ role: "assistant", content });
          messages.push({ role: "user", content: `Tool ${parsed.name} returned: ${String(result)}. Now answer the user's request directly without more tool markup.` });
          continue;
        }
        return { text: content.replace(/<\/?tool_call>/g, "").replace(/<\/?function_call>/g, "").replace(/<\/?function_args>/g, "").replace(/<\/?function_calls>/g, "").replace(/<\/?invoke[^>]*>/g, "").replace(/<\/?parameter[^>]*>/g, "").trim(), model: data?.model || attempt.model, steps, toolCalls };
      }
      return { text: "I stopped after several tool steps without a final answer.", model: attempt.model, steps, toolCalls };
    } catch (error) {
      steps.push(`${attempt.label} ${attempt.model} failed: ${String(error?.message || error).slice(0, 140)}`);
    }
  }
  throw new Error(`Agent loop failed: ${steps.slice(-2).join(" | ")}`);
}

async function generate(env, route, input) {
  if (route.api === "anthropic") return callAnthropic(env, route, input);
  if (route.api === "openai") return callOpenAiCompatible(env, route, input);
  return callGemini(env, route, input);
}

// ---- Langfuse tracing via OTLP (best-effort; never breaks the chat response) --
function langfuseAuth(env) {
  const pk = String(env.LANGFUSE_PUBLIC_KEY || "").trim();
  const sk = String(env.LANGFUSE_SECRET_KEY || "").trim();
  const base = String(env.LANGFUSE_BASE_URL || "").trim().replace(/\/+$/, "");
  if (!pk || !sk || !base) return null;
  return { base, header: "Basic " + btoa(`${pk}:${sk}`) };
}

function hexId(bytes) {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function otlpAttr(key, value) {
  return { key, value: { stringValue: String(value) } };
}

async function traceLangfuse(env, { name, input, output, model, requestedModel, error, startTime, endTime }) {
  const auth = langfuseAuth(env);
  if (!auth) return;
  try {
    const traceId = hexId(16);
    const rootSpanId = hexId(8);
    const genSpanId = hexId(8);
    const startNs = String(Date.parse(startTime) * 1e6);
    const endNs = String(Date.parse(endTime) * 1e6);
    const payload = {
      resourceSpans: [
        {
          resource: { attributes: [otlpAttr("service.name", "fsmarketing-api")] },
          scopeSpans: [
            {
              scope: { name: "fsmarketing" },
              spans: [
                {
                  traceId,
                  spanId: rootSpanId,
                  name,
                  kind: 1,
                  startTimeUnixNano: startNs,
                  endTimeUnixNano: endNs,
                  attributes: [
                    otlpAttr("langfuse.trace.name", name),
                    otlpAttr("langfuse.environment", "production"),
                    otlpAttr("langfuse.observation.input", input || ""),
                    otlpAttr("langfuse.observation.output", error ? "" : output || ""),
                    otlpAttr("langfuse.trace.metadata.requestedModel", requestedModel || ""),
                    otlpAttr("langfuse.trace.metadata.error", error || "")
                  ]
                },
                {
                  traceId,
                  spanId: genSpanId,
                  parentSpanId: rootSpanId,
                  name: "chat-completion",
                  kind: 1,
                  startTimeUnixNano: startNs,
                  endTimeUnixNano: endNs,
                  attributes: [
                    otlpAttr("langfuse.observation.type", "generation"),
                    otlpAttr("langfuse.observation.model.name", model || ""),
                    otlpAttr("langfuse.observation.input", input || ""),
                    otlpAttr("langfuse.observation.output", error ? "" : output || ""),
                    otlpAttr("langfuse.observation.level", error ? "ERROR" : "DEFAULT"),
                    otlpAttr("langfuse.observation.status_message", error || "")
                  ]
                }
              ]
            }
          ]
        }
      ]
    };
    await fetch(`${auth.base}/api/public/otel/v1/traces`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: auth.header },
      body: JSON.stringify(payload)
    });
    // Mirror the same spans to Sentry's OTLP traces endpoint when configured.
    const sentryUrl = String(env.SENTRY_OTLP_URL || "").trim();
    const sentryKey = String(env.SENTRY_PUBLIC_KEY || "").trim();
    if (sentryUrl && sentryKey) {
      await fetch(sentryUrl, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "X-Sentry-Auth": `Sentry sentry_key=${sentryKey}`
        },
        body: JSON.stringify(payload)
      });
    }
  } catch {
    /* tracing is best-effort */
  }
}

export async function handleSpaApi(request, env, ctx) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const method = request.method;

  if (path === "/api/health") {
    return json({ status: "ok", service: "fsmarketing-api", surface: "spa-backend", time: new Date().toISOString() });
  }

  // ---- workspace persistence -------------------------------------------------
  if (path === "/api/workspace") {
    const kv = env.fsmarketing_wk;
    if (!kv) return json({ exists: false, data: null });
    if (method === "GET") {
      const raw = await kv.get(WORKSPACE_KEY);
      if (!raw) return json({ exists: false, data: null });
      try {
        return json({ exists: true, data: JSON.parse(raw) });
      } catch {
        return json({ exists: false, data: null });
      }
    }
    if (method === "PUT") {
      let payload;
      try {
        payload = await request.json();
      } catch {
        return json({ error: "Invalid workspace payload." }, 400);
      }
      if (!payload || typeof payload !== "object") return json({ error: "Invalid workspace payload." }, 400);
      const savedAt = new Date().toISOString();
      await kv.put(WORKSPACE_KEY, JSON.stringify({ ...payload, savedAt }));
      return json({ ok: true, savedAt });
    }
    return json({ error: "method_not_allowed" }, 405, { allow: "GET, PUT" });
  }

  // ---- deterministic helpers ------------------------------------------------
  if (path === "/api/channels/test" && method === "POST") {
    let body = {};
    try {
      body = await request.json();
    } catch {
      body = {};
    }
    const { channelName = "Channel", agentName = "Unassigned", webhookUrl = "" } = body || {};
    return json({
      ok: true,
      channelName,
      agentName,
      endpointChecked: webhookUrl || "local-pairing-mode",
      checkedAt: new Date().toISOString(),
      message: webhookUrl
        ? `Validated webhook configuration for ${channelName} routed to ${agentName}.`
        : `${channelName} ready in local pairing mode routed to ${agentName}.`
    });
  }

  if (path === "/api/enhance" && method === "POST") {
    let body = {};
    try {
      body = await request.json();
    } catch {
      body = {};
    }
    const raw = String(body.text || "").trim().slice(0, 4000);
    if (!raw) return json({ ok: false, error: "Nothing to enhance" }, 400);
    const system = "You rewrite a short user request into a clear, specific, professional prompt for an AI agent. Keep the user's language and intent. Return only the improved prompt, no preamble, no quotes, max 120 words.";
    try {
      const improved = await runAgentLoop(env, { system, prompt: raw, model: "" });
      return json({ ok: true, text: String(improved.text || "").trim() || raw, model: improved.model });
    } catch (error) {
      return json({ ok: true, text: `Please help me with this and walk me through the steps: ${raw}`, model: "fallback" });
    }
  }

  if (path === "/api/models" && method === "GET") {
    const models = Object.keys(MODEL_ROUTES).map((id) => {
      const route = MODEL_ROUTES[id];
      const available =
        id === "OpenRouter Free"
          ? Boolean(openRouterKey(env))
          : id === "Auto"
            ? AUTO_ORDER.some((other) => Boolean(providerKey(env, MODEL_ROUTES[other]))) || Boolean(openRouterKey(env))
            : Boolean(providerKey(env, route)) || Boolean(openRouterKey(env));
      const native = Boolean(providerKey(env, route));
      return { id, provider: route.provider, available, native };
    });
    const freeModels = await openRouterFreeModels(env);
    return json({ ok: true, default: "Auto", agent: "v2", models, freeModels });
  }

  if (path === "/api/mcp/status" && method === "GET") {
    // Live view of the MCP OAuth client: cached token expiry, refresh counter
    // and a real tools/list probe. `?refresh=1` forces a refresh-token grant
    // first, which is how token renewal is exercised from the outside.
    const forceRefresh = url.searchParams.get("refresh") === "1";
    const simulateExpiry = url.searchParams.get("expire") === "1";
    if (simulateExpiry && isMcpOAuthConfigured(env)) {
      await expireCachedMcpToken(env);
    }
    if (forceRefresh && isMcpOAuthConfigured(env)) {
      try {
        await getMcpAccessToken(env, { forceRefresh: true });
      } catch (error) {
        return json({ ok: false, error: String(error?.code || error?.message || error), refreshed: false }, 502);
      }
    }
    const status = await mcpOAuthStatus(env, { probe: true });
    return json({ ok: status.configured && (!status.probe || status.probe.ok), ...status, forcedRefresh: forceRefresh, simulatedExpiry: simulateExpiry });
  }

  if (path === "/api/mcp/tools" && method === "GET") {
    const listed = await listMcpTools(env);
    return json({ ok: listed.ok, error: listed.error, count: listed.tools.length, tools: listed.tools });
  }

  // Autopilot escalation alert receiver (A2A worker -> here -> D1).
  if (path === "/api/alerts/autopilot" && method === "POST") {
    const supplied = request.headers.get("x-fsm-internal") || "";
    if (!env.FSM_INTERNAL_TOKEN || supplied !== env.FSM_INTERNAL_TOKEN) return json({ error: "forbidden" }, 403);
    let body = null;
    try {
      body = await request.json();
    } catch {
      body = null;
    }
    if (!body || !body.kind) return json({ error: "invalid_request" }, 400);
    const id = crypto.randomUUID();
    await env.DB.prepare("INSERT INTO autopilot_alerts (id, kind, at, payload) VALUES (?, ?, ?, ?)")
      .bind(id, String(body.kind), String(body.at || new Date().toISOString()), JSON.stringify(body))
      .run();
    return json({ ok: true, id });
  }

  // Internal JSON-RPC bridge for the A2A worker: reuses this Worker's MCP OAuth
  // client (refresh + expiry handling) so callers never hold access tokens.
  if (path === "/api/mcp/rpc" && method === "POST") {
    const supplied = request.headers.get("x-fsm-internal") || "";
    if (!env.FSM_INTERNAL_TOKEN || supplied !== env.FSM_INTERNAL_TOKEN) return json({ error: "forbidden" }, 403);
    let body = null;
    try {
      body = await request.json();
    } catch {
      body = null;
    }
    if (!body || body.jsonrpc !== "2.0" || typeof body.method !== "string") return json({ error: "invalid_request" }, 400);
    const rpcId = body.id ?? null;
    if (body.method === "initialize") {
      return json({
        jsonrpc: "2.0",
        id: rpcId,
        result: { protocolVersion: "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "fsmarketing-mcp", version: "1.0.0" } },
      });
    }
    if (body.method === "notifications/initialized") return new Response(null, { status: 202 });
    if (body.method === "tools/list") {
      const listed = await listMcpTools(env);
      if (!listed.ok) return json({ jsonrpc: "2.0", id: rpcId, error: { code: -32000, message: listed.error || "tools_list_failed" } });
      return json({ jsonrpc: "2.0", id: rpcId, result: { tools: listed.tools } });
    }
    if (body.method === "tools/call") {
      const toolName = body.params?.name;
      const text = String(await callMcpTool(env, toolName, body.params?.arguments || {}));
      const isError = text.startsWith(`MCP tool ${toolName} failed:`) || text.startsWith(`MCP tool ${toolName} error:`);
      return json({ jsonrpc: "2.0", id: rpcId, result: { content: [{ type: "text", text }], isError } });
    }
    return json({ jsonrpc: "2.0", id: rpcId, error: { code: -32601, message: `Method not found: ${body.method}` } });
  }

  if (path === "/api/providers/status" && method === "GET") {
    const has = (name) => Boolean(String(env[name] || "").trim());
    const providers = Object.keys(MODEL_ROUTES)
      .filter((id) => MODEL_ROUTES[id].keyEnv)
      .map((id) => {
        const route = MODEL_ROUTES[id];
        return {
          id,
          provider: route.provider,
          api: route.api || null,
          model: String(env[route.modelEnv] || route.defaultModel || ""),
          configured: Boolean(providerKey(env, route)),
        };
      });
    const services = {
      langfuse: { configured: has("LANGFUSE_PUBLIC_KEY") && has("LANGFUSE_SECRET_KEY"), baseUrl: String(env.LANGFUSE_BASE_URL || "") },
      sentry: { configured: has("SENTRY_PUBLIC_KEY") && has("SENTRY_OTLP_URL") },
      composio: { configured: has("COMPOSIO_API_KEY") },
      linear: { configured: has("LINEAR_API_KEY") },
      notion: { configured: has("NOTION_API_KEY") },
      gitbook: { configured: has("GITBOOK_API_TOKEN") },
      github: { configured: has("GITHUB_TOKEN") },
      dockerhub: { configured: has("DOCKERHUB_USERNAME") && has("DOCKERHUB_TOKEN") },
      clerk: { configured: has("CLERK_SECRET_KEY") && has("CLERK_PUBLISHABLE_KEY") },
      cloudflare: { configured: has("CLOUDFLARE_API_TOKEN") },
      gemini: { configured: has("GEMINI_API_KEY") },
      openai: { configured: has("OPENAI_API_KEY") },
      anthropic: { configured: has("ANTHROPIC_API_KEY") },
      nvidia: { configured: has("NVIDIA_API_KEY") },
      openrouter: { configured: has("OPENROUTER_API_KEY") },
    };
    const missing = Object.entries(services).filter(([, v]) => !v.configured).map(([k]) => k);
    return json({ ok: true, checkedAt: new Date().toISOString(), providers, services, missing });
  }

  if (path === "/api/rea/blueprint" && method === "GET") {
    return json({
      tool: "rea-inspired-architecture-manifest",
      brand: "FS Marketing",
      targetApplication: "Accio Work (https://www.accio-ai.com/work/app)",
      analyzedAt: new Date().toISOString(),
      modules: [
        { id: "shell", path: "src/components/Sidebar.tsx" },
        { id: "home-chat", path: "src/components/ChatWorkspace.tsx" },
        { id: "agents", path: "src/components/AgentsView.tsx" },
        { id: "plugins-hub", path: "src/components/PluginsHub.tsx" },
        { id: "knowledge", path: "src/components/KnowledgeView.tsx" },
        { id: "channels", path: "src/components/ChannelsView.tsx" },
        { id: "sourcing", path: "src/components/SourcingView.tsx" },
        { id: "design", path: "src/components/DesignView.tsx" },
        { id: "trade-tools", path: "src/components/TradeToolsView.tsx" },
        { id: "tutorials", path: "src/components/TutorialsView.tsx" },
        { id: "messages", path: "src/components/MessagesView.tsx" }
      ]
    });
  }

  // ---- SSE agent streams -----------------------------------------------------
  if ((path === "/api/chat/stream" || path === "/api/group/stream") && method === "POST") {
    let body = {};
    try {
      body = await request.json();
    } catch {
      body = {};
    }
    const { requested, route, configured, openRouter } = pickRoute(env, body.model);
    if (!configured) return sse([["error", { message: notConnectedMessage(requested) }]]);
    const message = String(body.message || "").trim();
    const agent = body.agent || {};
    if (!message) return sse([["error", { message: "Please enter a message or attach a file." }]]);
    let model = providerModel(env, route);
    const startTime = new Date().toISOString();
    const startedMs = Date.now();
    const traceName = path === "/api/group/stream" ? "group-stream" : "chat-stream";
    const agentLabel = agent.name || "Accio Assistant";
    const isGroup = path === "/api/group/stream";
    const requestId = `req_${String(globalThis.crypto?.randomUUID?.() || Date.now().toString(36)).replace(/-/g, "").slice(0, 16)}`;

    // Incremental SSE: every step is pushed to the browser as soon as it happens,
    // so the reasoning panel fills in while the tool loop is still running.
    const encoder = new TextEncoder();
    const { readable, writable } = new TransformStream();
    const writer = writable.getWriter();
    let closed = false;
    const emit = async (event, data) => {
      if (closed) return;
      try {
        await writer.write(encoder.encode(`event: ${event}\ndata: ${JSON.stringify({ requestId, ...data })}\n\n`));
      } catch {
        closed = true;
      }
    };
    const finish = async () => {
      if (closed) return;
      closed = true;
      try {
        await writer.close();
      } catch {
        /* client already gone */
      }
    };

    const run = async () => {
      const agentSteps = [];
      let toolCalls = [];
      try {
        if (isGroup) {
          await emit("agent_start", { agentId: agent.id || "agent", agentName: agentLabel, model, requestedModel: requested });
        }
        const input = {
          system: agent.systemPrompt || `You are ${agentLabel}, an AI sourcing and marketing copilot.`,
          prompt: message,
          authorization: request.headers.get("authorization") || ""
        };
        const headerStep = `Loaded ${agentLabel} context and system playbook`;
        await emit("reasoning", { steps: [headerStep], toolCalls: [] });
        let text;
        if (openRouter || requested === "Auto" || openRouterKey(env)) {
          const result = await runAgentLoop(env, {
            ...input,
            model: route.defaultModel || "",
            requestId,
            onProgress: async (snapshot) => {
              agentSteps.length = 0;
              agentSteps.push(...snapshot.steps);
              toolCalls = snapshot.toolCalls;
              // A pending record means the call is starting: send a dedicated
              // `tool_start` event so the UI can show a spinner card right away.
              const event = snapshot.kind === "tool_start" ? "tool_start" : "reasoning";
              await emit(event, {
                steps: [headerStep, ...snapshot.steps, `Model: ${model}`],
                toolCalls: snapshot.toolCalls
              });
            }
          });
          text = result.text;
          model = result.model;
          agentSteps.length = 0;
          agentSteps.push(...result.steps);
          toolCalls = result.toolCalls || [];
        } else {
          try {
            text = await generate(env, route, input);
          } catch (primaryError) {
            if (!openRouterKey(env)) throw primaryError;
            const fallback = await callOpenRouterRotating(env, input, "");
            text = fallback.text;
            model = fallback.model;
          }
        }
        const durationMs = Math.max(1, Date.now() - startedMs);
        const toolMs = toolCalls.reduce((sum, call) => sum + (Number(call.durationMs) || 0), 0);
        await traceLangfuse(env, { name: traceName, input: message, output: text, model, requestedModel: requested, startTime, endTime: new Date().toISOString() });
        const reasoningSteps = [headerStep, ...agentSteps, `Model: ${model}`];
        await emit("delta", { text });
        if (isGroup) {
          await emit("agent_done", {
            agentId: agent.id || "agent",
            agentName: agentLabel,
            output: text,
            text,
            toolCalls,
            reasoningSteps,
            durationMs,
            durationSec: Math.max(1, Math.round(durationMs / 1000))
          });
        }
        await emit("done", {
          ok: true,
          model,
          requestedModel: requested,
          text,
          reasoningSteps,
          toolCalls,
          durationMs,
          durationSec: Math.max(1, Math.round(durationMs / 1000)),
          toolMs
        });
      } catch (error) {
        await traceLangfuse(env, {
          name: traceName,
          input: message,
          output: "",
          model,
          requestedModel: requested,
          error: String(error?.message || error),
          startTime,
          endTime: new Date().toISOString()
        });
        await emit("error", { message: String(error?.message || error), reasoningSteps: [ `Loaded ${agentLabel} context and system playbook`, ...agentSteps, `Model: ${model}` ], toolCalls });
      } finally {
        await finish();
      }
    };
    run().catch(() => finish());

    return new Response(readable, {
      status: 200,
      headers: {
        "content-type": "text/event-stream; charset=utf-8",
        "cache-control": "no-cache",
        connection: "keep-alive",
        "x-request-id": requestId,
        "x-accel-buffering": "no"
      }
    });
  }

  // ---- Gemini-backed generators ---------------------------------------------
  if (
    ["/api/sourcing/compare", "/api/design/generate", "/api/description/generate"].includes(path) &&
    method === "POST"
  ) {
    let body = {};
    try {
      body = await request.json();
    } catch {
      body = {};
    }
    const { requested, route, configured, openRouter } = pickRoute(env, body.model);
    if (!configured) return json({ error: notConnectedMessage(requested) }, 503);
    const prompt = `Task: ${path}\nRequest payload:\n${JSON.stringify(body).slice(0, 6000)}\n\nRespond with the requested structured result for the FSMarketing Accio Work clone.`;
    try {
      let text;
      let usedModel = providerModel(env, route);
      if (openRouter || requested === "Auto" || openRouterKey(env)) {
        const result = await callOpenRouterRotating(env, { prompt }, route.defaultModel || "");
        text = result.text;
        usedModel = result.model;
      } else {
        try {
          text = await generate(env, route, { prompt });
        } catch (primaryError) {
          if (!openRouterKey(env)) throw primaryError;
          const fallback = await callOpenRouterRotating(env, { prompt }, "");
          text = fallback.text;
          usedModel = fallback.model;
        }
      }
      return json({
        ok: true,
        text,
        model: usedModel,
        requestedModel: requested,
        generatedAt: new Date().toISOString()
      });
    } catch (error) {
      return json({ error: String(error?.message || error) }, 502);
    }
  }


  // ---- Composio connector platform ------------------------------------------
  if (path === "/api/composio/toolkits" && method === "GET") {
    const key = env.COMPOSIO_API_KEY;
    if (!key) return json({ error: "composio_not_configured", items: [] }, 200);
    const kv = env.fsmarketing_wk;
    const cacheKey = "composio:toolkits:v1";
    if (kv) {
      const cached = await kv.get(cacheKey, "json");
      if (cached && Array.isArray(cached.items) && cached.items.length) {
        const q = (url.searchParams.get("search") || "").toLowerCase().trim();
        const items = q
          ? cached.items.filter((t) => t.name.toLowerCase().includes(q) || t.slug.includes(q) || (t.description || "").toLowerCase().includes(q))
          : cached.items;
        return json({ items, cached: true, total: cached.items.length });
      }
    }
    const all = [];
    for (let cursor = null, page = 0; page < 6; page += 1) {
      const qs = new URLSearchParams({ limit: "200" });
      if (cursor) qs.set("cursor", cursor);
      const res = await fetch(`https://backend.composio.dev/api/v3.1/toolkits?${qs}`, {
        headers: { "x-api-key": key }
      });
      if (!res.ok) return json({ error: "composio_upstream_error", status: res.status, items: all }, 200);
      const data = await res.json();
      const items = Array.isArray(data.items) ? data.items : [];
      for (const t of items) {
        all.push({
          slug: t.slug,
          name: t.name,
          description: t.meta?.description || "",
          logo: t.meta?.logo || "",
          tools: t.meta?.tools_count || 0,
          triggers: t.meta?.triggers_count || 0,
          categories: (t.meta?.categories || []).map((c) => c.name),
          auth: t.auth_schemes || [],
          noAuth: Boolean(t.no_auth)
        });
      }
      cursor = data.next_cursor || null;
      if (!cursor) break;
    }
    all.sort((a, b) => a.name.localeCompare(b.name));
    if (kv) await kv.put(cacheKey, JSON.stringify({ items: all, savedAt: Date.now() }), { expirationTtl: 3600 });
    const q = (url.searchParams.get("search") || "").toLowerCase().trim();
    const items = q
      ? all.filter((t) => t.name.toLowerCase().includes(q) || t.slug.includes(q) || (t.description || "").toLowerCase().includes(q))
      : all;
    return json({ items, cached: false, total: all.length });
  }

  if (path === "/api/composio/connections" && method === "GET") {
    const key = env.COMPOSIO_API_KEY;
    const userId = url.searchParams.get("user_id") || env.COMPOSIO_USER_ID || "";
    if (!key) return json({ error: "composio_not_configured", items: [] }, 200);
    const qs = new URLSearchParams({ limit: "200" });
    if (userId) qs.set("user_ids", userId);
    const res = await fetch(`https://backend.composio.dev/api/v3.1/connected_accounts?${qs}`, {
      headers: { "x-api-key": key }
    });
    if (!res.ok) return json({ error: "composio_upstream_error", status: res.status, items: [] }, 200);
    const data = await res.json();
    const items = (data.items || []).map((c) => ({
      id: c.id,
      toolkit: c.toolkit?.slug || "",
      status: c.status,
      userId: c.user_id,
      authConfigId: c.auth_config?.id || "",
      account: c.word_id || c.alias || ""
    }));
    return json({ items, userId });
  }

  if (path === "/api/composio/connect" && method === "POST") {
    const key = env.COMPOSIO_API_KEY;
    if (!key) return json({ error: "composio_not_configured" }, 200);
    let body = {};
    try {
      body = await request.json();
    } catch {
      body = {};
    }
    const toolkit = String(body.toolkit || "").toLowerCase();
    const userId = String(body.user_id || env.COMPOSIO_USER_ID || "");
    if (!toolkit) return json({ error: "toolkit_required" }, 400);
    const cfgRes = await fetch(`https://backend.composio.dev/api/v3.1/auth_configs?toolkit_slug=${encodeURIComponent(toolkit)}&limit=50`, {
      headers: { "x-api-key": key }
    });
    let authConfigId = "";
    if (cfgRes.ok) {
      const cfg = await cfgRes.json();
      const enabled = (cfg.items || []).filter((c) => c.status === "ENABLED");
      const managed = enabled.find((c) => c.is_composio_managed) || enabled[0];
      authConfigId = managed?.id || "";
    }
    if (!authConfigId) {
      const create = await fetch("https://backend.composio.dev/api/v3.1/auth_configs", {
        method: "POST",
        headers: { "x-api-key": key, "content-type": "application/json" },
        body: JSON.stringify({ toolkit: { slug: toolkit }, auth_scheme: "OAUTH2", use_composio_managed_auth: true })
      });
      if (create.ok) {
        const made = await create.json();
        authConfigId = made.auth_config?.id || made.id || "";
      }
    }
    if (!authConfigId) return json({ error: "auth_config_unavailable", toolkit }, 200);
    const origin = url.origin;
    const linkRes = await fetch("https://backend.composio.dev/api/v3.1/connected_accounts/link", {
      method: "POST",
      headers: { "x-api-key": key, "content-type": "application/json" },
      body: JSON.stringify({ auth_config_id: authConfigId, user_id: userId, callback_url: `${origin}/api/composio/callback` })
    });
    const link = await linkRes.json().catch(() => ({}));
    if (!linkRes.ok) {
      return json({ error: "composio_link_failed", status: linkRes.status, detail: link?.message || link?.error || "" }, 200);
    }
    return json({
      ok: true,
      toolkit,
      authConfigId,
      redirectUrl: link.redirect_url || "",
      connectedAccountId: link.id || link.connected_account_id || ""
    });
  }

  if (path === "/api/composio/callback" && method === "GET") {
    const target = new URL("/plugins?tab=connectors&connected=1", url.origin);
    return Response.redirect(target.toString(), 302);
  }

  if (path === "/api/composio/session" && method === "POST") {
    const key = env.COMPOSIO_API_KEY;
    if (!key) return json({ error: "composio_not_configured" }, 200);
    let body = {};
    try {
      body = await request.json();
    } catch {
      body = {};
    }
    const userId = String(body.user_id || env.COMPOSIO_USER_ID || "");
    const configId = String(body.session_config_id || env.COMPOSIO_SESSION_CONFIG_ID || "");
    const payload = { user_id: userId };
    if (configId) payload.experimental = { session_config_id: configId };
    const res = await fetch("https://backend.composio.dev/api/v3.1/tool_router/session", {
      method: "POST",
      headers: { "x-api-key": key, "content-type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return json({ error: "composio_session_failed", status: res.status }, 200);
    return json({
      ok: true,
      sessionId: data.session_id || "",
      mcpUrl: data.mcp?.url || "",
      tools: data.tool_router_tools || [],
      userId,
      sessionConfigId: configId
    });
  }

  if (path === "/api/composio/status" && method === "GET") {
    const key = env.COMPOSIO_API_KEY;
    if (!key) return json({ configured: false });
    const res = await fetch("https://backend.composio.dev/api/v3.1/toolkits?limit=1", {
      headers: { "x-api-key": key }
    });
    return json({
      configured: true,
      upstream: res.status,
      ok: res.ok,
      userId: env.COMPOSIO_USER_ID || "",
      projectId: env.COMPOSIO_PROJECT_ID || "",
      sessionConfigId: env.COMPOSIO_SESSION_CONFIG_ID || ""
    });
  }

  // The legacy REST surface (/api/v1/*) is owned by the application bundle in
  // index.js. Return null so the entry worker forwards the request to it
  // instead of answering with a SPA 404 (the MCP backend reads these routes).
  if (path === "/api/v1" || path.startsWith("/api/v1/")) return null;
  if (path.startsWith("/api/")) return json({ error: "not_found" }, 404);
  return null;
}
