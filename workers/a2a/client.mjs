// A2A orchestrator client: discover the card, validate it, match a skill,
// delegate a task, track it to a terminal state, and extract artifacts.
import { validateAgentCard, TERMINAL_STATES } from "./lib/a2a-core.mjs";

class RpcError extends Error {
  constructor(error) {
    super(error?.message || "A2A error");
    this.code = error?.code;
    this.data = error?.data;
  }
}

export function createA2AClient({ baseUrl, rpcUrl, cardUrl, token = null, fetchImpl = fetch } = {}) {
  const root = baseUrl?.replace(/\/+$/, "") || "";
  const rpcEndpoint = rpcUrl || `${root}/a2a`;
  const cardEndpoint = cardUrl || `${root}/.well-known/agent-card.json`;
  let cachedCard = null;

  function headers() {
    return {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    };
  }

  async function getAgentCard({ refresh = false } = {}) {
    if (cachedCard && !refresh) return cachedCard;
    const response = await fetchImpl(cardEndpoint);
    if (!response.ok) throw new Error(`AgentCard request failed: HTTP ${response.status}`);
    cachedCard = await response.json();
    return cachedCard;
  }

  async function rpc(method, params, { id = 1, raw = false } = {}) {
    const response = await fetchImpl(rpcEndpoint, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
    });
    const contentType = response.headers.get("content-type") || "";
    if (contentType.includes("text/event-stream")) {
      return { sse: response };
    }
    const payload = await response.json().catch(() => null);
    if (!payload) throw new Error(`Empty response (HTTP ${response.status})`);
    if (payload.error) throw new RpcError(payload.error);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return raw ? payload : payload.result;
  }

  function findSkill(card, query) {
    if (!query) return null;
    const q = query.toLowerCase();
    return (
      card.skills.find((skill) => skill.id.toLowerCase() === q) ||
      card.skills.find((skill) => skill.id.toLowerCase().includes(q)) ||
      card.skills.find((skill) => skill.tags?.some((tag) => tag.toLowerCase() === q)) ||
      null
    );
  }

  function buildMessage({ skillId, input = {}, text, contextId, messageId, idempotencyKey }) {
    return {
      messageId: messageId || crypto.randomUUID(),
      role: "ROLE_USER",
      ...(contextId ? { contextId } : {}),
      ...(idempotencyKey ? { metadata: { idempotencyKey } } : {}),
      parts: [{ data: { skillId, input }, mediaType: "application/json" }, ...(text ? [{ text, mediaType: "text/plain" }] : [])],
    };
  }

  async function sendMessage({ skillId, input = {}, text, contextId, returnImmediately = false, idempotencyKey, historyLength } = {}) {
    const message = buildMessage({ skillId, input, text, contextId, idempotencyKey });
    const result = await rpc("SendMessage", {
      message,
      configuration: { returnImmediately, acceptedOutputModes: ["application/json", "text/plain"], ...(historyLength !== undefined ? { historyLength } : {}) },
      metadata: { skillId, ...(idempotencyKey ? { idempotencyKey } : {}) },
    });
    return result;
  }

  async function getTask(id, historyLength) {
    const result = await rpc("GetTask", { id, ...(historyLength !== undefined ? { historyLength } : {}) });
    return result.task;
  }

  async function listTasks(params = {}) {
    return rpc("ListTasks", params);
  }

  async function cancelTask(id) {
    const result = await rpc("CancelTask", { id });
    return result.task;
  }

  async function streamMessage({ skillId, input = {}, text, contextId, idempotencyKey } = {}) {
    const message = buildMessage({ skillId, input, text, contextId, idempotencyKey });
    const response = await fetchImpl(rpcEndpoint, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "SendStreamingMessage",
        params: { message, configuration: { acceptedOutputModes: ["application/json", "text/plain"] }, metadata: { skillId } },
      }),
    });
    if (!response.ok) throw new Error(`Stream request failed: HTTP ${response.status}`);
    const textBody = await response.text();
    const events = [];
    for (const block of textBody.split("\n\n")) {
      const line = block.split("\n").find((entry) => entry.startsWith("data:"));
      if (!line) continue;
      try {
        events.push(JSON.parse(line.slice(5).trim()));
      } catch {
        // ignore malformed event
      }
    }
    return events;
  }

  async function delegate({ skillId, input = {}, contextId, pollIntervalMs = 100, timeoutMs = 20000, idempotencyKey } = {}) {
    const first = await sendMessage({ skillId, input, contextId, idempotencyKey });
    if (!first.task) return { message: first.message, task: null, artifacts: [] };
    let task = first.task;
    const startedAt = Date.now();
    while (!TERMINAL_STATES.has(task.status?.state)) {
      if (Date.now() - startedAt > timeoutMs) break;
      await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
      task = await getTask(task.id);
    }
    return { task, artifacts: extractArtifacts(task), state: task.status?.state };
  }

  return { getAgentCard, validateAgentCard, findSkill, rpc, sendMessage, getTask, listTasks, cancelTask, streamMessage, delegate, extractArtifacts };
}

export function extractArtifacts(task) {
  const artifacts = task?.artifacts || [];
  const data = [];
  for (const artifact of artifacts) {
    for (const part of artifact.parts || []) {
      if (part.data !== undefined) data.push(part.data);
      else if (part.text !== undefined) data.push({ text: part.text });
    }
  }
  return { raw: artifacts, data };
}

export { RpcError };
