// Offline proof of the autopilot operational features:
//   push retry ladder + dead-letter, retention sweep, per-cycle mission summary.
// Runs entirely against an in-memory KV, a stub D1 and a stub API binding.
import assert from "node:assert/strict";
import {
  deliverPushWithRetry,
  runPushRetries,
  pruneOldData,
  runAutopilotCycle,
  AutopilotScheduler,
} from "./worker.mjs";
import { seedState } from "./lib/config.mjs";

const TOKEN = "test-token";
const checks = [];
const apiCalls = [];

function check(name, fn) {
  return Promise.resolve()
    .then(fn)
    .then(() => checks.push({ name, ok: true }))
    .catch((error) => checks.push({ name, ok: false, error: String(error?.message || error) }));
}

function createKv() {
  const map = new Map();
  return {
    map,
    async get(key) {
      return map.has(key) ? map.get(key) : null;
    },
    async put(key, value, opts = {}) {
      map.set(key, value);
      return { ...opts };
    },
    async delete(key) {
      map.delete(key);
    },
    async list({ prefix = "", limit = 1000 } = {}) {
      const keys = [...map.keys()].filter((k) => k.startsWith(prefix)).sort().slice(0, limit).map((name) => ({ name }));
      return { keys, list_complete: true };
    },
  };
}

function createDb(rows) {
  return {
    rows,
    prepare(sql) {
      const statement = {
        args: [],
        bind(...args) {
          statement.args = args;
          return statement;
        },
        async run() {
          const before = rows.length;
          const kept = rows.filter((row) => {
            if (sql.includes("a2a_rate_limits")) return !(row.table === "a2a_rate_limits" && row.window < statement.args[0]);
            if (sql.includes("autopilot_alerts")) return !(row.table === "autopilot_alerts" && row.at < statement.args[0]);
            return true;
          });
          rows.length = 0;
          rows.push(...kept);
          return { meta: { changes: before - kept.length } };
        },
      };
      return statement;
    },
  };
}

function createApi() {
  return {
    async fetch(request) {
      const url = new URL(request.url);
      if (url.pathname === "/api/alerts/autopilot") {
        apiCalls.push({ path: url.pathname, body: await request.json() });
        return Response.json({ ok: true });
      }
      const body = await request.json();
      if (body.method === "initialize") {
        return new Response(JSON.stringify({ jsonrpc: "2.0", id: body.id, result: { protocolVersion: "2025-06-18", capabilities: { tools: {} } } }), {
          status: 200,
          headers: { "content-type": "application/json", "mcp-session-id": "stub" },
        });
      }
      if (body.method === "notifications/initialized") return new Response(null, { status: 202 });
      if (body.method === "tools/call") {
        return Response.json({
          jsonrpc: "2.0",
          id: body.id,
          result: { content: [{ type: "text", text: JSON.stringify({ status: "ok", service: "fsmarketing-api", environment: "production" }) }] },
        });
      }
      return Response.json({ jsonrpc: "2.0", id: body.id, result: {} });
    },
  };
}

function makeEnv({ pushStatus = 200 } = {}) {
  const kv = createKv();
  const rows = [];
  const env = {
    A2A_TASKS: kv,
    API: createApi(),
    DB: createDb(rows),
    A2A_TOKEN: TOKEN,
    FSM_INTERNAL_TOKEN: "internal-token",
    ALERT_WEBHOOK_URL: "https://app.fsmarketing.pro/api/alerts/autopilot",
    TEST_FETCH: async (url) => new Response("{}", { status: pushStatus, headers: { "content-type": "application/json" } }),
  };
  return { env, kv, rows };
}

const job = {
  taskId: "task-1",
  url: "https://example.test/push",
  token: "cb-token",
  payload: { taskId: "task-1", state: "TASK_STATE_COMPLETED" },
};

await check("O1 successful push is delivered inline and not queued", async () => {
  const { env, kv } = makeEnv({ pushStatus: 200 });
  const result = await deliverPushWithRetry(env, job);
  assert.equal(result.queued, false);
  assert.equal(result.status, 200);
  const queued = await kv.list({ prefix: "pushq:" });
  assert.equal(queued.keys.length, 0);
});

await check("O2 failed push is queued with a 60s backoff and an audit entry", async () => {
  const { env, kv } = makeEnv({ pushStatus: 500 });
  const now = Date.UTC(2026, 0, 1, 0, 0, 0);
  const result = await deliverPushWithRetry(env, job);
  assert.equal(result.queued, true);
  assert.equal(result.attempts, 1);
  const queued = await kv.list({ prefix: "pushq:" });
  assert.equal(queued.keys.length, 1);
  const stored = JSON.parse(await kv.get(queued.keys[0].name));
  assert.equal(stored.attempts, 1);
  assert.ok(Date.parse(stored.nextAttemptAt) > now);
  const auditKeys = (await kv.list({ prefix: "audit:" })).keys;
  const entries = await Promise.all(auditKeys.map((k) => kv.get(k.name)));
  assert.ok(entries.some((raw) => JSON.parse(raw).type === "push_retry_scheduled"));
});

