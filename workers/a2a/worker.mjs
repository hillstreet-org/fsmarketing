// Cloudflare Worker adapter for the FS Marketing A2A endpoint.
//
// Routes (attached to mcp.fsmarketing.pro):
//   GET  /.well-known/agent-card.json  public AgentCard
//   GET  /health                       liveness
//   POST /a2a                          JSON-RPC (A2A 1.0.0) and SSE
//   GET  /a2a/audit                    last audit entries (bearer protected)
//   POST /a2a/cycle                    run one autopilot cycle now (bearer protected)
//
// Bindings:
//   A2A_TASKS            KV namespace (tasks, push configs, audit, mission state)
//   API                  service binding -> fsmarketing-api
//   FSM_INTERNAL_TOKEN   secret shared with fsmarketing-api (/api/mcp/rpc)
//   A2A_TOKEN            secret, bearer token required from A2A callers
//   ALERT_WEBHOOK_URL    optional var: escalation webhook (Composio/Slack)
//   A2A_RATE_LIMIT       optional var: requests per IP per minute (default 120)
//
// Triggers: cron every 15 minutes runs scheduled() -> runAutopilotCycle().
import { card, plan, seedState } from "./lib/config.mjs";
import { createA2AHandler, TASK_STATE } from "./lib/a2a-core.mjs";
import { createMcpExecutor } from "./lib/skills.mjs";

const RPC_URL = "https://app.fsmarketing.pro/api/mcp/rpc";
const AUDIT_TTL = 60 * 60 * 24 * 30;

function createKvStore(kv) {
  return {
    async get(id) {
      const raw = await kv.get(`task:${id}`);
      return raw ? JSON.parse(raw) : null;
    },
    async put(task) {
      await kv.put(`task:${task.id}`, JSON.stringify(task));
      return task;
    },
    async list({ contextId, status, pageSize = 50, pageToken } = {}) {
      const listed = await kv.list({ prefix: "task:", cursor: pageToken, limit: 200 });
      const tasks = [];
      for (const key of listed.keys) {
        const raw = await kv.get(key.name);
        if (!raw) continue;
        const task = JSON.parse(raw);
        if (contextId && task.contextId !== contextId) continue;
        if (status && task.status?.state !== status) continue;
        tasks.push(task);
      }
      tasks.sort((a, b) => String(a.metadata?.createdAt || "").localeCompare(String(b.metadata?.createdAt || "")));
      const page = tasks.slice(0, pageSize);
      return { tasks: page, nextPageToken: listed.list_complete ? undefined : listed.cursor };
    },
  };
}

function createKvPushStore(kv) {
  return {
    async get(taskId) {
      const raw = await kv.get(`push:${taskId}`);
      return raw ? JSON.parse(raw) : null;
    },
    async put(taskId, cfg) {
      await kv.put(`push:${taskId}`, JSON.stringify(cfg));
      return cfg;
    },
    async delete(taskId) {
      await kv.delete(`push:${taskId}`);
    },
  };
}

async function audit(kv, entry) {
  const key = `audit:${String(Date.now()).padStart(14, "0")}:${crypto.randomUUID().slice(0, 8)}`;
  await kv.put(key, JSON.stringify({ at: new Date().toISOString(), ...entry }), { expirationTtl: AUDIT_TTL });
}

async function listAudit(kv, limit = 50, { taskId = null } = {}) {
  const listed = await kv.list({ prefix: "audit:", limit: 1000 });
  const keys = listed.keys.slice(-(taskId ? 1000 : limit)).reverse();
  const out = [];
  for (const key of keys) {
    const raw = await kv.get(key.name);
    if (!raw) continue;
    const entry = JSON.parse(raw);
    if (taskId && entry.taskId !== taskId) continue;
    out.push(entry);
    if (out.length >= limit) break;
  }
  return out;
}

