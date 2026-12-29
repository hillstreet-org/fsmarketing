// A2A 1.0.0 JSON-RPC binding core.
// Portable: uses only Web standard Request/Response, so the same handler runs on
// Node 18+ (server.mjs) and Cloudflare Workers (worker.mjs).

export const PROTOCOL_VERSION = "1.0";

export const TASK_STATE = {
  UNSPECIFIED: "TASK_STATE_UNSPECIFIED",
  SUBMITTED: "TASK_STATE_SUBMITTED",
  WORKING: "TASK_STATE_WORKING",
  INPUT_REQUIRED: "TASK_STATE_INPUT_REQUIRED",
  AUTH_REQUIRED: "TASK_STATE_AUTH_REQUIRED",
  COMPLETED: "TASK_STATE_COMPLETED",
  FAILED: "TASK_STATE_FAILED",
  CANCELED: "TASK_STATE_CANCELED",
  REJECTED: "TASK_STATE_REJECTED",
};

export const TERMINAL_STATES = new Set([
  TASK_STATE.COMPLETED,
  TASK_STATE.FAILED,
  TASK_STATE.CANCELED,
  TASK_STATE.REJECTED,
]);

export const ERROR_CODES = {
  PARSE: -32700,
  INVALID_REQUEST: -32600,
  METHOD_NOT_FOUND: -32601,
  INVALID_PARAMS: -32602,
  INTERNAL: -32603,
  TASK_NOT_FOUND: -32001,
  TASK_NOT_CANCELABLE: -32002,
  PUSH_NOT_SUPPORTED: -32003,
  UNSUPPORTED_OPERATION: -32004,
  CONTENT_TYPE_NOT_SUPPORTED: -32005,
  INVALID_AGENT_RESPONSE: -32006,
  EXTENDED_CARD_NOT_CONFIGURED: -32007,
};

const REQUIRED_CARD_FIELDS = [
  "name",
  "description",
  "version",
  "supportedInterfaces",
  "capabilities",
  "defaultInputModes",
  "defaultOutputModes",
  "skills",
];

export function validateAgentCard(card) {
  const errors = [];
  if (!card || typeof card !== "object" || Array.isArray(card)) {
    return { ok: false, errors: ["card must be a JSON object"] };
  }
  for (const field of REQUIRED_CARD_FIELDS) {
    if (!(field in card)) errors.push(`missing required field: ${field}`);
  }
  for (const field of ["name", "description", "version"]) {
    if (field in card && (typeof card[field] !== "string" || !card[field].trim())) {
      errors.push(`${field} must be a non-empty string`);
    }
  }
  if (!Array.isArray(card.supportedInterfaces) || card.supportedInterfaces.length === 0) {
    errors.push("supportedInterfaces must be a non-empty array");
  } else {
    card.supportedInterfaces.forEach((iface, index) => {
      if (!iface || typeof iface !== "object") {
        errors.push(`supportedInterfaces[${index}] must be an object`);
        return;
      }
      if (typeof iface.url !== "string" || !iface.url.startsWith("https://")) {
        errors.push(`supportedInterfaces[${index}].url must be an absolute https URL`);
      }
      if (!["JSONRPC", "GRPC", "HTTP+JSON"].includes(iface.protocolBinding)) {
        errors.push(`supportedInterfaces[${index}].protocolBinding is invalid`);
      }
      if (typeof iface.protocolVersion !== "string" || !iface.protocolVersion) {
        errors.push(`supportedInterfaces[${index}].protocolVersion is required`);
      }
    });
  }
  if (!card.capabilities || typeof card.capabilities !== "object") {
    errors.push("capabilities must be an object");
  }
  for (const field of ["defaultInputModes", "defaultOutputModes"]) {
    if (field in card && (!Array.isArray(card[field]) || card[field].length === 0)) {
      errors.push(`${field} must be a non-empty array`);
    }
  }
  if (!Array.isArray(card.skills) || card.skills.length === 0) {
    errors.push("skills must be a non-empty array");
  } else {
    const ids = new Set();
    card.skills.forEach((skill, index) => {
      if (!skill || typeof skill !== "object") {
        errors.push(`skills[${index}] must be an object`);
        return;
      }
      for (const field of ["id", "name", "description"]) {
        if (typeof skill[field] !== "string" || !skill[field].trim()) {
          errors.push(`skills[${index}].${field} must be a non-empty string`);
        }
      }
      if (!Array.isArray(skill.tags) || skill.tags.length === 0) {
        errors.push(`skills[${index}].tags must be a non-empty array`);
      }
      if (skill.id) {
        if (ids.has(skill.id)) errors.push(`duplicate skill id: ${skill.id}`);
        ids.add(skill.id);
      }
    });
  }
  return { ok: errors.length === 0, errors };
}

