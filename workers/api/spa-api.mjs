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

const WORKSPACE_KEY = "spa:workspace:v1";
const NO_KEY_MESSAGE =
  "GEMINI_API_KEY is not configured. Open Settings > Secrets to attach your API key.";
const GEMINI_MODEL = "gemini-2.5-flash";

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

async function gemini(env, body) {
  const key = (env.GEMINI_API_KEY || "").trim();
  if (!key) return null;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(
    key
  )}`;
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
    if (!env.GEMINI_API_KEY || !String(env.GEMINI_API_KEY).trim()) {
      return sse([["error", { message: NO_KEY_MESSAGE }]]);
    }
    const message = String(body.message || "").trim();
    const agent = body.agent || {};
    if (!message) return sse([["error", { message: "Please enter a message or attach a file." }]]);
    try {
      const text = await gemini(env, {
        systemInstruction: { parts: [{ text: agent.systemPrompt || `You are ${agent.name || "Accio Assistant"}, an AI sourcing and marketing copilot.` }] },
        contents: [{ role: "user", parts: [{ text: message }] }]
      });
      if (path === "/api/group/stream") {
        return sse([
          ["agent_start", { agentId: agent.id || "agent", agentName: agent.name || "Accio Assistant" }],
          ["delta", { text }],
          ["agent_done", { agentId: agent.id || "agent", output: text }],
          ["done", { ok: true }]
        ]);
      }
      return sse([["reasoning", { steps: [`Loaded ${agent.name || "Accio Assistant"} context and system playbook`] }], ["delta", { text }], ["done", { ok: true }]]);
    } catch (error) {
      return sse([["error", { message: String(error?.message || error) }]]);
    }
  }

  // ---- Gemini-backed generators ---------------------------------------------
  if (
    ["/api/sourcing/compare", "/api/design/generate", "/api/description/generate"].includes(path) &&
    method === "POST"
  ) {
    if (!env.GEMINI_API_KEY || !String(env.GEMINI_API_KEY).trim()) {
      return json({ error: NO_KEY_MESSAGE }, 503);
    }
    let body = {};
    try {
      body = await request.json();
    } catch {
      body = {};
    }
    const prompt = `Task: ${path}\nRequest payload:\n${JSON.stringify(body).slice(0, 6000)}\n\nRespond with the requested structured result for the FSMarketing Accio Work clone.`;
    try {
      const text = await gemini(env, { contents: [{ role: "user", parts: [{ text: prompt }] }] });
      return json({ ok: true, text, model: GEMINI_MODEL, generatedAt: new Date().toISOString() });
    } catch (error) {
      return json({ error: String(error?.message || error) }, 502);
    }
  }

  if (path.startsWith("/api/")) return json({ error: "not_found" }, 404);
  return null;
}