async function raiseAlert(env, kind, detail) {
  const record = { kind, detail, at: new Date().toISOString() };
  try {
    await env.A2A_TASKS.put(`alert:${Date.now()}:${crypto.randomUUID().slice(0, 6)}`, JSON.stringify(record), {
      expirationTtl: 60 * 60 * 24 * 14,
    });
    if (env.ALERT_WEBHOOK_URL) {
      const target = new URL(env.ALERT_WEBHOOK_URL);
      const init = {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(env.FSM_INTERNAL_TOKEN ? { "x-fsm-internal": env.FSM_INTERNAL_TOKEN } : {}),
        },
        body: JSON.stringify({ text: `[FSMarketing A2A] ${kind}`, ...record }),
      };
      // Same-zone URLs go through the service binding (public fetches can 522).
      if (env.API && target.hostname === "app.fsmarketing.pro") {
        await env.API.fetch(new Request(target.toString(), init));
      } else {
        await fetch(target.toString(), init);
      }
    }
  } catch (error) {
    await audit(env.A2A_TASKS, { type: "alert_failed", kind, error: String(error?.message || error) });
  }
}

async function checkRateLimit(env, request) {
  const limit = Number(env.A2A_RATE_LIMIT || 120);
  const ip = request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "anon";
  const window = Math.floor(Date.now() / 60000);
  // Single-tenant endpoint: key by a hash of the caller token when present so
  // the limit holds no matter which egress IP the caller uses.
  let subject = ip;
  const auth = request.headers.get("authorization") || "";
  if (auth) {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(auth));
    subject = "tok:" + [...new Uint8Array(digest)].slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  const key = `${subject}:${window}`;
  // D1 gives an atomic counter; KV is only a best-effort fallback.
  if (env.DB) {
    const row = await env.DB.prepare(
      "INSERT INTO a2a_rate_limits (key, count, window) VALUES (?, 1, ?) ON CONFLICT(key) DO UPDATE SET count = count + 1 RETURNING count"
    ).bind(key, window).first();
    const count = Number(row?.count || 1);
    if (count > limit) return { allowed: false, limit, remaining: 0 };
    return { allowed: true, limit, remaining: limit - count };
  }
  const raw = await env.A2A_TASKS.get(`rl:${key}`);
  const count = raw ? Number(raw) : 0;
  if (count >= limit) return { allowed: false, limit, remaining: 0 };
  await env.A2A_TASKS.put(`rl:${key}`, String(count + 1), { expirationTtl: 120 });
  return { allowed: true, limit, remaining: limit - count - 1 };
}

function createHandler(env) {
  const execute = createMcpExecutor({
    gatewayUrl: RPC_URL,
    token: null,
    extraHeaders: env.FSM_INTERNAL_TOKEN ? { "x-fsm-internal": env.FSM_INTERNAL_TOKEN } : {},
    fetchImpl: (url, init) => {
      const target = new URL(url);
      return env.API ? env.API.fetch(new Request(target.toString(), init)) : fetch(url, init);
    },
  });
  return createA2AHandler({
    card,
    store: createKvStore(env.A2A_TASKS),
    execute,
    authToken: env.A2A_TOKEN || null,
    pushStore: createKvPushStore(env.A2A_TASKS),
    onEvent: (event) => {
      if (event.type === "push" || event.type === "push_failed") {
        audit(env.A2A_TASKS, { type: event.type, taskId: event.taskId, status: event.status || null, error: event.error || null }).catch(() => {});
      }
    },
  });
}

function getPath(object, path) {
  return String(path)
    .split(".")
    .reduce((acc, key) => (acc == null ? undefined : acc[key]), object);
}

function checkExpectation(data, expect) {
  if (!expect) return true;
  const value = getPath(data, expect.path);
  if (expect.equals !== undefined) return value === expect.equals;
  if (expect.type === "array") return Array.isArray(value);
  if (expect.type === "number") return typeof value === "number";
  if (expect.type === "string") return typeof value === "string";
  if (expect.type === "object") return value !== null && typeof value === "object";
  return value !== undefined;
}

/**
 * One autopilot cycle, run in-process against the same A2A handler the HTTP
 * endpoint uses. State lives in KV (`mission:state`) so cycles survive isolate
 * restarts; each step is idempotent through its idempotency key.
 */

/**
 * Live A2A smoke test: one SendMessage(health_check) through the same handler
 * the public endpoint uses (which traverses API -> MCP backend). Runs at the
 * start of every autopilot cycle so drift is detected even when the mission is
 * already complete; a failure raises an escalation alert.
 */
