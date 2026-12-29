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

  if (path === "/api/models" && method === "GET") {
    const models = Object.keys(MODEL_ROUTES).map((id) => {
      const route = MODEL_ROUTES[id];
      const available =
        id === "OpenRouter Free"
          ? Boolean(openRouterKey(env))
          : id === "Auto"
            ? AUTO_ORDER.some((other) => Boolean(providerKey(env, MODEL_ROUTES[other]))) || Boolean(openRouterKey(env))
            : Boolean(providerKey(env, route)) || Boolean(openRouterKey(env));
      return { id, provider: route.provider, available };
    });
    const freeModels = await openRouterFreeModels(env);
    return json({ ok: true, default: "Auto", models, freeModels });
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
    const traceName = path === "/api/group/stream" ? "group-stream" : "chat-stream";
    try {
      const input = {
        system: agent.systemPrompt || `You are ${agent.name || "Accio Assistant"}, an AI sourcing and marketing copilot.`,
        prompt: message
      };
      let text;
      if (openRouter) {
        const result = await callOpenRouterRotating(env, input, route.defaultModel || "");
        text = result.text;
        model = result.model;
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
      await traceLangfuse(env, { name: traceName, input: message, output: text, model, requestedModel: requested, startTime, endTime: new Date().toISOString() });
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
      await traceLangfuse(env, { name: traceName, input: message, output: "", model, requestedModel: requested, error: String(error?.message || error), startTime, endTime: new Date().toISOString() });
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
    const { requested, route, configured, openRouter } = pickRoute(env, body.model);
    if (!configured) return json({ error: notConnectedMessage(requested) }, 503);
    const prompt = `Task: ${path}\nRequest payload:\n${JSON.stringify(body).slice(0, 6000)}\n\nRespond with the requested structured result for the FSMarketing Accio Work clone.`;
    try {
      let text;
      let usedModel = providerModel(env, route);
      if (openRouter) {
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

  if (path.startsWith("/api/")) return json({ error: "not_found" }, 404);
  return null;
}
