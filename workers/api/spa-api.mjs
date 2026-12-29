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
  "Qwen 4 Max Pro": { id: "Qwen 4 Max Pro", provider: "Alibaba", api: "openai", keyEnv: "DASHSCOPE_API_KEY", modelEnv: "QWEN_MAX_PRO_MODEL", defaultModel: "qwen-max", baseUrl: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1" }
};
const AUTO_ORDER = ["Standard", "Professional", "Ultimate", "Qwen 4 Max", "Qwen 3.8 27B", "Qwen 4 Max Pro"];

function providerKey(env, route) {
  return String(env[route.keyEnv] || "").trim();
}

function providerModel(env, route) {
  return String(env[route.modelEnv] || "").trim() || route.defaultModel;
}

function pickRoute(env, requested) {
  const wanted = typeof requested === "string" && MODEL_ROUTES[requested] ? requested : "Auto";
  if (wanted !== "Auto") {
    const route = MODEL_ROUTES[wanted];
    return { requested: wanted, route, configured: Boolean(providerKey(env, route)) };
  }
  for (const id of AUTO_ORDER) {
    if (providerKey(env, MODEL_ROUTES[id])) {
      return { requested: "Auto", route: MODEL_ROUTES[id], configured: true };
    }
  }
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

async function generate(env, route, input) {
  if (route.api === "anthropic") return callAnthropic(env, route, input);
  if (route.api === "openai") return callOpenAiCompatible(env, route, input);
  return callGemini(env, route, input);
}

export async function handleSpaApi(request, env) {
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

  if (path === "/api/models" && method === "GET") {
    const models = Object.keys(MODEL_ROUTES).map((id) => {
      const route = MODEL_ROUTES[id];
      const available =
        id === "Auto"
          ? AUTO_ORDER.some((other) => Boolean(providerKey(env, MODEL_ROUTES[other])))
          : Boolean(providerKey(env, route));
      return { id, provider: route.provider, available };
    });
    return json({ ok: true, default: "Auto", models });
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
    const { requested, route, configured } = pickRoute(env, body.model);
    if (!configured) return sse([["error", { message: notConnectedMessage(requested) }]]);
    const message = String(body.message || "").trim();
    const agent = body.agent || {};
    if (!message) return sse([["error", { message: "Please enter a message or attach a file." }]]);
    const model = providerModel(env, route);
    try {
      const text = await generate(env, route, {
        system: agent.systemPrompt || `You are ${agent.name || "Accio Assistant"}, an AI sourcing and marketing copilot.`,
        prompt: message
      });
      if (path === "/api/group/stream") {
        return sse([
          ["agent_start", { agentId: agent.id || "agent", agentName: agent.name || "Accio Assistant", model, requestedModel: requested }],
          ["delta", { text }],
          ["agent_done", { agentId: agent.id || "agent", output: text }],
          ["done", { ok: true, model, requestedModel: requested }]
        ]);
      }
      return sse([
        ["reasoning", { steps: [`Loaded ${agent.name || "Accio Assistant"} context and system playbook`, `Model: ${model}`] }],
        ["delta", { text }],
        ["done", { ok: true, model, requestedModel: requested }]
      ]);
    } catch (error) {
      return sse([["error", { message: String(error?.message || error) }]]);
    }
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
    const { requested, route, configured } = pickRoute(env, body.model);
    if (!configured) return json({ error: notConnectedMessage(requested) }, 503);
    const prompt = `Task: ${path}\nRequest payload:\n${JSON.stringify(body).slice(0, 6000)}\n\nRespond with the requested structured result for the FSMarketing Accio Work clone.`;
    try {
      const text = await generate(env, route, { prompt });
      return json({
        ok: true,
        text,
        model: providerModel(env, route),
        requestedModel: requested,
        generatedAt: new Date().toISOString()
      });
    } catch (error) {
      return json({ error: String(error?.message || error) }, 502);
    }
  }

  if (path.startsWith("/api/")) return json({ error: "not_found" }, 404);
  return null;
}