export async function runSmokeTest(env) {
  const handler = createHandler(env);
  const started = Date.now();
  let ok = false;
  let taskId = null;
  let detail = null;
  try {
    const response = await handler(
      new Request("https://mcp.fsmarketing.pro/a2a", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(env.A2A_TOKEN ? { authorization: `Bearer ${env.A2A_TOKEN}` } : {}),
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "SendMessage",
          params: {
            message: { messageId: crypto.randomUUID(), role: "ROLE_USER", parts: [{ data: { skillId: "health_check" } }] },
            metadata: { skillId: "health_check" },
          },
        }),
      })
    );
    const payload = await response.json();
    const task = payload?.result?.task;
    taskId = task?.id || null;
    const data = task?.artifacts?.[0]?.parts?.[0]?.data || {};
    ok = task?.status?.state === TASK_STATE.COMPLETED && data.status === "ok";
    detail = { state: task?.status?.state || null, artifact: data };
  } catch (error) {
    detail = { error: String(error?.message || error) };
  }
  const latencyMs = Date.now() - started;
  const record = { at: new Date().toISOString(), ok, latencyMs, taskId, detail };
  await env.A2A_TASKS.put("smoke:latest", JSON.stringify(record), { expirationTtl: 60 * 60 * 24 * 14 });
  await audit(env.A2A_TASKS, { type: "smoke", ok, latencyMs, taskId });
  if (!ok) await raiseAlert(env, "a2a_smoke_failed", { latencyMs, detail });
  return record;
}

export async function runAutopilotCycle(env, { trigger = "cron" } = {}) {
  const kv = env.A2A_TASKS;
  const stateRaw = await kv.get("mission:state");
  const state = stateRaw ? JSON.parse(stateRaw) : structuredClone(seedState);
  const started = Date.now();

  // Every cycle starts with a live smoke test, including no-op cycles.
  const smoke = await runSmokeTest(env);
  state.smoke = { at: smoke.at, ok: smoke.ok, latencyMs: smoke.latencyMs };
  await kv.put("mission:state", JSON.stringify(state));
  if (!smoke.ok) {
    await audit(kv, { type: "cycle", trigger, result: "smoke_failed", status: state.status });
    return { ok: false, result: "smoke_failed", status: state.status, cycle: state.cycle_count || 0, smoke };
  }

  if (state.status === "done") {
    await audit(kv, { type: "cycle", trigger, result: "no_change", status: "done", smokeOk: smoke.ok, smokeLatencyMs: smoke.latencyMs });
    return { ok: true, result: "no_change", status: state.status, cycle: state.cycle_count || 0, smoke };
  }

  const handler = createHandler(env);
  const runId = state.run_id || `run-${started}`;
  state.run_id = runId;
  state.status = "running";
  state.cycle_count = (state.cycle_count || 0) + 1;
  state.cycle_started_at = new Date().toISOString();
  state.verification = state.verification || [];
  const passed = (criterion) => state.verification.some((r) => r.criterion === criterion && r.outcome === "pass");

  const dispatched = [];
  let failed = false;

  for (const step of plan.steps) {
    if (passed(step.criterion)) continue;
    const stepStarted = Date.now();
    const body = JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "SendMessage",
      params: {
        message: {
          messageId: crypto.randomUUID(),
          role: "ROLE_USER",
          contextId: runId,
          parts: [{ data: { skillId: step.skillId, input: step.input || {} } }],
        },
        metadata: {
          skillId: step.skillId,
          idempotencyKey: `${plan.missionId}:${step.id}`,
          input: step.input || {},
        },
      },
    });
    const request = new Request("https://mcp.fsmarketing.pro/a2a", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(env.A2A_TOKEN ? { authorization: `Bearer ${env.A2A_TOKEN}` } : {}),
      },
      body,
    });
    const response = await handler(request);
    const payload = await response.json();
    const task = payload?.result?.task;
    const stateName = task?.status?.state || "TASK_STATE_UNKNOWN";
    const data = task?.artifacts?.[0]?.parts?.[0]?.data ?? {};
    const ok = stateName === TASK_STATE.COMPLETED && checkExpectation(data, step.expect);

    const record = {
      criterion: step.criterion,
      outcome: ok ? "pass" : "fail",
      method: `A2A SendMessage skill=${step.skillId} task=${task?.id || "none"} state=${stateName} expect=${JSON.stringify(step.expect || {})}`,
      target_version: `agent-card@${card.version}`,
      evidence: `artifact=${JSON.stringify(data).slice(0, 400)} elapsedMs=${Date.now() - stepStarted}`,
    };
    const idx = state.verification.findIndex((entry) => entry.criterion === step.criterion);
    if (idx >= 0) state.verification[idx] = record;
    else state.verification.push(record);

    dispatched.push({ stepId: step.id, criterion: step.criterion, skillId: step.skillId, taskId: task?.id || null, state: stateName, ok });

    await kv.put(
      `journal:${String(Date.now()).padStart(14, "0")}:${step.id}`,
      JSON.stringify({
        timestamp: new Date().toISOString(),
        missionId: plan.missionId,
        runId,
        stepId: step.id,
        work: `Dispatched A2A task ${task?.id || "none"} for skill ${step.skillId} (${step.title}); terminal state ${stateName}.`,
        verification: `${step.criterion} ${ok ? "pass" : "fail"} — ${record.evidence}`,
        outcome: ok ? "progress" : "failed",
      }),
      { expirationTtl: AUDIT_TTL },
    );

    state.last_tool_used = `a2a:SendMessage:${step.skillId}`;
    state.last_run_at = new Date().toISOString();

    if (!ok) {
      state.consecutive_failures = (state.consecutive_failures || 0) + 1;
      state.status = "escalated";
      state.last_result = "failed";
      failed = true;
      await raiseAlert(env, "autopilot_step_failed", { stepId: step.id, criterion: step.criterion, taskId: task?.id || null, state: stateName });
      break;
    }
    state.consecutive_failures = 0;
  }

  if (!failed) {
    const allPassed = state.criteria.length > 0 && state.criteria.every((criterion) => passed(criterion));
    if (allPassed) {
      state.status = "done";
      state.last_result = "goal_verified";
    } else {
      state.status = "idle";
      state.last_result = "progress";
    }
  }

  state.last_run_at = new Date().toISOString();
  await kv.put("mission:state", JSON.stringify(state));
  await audit(kv, { type: "cycle", trigger, result: state.last_result, status: state.status, cycle: state.cycle_count, elapsedMs: Date.now() - started, dispatched });
  return { ok: !failed, result: state.last_result, status: state.status, cycle: state.cycle_count, dispatched, elapsedMs: Date.now() - started };
}