await check("O3 a due retry that succeeds is removed from the queue", async () => {
  const { env, kv } = makeEnv({ pushStatus: 500 });
  await deliverPushWithRetry(env, job);
  env.TEST_FETCH = async () => new Response("{}", { status: 200, headers: { "content-type": "application/json" } });
  const result = await runPushRetries(env, { now: Date.now() + 120_000 });
  assert.equal(result.processed, 1);
  assert.equal(result.results[0].delivered, true);
  assert.equal((await kv.list({ prefix: "pushq:" })).keys.length, 0);
});

await check("O4 repeated failures walk the backoff ladder then dead-letter with an alert", async () => {
  const { env, kv } = makeEnv({ pushStatus: 503 });
  await deliverPushWithRetry(env, job);
  let now = Date.now();
  const delays = [];
  for (let i = 0; i < 3; i += 1) {
    const queued = (await kv.list({ prefix: "pushq:" })).keys;
    const stored = JSON.parse(await kv.get(queued[0].name));
    now = Date.parse(stored.nextAttemptAt) + 1;
    const result = await runPushRetries(env, { now });
    const entry = result.results[0];
    assert.equal(entry.delivered, undefined);
    delays.push(Date.parse(entry.nextAttemptAt) - now);
  }
  assert.deepEqual(delays, [300_000, 900_000, 3_600_000]);
  const queued = (await kv.list({ prefix: "pushq:" })).keys;
  const stored = JSON.parse(await kv.get(queued[0].name));
  const final = await runPushRetries(env, { now: Date.parse(stored.nextAttemptAt) + 1 });
  assert.equal(final.results[0].deadLettered, true);
  assert.equal(final.results[0].attempts, 5);
  assert.equal((await kv.list({ prefix: "pushq:" })).keys.length, 0);
  assert.equal((await kv.list({ prefix: "pushdlq:" })).keys.length, 1);
  assert.ok(apiCalls.some((call) => call.body?.kind === "a2a_push_dead_letter"));
});

await check("O5 retention sweep removes old KV rows and D1 rows, keeps fresh ones", async () => {
  const { env, kv, rows } = makeEnv();
  const now = Date.UTC(2026, 5, 1);
  const old = now - 40 * 86400000;
  const fresh = now - 2 * 86400000;
  await kv.put(`audit:${String(old).padStart(14, "0")}:aaaa`, "{}");
  await kv.put(`audit:${String(fresh).padStart(14, "0")}:bbbb`, "{}");
  await kv.put(`journal:${String(old).padStart(14, "0")}:s1`, "{}");
  await kv.put(`alert:${old}:abc`, "{}");
  await kv.put(`push:received:t1:${old}`, "{}");
  await kv.put("task:keep-me", "{}");
  rows.push({ table: "a2a_rate_limits", window: Math.floor(old / 60000) });
  rows.push({ table: "a2a_rate_limits", window: Math.floor(fresh / 60000) });
  rows.push({ table: "autopilot_alerts", at: new Date(old).toISOString() });
  rows.push({ table: "autopilot_alerts", at: new Date(fresh).toISOString() });

  const result = await pruneOldData(env, { now });
  assert.equal(result.kv["audit:"], 1);
  assert.equal(result.kv["journal:"], 1);
  assert.equal(result.kv["alert:"], 1);
  assert.equal(result.kv["push:received:"], 1);
  assert.equal(result.d1.rateLimits, 1);
  assert.equal(result.d1.alerts, 1);
  const remaining = (await kv.list({ prefix: "audit:" })).keys.map((k) => k.name);
  assert.ok(!remaining.some((name) => name.endsWith(":aaaa")), "old audit row should be gone");
  assert.ok(remaining.some((name) => name.endsWith(":bbbb")), "fresh audit row should remain");
  assert.ok(await kv.get("task:keep-me"));
});

await check("O6 a cycle writes a mission summary with step progress", async () => {
  const { env, kv } = makeEnv();
  const state = { ...structuredClone(seedState), status: "done", cycle_count: 3, last_result: "goal_verified", verification: [] };
  await kv.put("mission:state", JSON.stringify(state));
  const result = await runAutopilotCycle(env, { trigger: "test" });
  assert.equal(result.result, "no_change");
  const summary = JSON.parse(await kv.get("mission:summary"));
  assert.equal(summary.cycle, 3);
  assert.equal(summary.status, "done");
  assert.equal(summary.smoke.ok, true);
  assert.equal(summary.steps.total, state.criteria.length);
  assert.equal(summary.steps.passed, 0);
});

await check("O7 the scheduler status endpoint exposes the last mission summary", async () => {
  const { env, kv } = makeEnv();
  await kv.put("mission:summary", JSON.stringify({ cycle: 3, status: "done", steps: { passed: 2, total: 2 } }));
  const store = new Map();
  const fakeState = {
    storage: {
      async get(key) {
        return store.has(key) ? store.get(key) : undefined;
      },
      async put(key, value) {
        store.set(key, value);
      },
      async getAlarm() {
        return Date.now() + 60000;
      },
      async setAlarm() {},
    },
  };
  const scheduler = new AutopilotScheduler(fakeState, env);
  const response = await scheduler.fetch(new Request("https://autopilot/status"));
  const body = await response.json();
  assert.equal(body.summary.cycle, 3);
  assert.equal(body.summary.steps.passed, 2);
});

const failed = checks.filter((entry) => !entry.ok);
console.log(JSON.stringify({ ok: failed.length === 0, passed: checks.length - failed.length, total: checks.length, checks }, null, 2));
process.exit(failed.length ? 1 : 0);