export function createMemoryStore(seed = []) {
  const tasks = new Map(seed.map((task) => [task.id, task]));
  return {
    async get(id) {
      return tasks.get(id) || null;
    },
    async put(task) {
      tasks.set(task.id, task);
      return task;
    },
    async list({ contextId, status, pageSize = 50, pageToken } = {}) {
      let items = [...tasks.values()];
      if (contextId) items = items.filter((task) => task.contextId === contextId);
      if (status) items = items.filter((task) => task.status?.state === status);
      items.sort((a, b) => String(a.metadata?.createdAt || "").localeCompare(String(b.metadata?.createdAt || "")));
      const offset = Number.parseInt(pageToken || "0", 10) || 0;
      const page = items.slice(offset, offset + pageSize);
      const next = offset + page.length < items.length ? String(offset + page.length) : undefined;
      return { tasks: page, nextPageToken: next };
    },
  };
}

function jsonResponse(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

function rpcError(id, code, message, data) {
  const error = { code, message };
  if (data) error.data = data;
  return { jsonrpc: "2.0", id: id ?? null, error };
}

function rpcResult(id, result) {
  return { jsonrpc: "2.0", id, result };
}

function agentMessage(contextId, text, extra = {}) {
  return {
    messageId: crypto.randomUUID(),
    role: "ROLE_AGENT",
    contextId,
    parts: [{ text }],
    ...extra,
  };
}

function userMessageFrom(params, contextId) {
  const message = params?.message;
  if (!message || typeof message !== "object") return null;
  if (!Array.isArray(message.parts) || message.parts.length === 0) return null;
  if (!message.messageId) return null;
  return {
    messageId: message.messageId,
    role: message.role || "ROLE_USER",
    contextId,
    parts: message.parts,
    ...(message.metadata ? { metadata: message.metadata } : {}),
  };
}

function partsToText(parts) {
  return parts
    .map((part) => (typeof part?.text === "string" ? part.text : part?.data ? JSON.stringify(part.data) : ""))
    .filter(Boolean)
    .join("\n");
}

function partsToData(parts) {
  for (const part of parts) {
    if (part && typeof part.data === "object" && part.data !== null && !Array.isArray(part.data)) {
      return part.data;
    }
  }
  return null;
}

function resolveSkill(card, params, message) {
  const explicit =
    params?.metadata?.skillId ||
    message?.metadata?.skillId ||
    partsToData(message.parts)?.skillId ||
    null;
  const skills = card.skills || [];
  if (explicit) {
    return skills.find((skill) => skill.id === explicit) || null;
  }
  const text = partsToText(message.parts).toLowerCase();
  if (!text) return null;
  for (const skill of skills) {
    if (text.includes(skill.id.toLowerCase())) return skill;
    if (text.includes(skill.id.replace(/_/g, " ").toLowerCase())) return skill;
  }
  return null;
}

export function createA2AHandler({ card, store, execute, authToken, now = () => new Date().toISOString(), pushStore = null, onEvent = null, pushSender = null }) {
  const memPush = new Map();
  async function pushSet(taskId, cfg) {
    if (pushStore?.put) await pushStore.put(taskId, cfg);
    else memPush.set(taskId, cfg);
  }
  async function pushGet(taskId) {
    if (pushStore?.get) return pushStore.get(taskId);
    return memPush.get(taskId) || null;
  }
  async function pushDel(taskId) {
    if (pushStore?.delete) await pushStore.delete(taskId);
    else memPush.delete(taskId);
  }
  async function sendPush(task) {
    try {
      const cfg = await pushGet(task.id);
      if (!cfg?.url) return;
      const headers = { "content-type": "application/json", "x-a2a-notification": "task-status" };
      if (cfg.token) headers.authorization = `Bearer ${cfg.token}`;
      const payload = {
        taskId: task.id,
        contextId: task.contextId,
        state: task.status.state,
        status: task.status,
        artifacts: task.artifacts || [],
        timestamp: now(),
      };
      // A host may supply its own sender (e.g. to queue retries and dead-letter
      // failures). Without one the notification is a single best-effort POST.
      if (pushSender) {
        const outcome = (await pushSender({ taskId: task.id, url: cfg.url, token: cfg.token || null, payload })) || {};
        if (outcome.queued) {
          task.metadata = { ...(task.metadata || {}), pushQueuedAt: now(), pushAttempts: outcome.attempts ?? 1 };
          await store.put(task);
          onEvent?.({ type: "push_queued", taskId: task.id, url: cfg.url, attempts: outcome.attempts ?? 1, status: outcome.status ?? null });
          return;
        }
        task.metadata = { ...(task.metadata || {}), pushDeliveredAt: now(), pushStatus: outcome.status ?? null };
        await store.put(task);
        onEvent?.({ type: "push", taskId: task.id, url: cfg.url, status: outcome.status ?? null });
        return;
      }
      const response = await fetch(cfg.url, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
      });
      task.metadata = { ...(task.metadata || {}), pushDeliveredAt: now(), pushStatus: response.status };
      await store.put(task);
      onEvent?.({ type: "push", taskId: task.id, url: cfg.url, status: response.status });
    } catch (error) {
      onEvent?.({ type: "push_failed", taskId: task.id, error: String(error?.message || error) });
    }
  }
  const abortControllers = new Map();
  const listeners = new Map();

  function subscribe(taskId, fn) {
    if (!listeners.has(taskId)) listeners.set(taskId, new Set());
    listeners.get(taskId).add(fn);
    return () => listeners.get(taskId)?.delete(fn);
  }

  function emit(taskId, event) {
    for (const fn of listeners.get(taskId) || []) {
      try {
        fn(event);
      } catch {
        // listener errors must not break task execution
      }
    }
  }

  async function transition(task, state, messageText) {
    task.status = {
      state,
      timestamp: now(),
      ...(messageText ? { message: agentMessage(task.contextId, messageText, { taskId: task.id }) } : {}),
    };
    task.metadata = { ...(task.metadata || {}), updatedAt: now() };
    await store.put(task);
    emit(task.id, { type: "status", status: task.status });
    if (TERMINAL_STATES.has(state)) await sendPush(task);
    return task;
  }

  async function runTask(task, skill, input, message) {
    const controller = new AbortController();
    abortControllers.set(task.id, controller);
    try {
      await transition(task, TASK_STATE.WORKING, `Executing skill ${skill.id}`);
      if (controller.signal.aborted) {
        await transition(task, TASK_STATE.CANCELED, "Canceled before execution");
        return task;
      }
      const outcome = await execute({ skillId: skill.id, input, task, message, signal: controller.signal });
      if (controller.signal.aborted || outcome?.canceled) {
        await transition(task, TASK_STATE.CANCELED, "Canceled during execution");
        return task;
      }
      if (outcome?.ok === false) {
        const artifact = {
          artifactId: crypto.randomUUID(),
          name: `${skill.id}-error`,
          description: outcome.error || "Skill execution failed",
          parts: [{ data: { error: outcome.error || "skill_failed", detail: outcome.detail ?? null }, mediaType: "application/json" }],
        };
        task.artifacts = [...(task.artifacts || []), artifact];
        emit(task.id, { type: "artifact", artifact });
        await transition(task, TASK_STATE.FAILED, outcome.error || "Skill execution failed");
        return task;
      }
      const artifact = {
        artifactId: crypto.randomUUID(),
        name: `${skill.id}-result`,
        description: `Result of ${skill.name}`,
        parts: [{ data: outcome.data ?? {}, mediaType: "application/json" }],
      };
      task.artifacts = [...(task.artifacts || []), artifact];
      emit(task.id, { type: "artifact", artifact });
      await transition(task, TASK_STATE.COMPLETED, "Task completed");
      return task;
    } catch (error) {
      const artifact = {
        artifactId: crypto.randomUUID(),
        name: `${skill.id}-error`,
        description: "Skill execution threw",
        parts: [{ data: { error: "execution_error", detail: String(error?.message || error) }, mediaType: "application/json" }],
      };
      task.artifacts = [...(task.artifacts || []), artifact];
      await transition(task, TASK_STATE.FAILED, String(error?.message || error));
      return task;
    } finally {
      abortControllers.delete(task.id);
      emit(task.id, { type: "done" });
    }
  }

  function waitForTerminal(task, timeoutMs = 30000) {
    if (TERMINAL_STATES.has(task.status?.state)) return Promise.resolve(task);
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        unsubscribe();
        resolve(task);
      }, timeoutMs);
      const unsubscribe = subscribe(task.id, (event) => {
        if (event.type === "status" && TERMINAL_STATES.has(event.status.state)) {
          clearTimeout(timer);
          unsubscribe();
          resolve(task);
        }
        if (event.type === "done") {
          clearTimeout(timer);
          unsubscribe();
          resolve(task);
        }
      });
    });
  }

  function sseResponse(id, taskId, initial) {
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        let closed = false;
        const send = (payload) => {
          if (closed) return;
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
        };
        const close = () => {
          if (closed) return;
          closed = true;
          try {
            controller.close();
          } catch {
            // already closed
          }
        };
        let contextId = initial?.contextId;
        // Subscribe first, then replay the snapshot, so no transition is missed.
        const unsubscribe = subscribe(taskId, (event) => {
          if (event.type === "status") {
            send(rpcResult(id, {
              statusUpdate: { taskId, contextId, status: event.status },
            }));
            if (TERMINAL_STATES.has(event.status.state)) {
              unsubscribe();
              close();
            }
          } else if (event.type === "artifact") {
            send(rpcResult(id, {
              artifactUpdate: { taskId, contextId, artifact: event.artifact, lastChunk: true },
            }));
          } else if (event.type === "done") {
            unsubscribe();
            close();
          }
        });
        const snapshot = await store.get(taskId);
        if (initial?.status) {
          send(rpcResult(id, {
            statusUpdate: { taskId, contextId, status: initial.status },
          }));
        }
        if (snapshot) {
          contextId = snapshot.contextId;
          if (!initial?.status || snapshot.status?.state !== initial.status?.state) {
            send(rpcResult(id, {
              statusUpdate: { taskId, contextId, status: snapshot.status },
            }));
          }
          for (const artifact of snapshot.artifacts || []) {
            send(rpcResult(id, {
              artifactUpdate: { taskId, contextId, artifact, lastChunk: true },
            }));
          }
          if (TERMINAL_STATES.has(snapshot.status?.state)) {
            unsubscribe();
            close();
          }
        }
      },
    });
    return new Response(stream, {
      status: 200,
      headers: {
        "content-type": "text/event-stream",
        "cache-control": "no-cache",
        connection: "keep-alive",
      },
    });
  }

  async function dispatch(request) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";

    if (request.method === "GET" && (path === "/.well-known/agent-card.json" || path === "/.well-known/agent.json")) {
      return jsonResponse(card);
    }
    if (request.method === "GET" && path === "/health") {
      return jsonResponse({ status: "ok", service: "fsmarketing-a2a", protocolVersion: PROTOCOL_VERSION });
    }
    if (path !== "/a2a") {
      return jsonResponse({ error: "not_found", path }, 404);
    }
    if (request.method !== "POST") {
      return jsonResponse({ error: "method_not_allowed" }, 405, { allow: "POST" });
    }
    if (authToken) {
      const header = request.headers.get("authorization") || "";
      const supplied = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
      if (supplied !== authToken) {
        return jsonResponse(
          { error: "unauthorized", message: "Missing or invalid bearer token" },
          401,
          { "www-authenticate": 'Bearer realm="fsmarketing-a2a"' },
        );
      }
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return jsonResponse(rpcError(null, ERROR_CODES.PARSE, "Invalid JSON payload"), 400);
    }
    if (!body || typeof body !== "object" || body.jsonrpc !== "2.0" || typeof body.method !== "string") {
      return jsonResponse(rpcError(body?.id ?? null, ERROR_CODES.INVALID_REQUEST, "Request payload validation error"), 400);
    }
    const { id, method, params } = body;

    if (method === "SendMessage" || method === "SendStreamingMessage") {
      const message = userMessageFrom(params, params?.message?.contextId || crypto.randomUUID());
      if (!message) {
        return jsonResponse(rpcError(id, ERROR_CODES.INVALID_PARAMS, "Invalid parameters: message with messageId and parts is required"), 400);
      }
      const skill = resolveSkill(card, params, message);
      if (!skill) {
        const text = `Unknown skill. Available skills: ${card.skills.map((s) => s.id).join(", ")}`;
        if (method === "SendStreamingMessage") {
          const encoder = new TextEncoder();
          const stream = new ReadableStream({
            start(controller) {
              controller.enqueue(encoder.encode(`data: ${JSON.stringify(rpcResult(id, { message: agentMessage(message.contextId, text) }))}\n\n`));
              controller.close();
            },
          });
          return new Response(stream, { status: 200, headers: { "content-type": "text/event-stream" } });
        }
        return jsonResponse(rpcResult(id, { message: agentMessage(message.contextId, text) }));
      }

      const idempotencyKey = params?.metadata?.idempotencyKey || message.metadata?.idempotencyKey || null;
      if (idempotencyKey) {
        const existing = await store.list({ pageSize: 200 });
        const match = existing.tasks.find((task) => task.metadata?.idempotencyKey === idempotencyKey);
        if (match) return jsonResponse(rpcResult(id, { task: match }));
      }

      const task = {
        id: crypto.randomUUID(),
        contextId: message.contextId,
        status: { state: TASK_STATE.SUBMITTED, timestamp: now() },
        history: [message],
        artifacts: [],
        metadata: {
          skillId: skill.id,
          idempotencyKey,
          createdAt: now(),
          updatedAt: now(),
        },
      };
      const pushCfg = params?.configuration?.pushNotificationConfig || params?.pushNotificationConfig || null;
      if (pushCfg?.url) {
        await pushSet(task.id, pushCfg);
        task.metadata.pushNotification = { url: pushCfg.url, configuredAt: now() };
      }
      await store.put(task);
      emit(task.id, { type: "status", status: task.status });

      const input = partsToData(message.parts)?.input || params?.metadata?.input || {};

      if (method === "SendStreamingMessage") {
        // Subscribe and snapshot before execution starts so SUBMITTED is not missed.
        const response = sseResponse(id, task.id, { contextId: task.contextId, status: task.status });
        runTask(task, skill, input, message).catch(() => {});
        return response;
      }
      const run = runTask(task, skill, input, message);
      if (params?.configuration?.returnImmediately) {
        run.catch(() => {});
        return jsonResponse(rpcResult(id, { task }));
      }
      await run;
      return jsonResponse(rpcResult(id, { task }));
    }

    if (method === "GetTask") {
      const taskId = params?.id;
      if (!taskId) return jsonResponse(rpcError(id, ERROR_CODES.INVALID_PARAMS, "Invalid parameters: id is required"), 400);
      const task = await store.get(taskId);
      if (!task) return jsonResponse(rpcError(id, ERROR_CODES.TASK_NOT_FOUND, "Task not found"), 404);
      const copy = { ...task };
      if (typeof params?.historyLength === "number" && Array.isArray(task.history)) {
        copy.history = task.history.slice(-params.historyLength);
      }
      return jsonResponse(rpcResult(id, { task: copy }));
    }

    if (method === "ListTasks") {
      const result = await store.list({
        contextId: params?.contextId,
        status: params?.status,
        pageSize: Math.min(Number(params?.pageSize) || 50, 200),
        pageToken: params?.pageToken,
      });
      return jsonResponse(rpcResult(id, result));
    }

    if (method === "CancelTask") {
      const task = await store.get(params?.id);
      if (!task) return jsonResponse(rpcError(id, ERROR_CODES.TASK_NOT_FOUND, "Task not found"), 404);
      if (TERMINAL_STATES.has(task.status?.state)) {
        return jsonResponse(rpcError(id, ERROR_CODES.TASK_NOT_CANCELABLE, "Task is already in a terminal state"), 400);
      }
      abortControllers.get(task.id)?.abort();
      await transition(task, TASK_STATE.CANCELED, "Canceled by client");
      return jsonResponse(rpcResult(id, { task }));
    }

    if (method === "SubscribeToTask") {
      const task = await store.get(params?.id);
      if (!task) return jsonResponse(rpcError(id, ERROR_CODES.TASK_NOT_FOUND, "Task not found"), 404);
      if (TERMINAL_STATES.has(task.status?.state)) {
        return jsonResponse(rpcError(id, ERROR_CODES.UNSUPPORTED_OPERATION, "Task is already terminal"), 400);
      }
      return sseResponse(id, task.id, { contextId: task.contextId, status: task.status });
    }

    if (method === "GetExtendedAgentCard") {
      if (!card.capabilities?.extendedAgentCard) {
        return jsonResponse(rpcError(id, ERROR_CODES.EXTENDED_CARD_NOT_CONFIGURED, "Extended agent card is not configured"), 400);
      }
      return jsonResponse(rpcResult(id, { card }));
    }

    if (/PushNotificationConfig/i.test(method)) {
      if (!card.capabilities?.pushNotifications) {
        return jsonResponse(rpcError(id, ERROR_CODES.PUSH_NOT_SUPPORTED, "Push notifications are not supported"), 400);
      }
      const taskId = params?.taskId || params?.id || null;
      const cfgIn = params?.pushNotificationConfig || params?.config || null;
      if (!taskId) return jsonResponse(rpcError(id, ERROR_CODES.INVALID_PARAMS, "Invalid parameters: taskId is required"), 400);
      if (/delete/i.test(method)) {
        await pushDel(taskId);
        return jsonResponse(rpcResult(id, {}));
      }
      if (/get/i.test(method)) {
        const cfg = await pushGet(taskId);
        if (!cfg) return jsonResponse(rpcError(id, ERROR_CODES.TASK_NOT_FOUND, "Push notification config not found"), 404);
        return jsonResponse(rpcResult(id, { pushNotificationConfig: cfg }));
      }
      if (/set/i.test(method)) {
        const url = cfgIn?.url || cfgIn?.endpoint || null;
        if (!url || !/^https?:\/\//.test(url)) {
          return jsonResponse(rpcError(id, ERROR_CODES.INVALID_PARAMS, "Invalid parameters: pushNotificationConfig.url must be an http(s) URL"), 400);
        }
        const saved = { url, token: cfgIn?.token || null, authentication: cfgIn?.authentication || null, createdAt: now() };
        await pushSet(taskId, saved);
        return jsonResponse(rpcResult(id, { pushNotificationConfig: saved }));
      }
      return jsonResponse(rpcError(id, ERROR_CODES.UNSUPPORTED_OPERATION, "Unsupported push notification operation"), 400);
    }

    return jsonResponse(rpcError(id, ERROR_CODES.METHOD_NOT_FOUND, `Method not found: ${method}`), 404);
  }

  return async function handle(request) {
    try {
      const response = await dispatch(request);
      onEvent?.({ type: "response", path: new URL(request.url).pathname, status: response.status });
      return response;
    } catch (error) {
      return jsonResponse(rpcError(null, ERROR_CODES.INTERNAL, "Internal error", [{ "@type": "type.googleapis.com/google.rpc.ErrorInfo", reason: "INTERNAL", metadata: { detail: String(error?.message || error) } }]), 500);
    }
  };
}