/**
 * Self-scheduling autopilot driver. The account's Workers Free plan allows five
 * cron triggers in total and all five are taken, so the loop is driven by a
 * Durable Object alarm that re-arms itself after each cycle.
 */
export class AutopilotScheduler {
  constructor(state, env) {
    this.state = state;
    this.env = env;
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/arm") {
      const everyMs = Math.max(30000, Number(url.searchParams.get("everyMs") || 15 * 60 * 1000));
      await this.state.storage.put("everyMs", everyMs);
      const next = Date.now() + everyMs;
      await this.state.storage.setAlarm(next);
      return Response.json({ armed: true, everyMs, nextAlarmAt: new Date(next).toISOString() });
    }
    if (url.pathname === "/status") {
      const alarm = await this.state.storage.getAlarm();
      return Response.json({
        alarmAt: alarm ? new Date(alarm).toISOString() : null,
        everyMs: (await this.state.storage.get("everyMs")) || null,
        runs: (await this.state.storage.get("runs")) || 0,
        lastRunAt: (await this.state.storage.get("lastRunAt")) || null,
        lastResult: (await this.state.storage.get("lastResult")) || null,
      });
    }
    return Response.json({ ok: true, name: "fsmarketing-autopilot-scheduler" });
  }

  async alarm() {
    const everyMs = (await this.state.storage.get("everyMs")) || 15 * 60 * 1000;
    let result;
    try {
      result = await runAutopilotCycle(this.env, { trigger: "do-alarm" });
    } catch (error) {
      result = { ok: false, error: String(error?.message || error) };
    }
    await this.state.storage.put("runs", ((await this.state.storage.get("runs")) || 0) + 1);
    await this.state.storage.put("lastRunAt", new Date().toISOString());
    await this.state.storage.put("lastResult", result);
    await this.state.storage.setAlarm(Date.now() + everyMs);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";

    // Rate limit every path except the public health probe.
    if (path !== "/health") {
      const rl = await checkRateLimit(env, request);
      if (!rl.allowed) {
        await audit(env.A2A_TASKS, { type: "rate_limited", path, limit: rl.limit });
        return new Response(JSON.stringify({ error: "rate_limited", limit: rl.limit }), {
          status: 429,
          headers: { "content-type": "application/json", "retry-after": "60" },
        });
      }
    }

    // Loopback receiver: lets a caller point pushNotificationConfig.url here to
    // prove push delivery (and serves as an audit trail of delivered pushes).
    if (path === "/a2a/push-receiver" && request.method === "POST") {
      const payload = await request.json().catch(() => null);
      await env.A2A_TASKS.put(`push:received:${payload?.taskId || "unknown"}:${Date.now()}`, JSON.stringify(payload ?? {}), { expirationTtl: 86400 });
      await audit(env.A2A_TASKS, { type: "push_received", taskId: payload?.taskId || null, state: payload?.state || null });
      return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "content-type": "application/json" } });
    }

    if (path.startsWith("/a2a/scheduler/")) {
      const supplied = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
      if (!env.A2A_TOKEN || supplied !== env.A2A_TOKEN) {
        return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401, headers: { "content-type": "application/json" } });
      }
      if (!env.AUTOPILOT) {
        return new Response(JSON.stringify({ error: "scheduler_not_bound" }), { status: 500, headers: { "content-type": "application/json" } });
      }
      const id = env.AUTOPILOT.idFromName("main");
      const stub = env.AUTOPILOT.get(id);
      const sub = path.slice("/a2a/scheduler".length);
      const target = new URL(`https://autopilot${sub}${url.search}`);
      return stub.fetch(new Request(target.toString(), { method: request.method }));
    }

    if (path === "/a2a/alert-test" && request.method === "POST") {
      const supplied = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
      if (!env.A2A_TOKEN || supplied !== env.A2A_TOKEN) {
        return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401, headers: { "content-type": "application/json" } });
      }
      await raiseAlert(env, "test_alert", { source: "manual", at: new Date().toISOString() });
      return new Response(JSON.stringify({ ok: true, webhookConfigured: Boolean(env.ALERT_WEBHOOK_URL) }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }

    if (path === "/a2a/smoke" && request.method === "GET") {
      const supplied = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
      if (!env.A2A_TOKEN || supplied !== env.A2A_TOKEN) {
        return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401, headers: { "content-type": "application/json" } });
      }
      const latest = await env.A2A_TASKS.get("smoke:latest");
      return new Response(JSON.stringify(latest ? JSON.parse(latest) : { ok: false, detail: { error: "no_smoke_yet" } }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }

    if (path === "/a2a/audit" && request.method === "GET") {
      const supplied = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
      if (!env.A2A_TOKEN || supplied !== env.A2A_TOKEN) {
        return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401, headers: { "content-type": "application/json" } });
      }
      const entries = await listAudit(env.A2A_TASKS, Math.min(Number(url.searchParams.get("limit")) || 50, 200), {
        taskId: url.searchParams.get("taskId") || null,
      });
      return new Response(JSON.stringify({ count: entries.length, entries }, null, 1), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }

    if (path === "/a2a/cycle" && request.method === "POST") {
      const supplied = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
      if (!env.A2A_TOKEN || supplied !== env.A2A_TOKEN) {
        return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401, headers: { "content-type": "application/json" } });
      }
      const result = await runAutopilotCycle(env, { trigger: "manual" });
      return new Response(JSON.stringify(result), { status: result.ok ? 200 : 500, headers: { "content-type": "application/json" } });
    }

    let method = null;
    let bodyText = null;
    if (path === "/a2a" && request.method === "POST") {
      bodyText = await request.text();
      try {
        method = JSON.parse(bodyText)?.method || null;
      } catch {
        method = null;
      }
    }

    const started = Date.now();
    const handler = createHandler(env);
    const forwarded = bodyText === null
      ? request
      : new Request(request.url, { method: request.method, headers: request.headers, body: bodyText });
    const response = await handler(forwarded);

    if (path === "/a2a") {
      // Attach the task id so /a2a/audit?taskId=... returns a per-task trail.
      let taskId = null;
      const contentType = response.headers.get("content-type") || "";
      if (contentType.includes("application/json")) {
        try {
          const payload = await response.clone().json();
          taskId = payload?.result?.task?.id || payload?.result?.taskId || null;
        } catch {
          taskId = null;
        }
      }
      await audit(env.A2A_TASKS, {
        type: "rpc",
        method,
        taskId,
        status: response.status,
        elapsedMs: Date.now() - started,
        ip: request.headers.get("cf-connecting-ip") || null,
      });
    }
    return response;
  },

  async scheduled(event, env) {
    await runAutopilotCycle(env, { trigger: `cron:${event.cron || "schedule"}` });
  },
};
