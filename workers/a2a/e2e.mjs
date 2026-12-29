// End-to-end proof of the Autopilot A2A loop.
// Spins a mock FS Marketing MCP gateway, the A2A server (real HTTP), the orchestrator
// client, and the autopilot loop over the mission plan. No external network needed.
import http from "node:http";
import assert from "node:assert/strict";
import { mkdtempSync, cpSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { createA2AServer } from "./server.mjs";
import { createA2AClient } from "./client.mjs";
import { createAutopilotLoop } from "./loop.mjs";
import { createMcpExecutor } from "./lib/skills.mjs";
import { validateAgentCard, ERROR_CODES, TASK_STATE } from "./lib/a2a-core.mjs";
import { createFileStore } from "./lib/store-file.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const TOKEN = "test-token";
const checks = [];
const mcpCalls = [];

function check(name, fn) {
  return Promise.resolve()
    .then(fn)
    .then(() => {
      checks.push({ name, ok: true });
    })
    .catch((error) => {
      checks.push({ name, ok: false, error: String(error?.message || error) });
    });
}

function startMockGateway() {
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {};
    if (body.method === "initialize") {
      res.writeHead(200, { "content-type": "application/json", "mcp-session-id": "mock-session" });
      res.end(JSON.stringify({ jsonrpc: "2.0", id: body.id, result: { protocolVersion: "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "mock-fsm", version: "0.1.0" } } }));
      return;
    }
    if (body.method === "notifications/initialized") {
      res.writeHead(202);
      res.end();
      return;
    }
    if (body.method === "tools/call") {
      const { name, arguments: args = {} } = body.params;
      mcpCalls.push({ name, args });
      const delay = Number(args.delayMs || 0);
      if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
      const respond = (data, isError = false) => {
        if (res.writableEnded) return;
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ jsonrpc: "2.0", id: body.id, result: { content: [{ type: "text", text: JSON.stringify(data) }], isError } }));
      };
      switch (name) {
        case "health":
          respond({ status: "ok", service: "fsmarketing-mcp", environment: "test" });
          break;
        case "list_products":
          respond({ products: [{ id: "p1", name: "Sample Product" }], count: 1 });
          break;
        case "list_jobs":
          respond({ jobs: [], count: 0 });
          break;
        case "list_assets":
          respond({ assets: [], count: 0 });
          break;
        case "list_videos":
          respond({ videos: [], count: 0 });
          break;
        case "export_products":
          respond({ exportId: "exp_1", format: args.format || "csv", rows: 1 });
          break;
        case "import_tiktok":
          respond({ error: "rights_confirmation_required" }, true);
          break;
        default:
          respond({ error: `unknown tool ${name}` }, true);
      }
      return;
    }
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ jsonrpc: "2.0", id: body.id ?? null, error: { code: -32601, message: "Method not found" } }));
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve({ server, port: server.address().port, close: () => new Promise((done) => server.close(done)) }));
  });
}

const work = mkdtempSync(join(tmpdir(), "a2a-autopilot-"));
const storePath = join(work, "tasks.json");
const gateway = await startMockGateway();
const gatewayUrl = `http://127.0.0.1:${gateway.port}/mcp`;
const execute = createMcpExecutor({ gatewayUrl, token: "gateway-token" });

let a2a = await createA2AServer({ port: 0, store: createFileStore(storePath), execute, authToken: TOKEN });
let client = createA2AClient({ baseUrl: a2a.baseUrl, token: TOKEN });

await check("T01 agent card is served and valid", async () => {
  const response = await fetch(a2a.cardUrl);
  assert.equal(response.status, 200);
  const card = await response.json();
  const result = validateAgentCard(card);
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(card.skills.length, 7);
  assert.equal(card.supportedInterfaces[0].protocolBinding, "JSONRPC");
});

await check("T02 unauthenticated request is rejected with 401", async () => {
  const response = await fetch(a2a.rpcUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ListTasks", params: {} }),
  });
  assert.equal(response.status, 401);
  assert.match(response.headers.get("www-authenticate") || "", /Bearer/);
});

let healthTask;
await check("T03 SendMessage blocking completes a task and calls the MCP tool", async () => {
  const before = mcpCalls.length;
  const result = await client.sendMessage({ skillId: "health_check", input: {} });
  healthTask = result.task;
  assert.ok(healthTask, "expected a task response");
  assert.equal(healthTask.status.state, TASK_STATE.COMPLETED);
  const data = healthTask.artifacts[0].parts[0].data;
  assert.equal(data.status, "ok");
  assert.equal(mcpCalls.length, before + 1);
  assert.equal(mcpCalls.at(-1).name, "health");
});

await check("T04 returnImmediately returns WORKING and polling reaches COMPLETED", async () => {
  const result = await client.sendMessage({ skillId: "list_products", input: { limit: 5 }, returnImmediately: true });
  assert.equal(result.task.status.state, TASK_STATE.WORKING);
  const outcome = await client.delegate({ skillId: "list_products", input: { limit: 5 } });
  assert.equal(outcome.state, TASK_STATE.COMPLETED);
  assert.ok(Array.isArray(outcome.artifacts.data[0].products));
});

await check("T05 SendStreamingMessage emits status, artifact, and terminal events", async () => {
  const events = await client.streamMessage({ skillId: "list_videos", input: {} });
  const kinds = events.map((event) => Object.keys(event.result || {})[0]);
  assert.ok(kinds.includes("statusUpdate"));
  assert.ok(kinds.includes("artifactUpdate"));
  const states = events
    .filter((event) => event.result?.statusUpdate)
    .map((event) => event.result.statusUpdate.status.state);
  assert.ok(states.includes(TASK_STATE.SUBMITTED));
  assert.ok(states.includes(TASK_STATE.WORKING));
  assert.equal(states.at(-1), TASK_STATE.COMPLETED);
});

await check("T06 CancelTask cancels a running task and rejects cancelling a terminal task", async () => {
  const started = await client.sendMessage({ skillId: "list_videos", input: { delayMs: 600 }, returnImmediately: true });
  assert.equal(started.task.status.state, TASK_STATE.WORKING);
  const canceled = await client.cancelTask(started.task.id);
  assert.equal(canceled.status.state, TASK_STATE.CANCELED);
  let error;
  try {
    await client.cancelTask(started.task.id);
  } catch (caught) {
    error = caught;
  }
  assert.ok(error, "expected a TaskNotCancelable error");
  assert.equal(error.code, ERROR_CODES.TASK_NOT_CANCELABLE);
});

await check("T07 GetTask for an unknown id returns TaskNotFound", async () => {
  let error;
  try {
    await client.getTask("does-not-exist");
  } catch (caught) {
    error = caught;
  }
  assert.equal(error?.code, ERROR_CODES.TASK_NOT_FOUND);
});

await check("T08 unknown method returns MethodNotFound", async () => {
  let error;
  try {
    await client.rpc("NotAMethod", {});
  } catch (caught) {
    error = caught;
  }
  assert.equal(error?.code, ERROR_CODES.METHOD_NOT_FOUND);
});

await check("T09 GetExtendedAgentCard is unsupported; push notification configs can be set, read and deleted", async () => {
  let extended;
  try {
    await client.rpc("GetExtendedAgentCard", {});
  } catch (caught) {
    extended = caught;
  }
  assert.equal(extended?.code, ERROR_CODES.EXTENDED_CARD_NOT_CONFIGURED);

  let invalid;
  try {
    await client.rpc("tasks/pushNotificationConfig/set", {});
  } catch (caught) {
    invalid = caught;
  }
  assert.equal(invalid?.code, ERROR_CODES.INVALID_PARAMS);

  const taskId = "push-config-test";
  const saved = await client.rpc("tasks/pushNotificationConfig/set", {
    taskId,
    pushNotificationConfig: { url: "http://127.0.0.1:9/hook", token: "t" },
  });
  assert.equal(saved?.pushNotificationConfig?.url, "http://127.0.0.1:9/hook");
  const got = await client.rpc("tasks/pushNotificationConfig/get", { taskId });
  assert.equal(got?.pushNotificationConfig?.url, "http://127.0.0.1:9/hook");
  await client.rpc("tasks/pushNotificationConfig/delete", { taskId });
  let after;
  try {
    await client.rpc("tasks/pushNotificationConfig/get", { taskId });
  } catch (caught) {
    after = caught;
  }
  assert.equal(after?.code, ERROR_CODES.TASK_NOT_FOUND);
});

await check("T10 idempotency key prevents duplicate task creation", async () => {
  const before = mcpCalls.length;
  const first = await client.sendMessage({ skillId: "list_jobs", input: {}, idempotencyKey: "idem-1" });
  const second = await client.sendMessage({ skillId: "list_jobs", input: {}, idempotencyKey: "idem-1" });
  assert.equal(first.task.id, second.task.id);
  assert.equal(mcpCalls.length, before + 1);
});

await check("T11 unknown skill returns a direct message, not a task", async () => {
  const result = await client.sendMessage({ skillId: "nonexistent_skill", input: {} });
  assert.equal(result.task, undefined);
  assert.ok(result.message?.parts?.[0]?.text?.includes("health_check"));
});

await check("T12 task store survives a server restart", async () => {
  await a2a.close();
  a2a = await createA2AServer({ port: 0, store: createFileStore(storePath), execute, authToken: TOKEN });
  client = createA2AClient({ baseUrl: a2a.baseUrl, token: TOKEN });
  const task = await client.getTask(healthTask.id);
  assert.equal(task.status.state, TASK_STATE.COMPLETED);
  assert.equal(task.artifacts[0].parts[0].data.status, "ok");
});

await check("T13 autopilot loop drives the mission to goal_verified", async () => {
  const missionDir = join(work, "mission");
  cpSync(join(here, "mission"), missionDir, { recursive: true });
  const loop = createAutopilotLoop({ client, missionDir });
  loop.ensureJournal();
  const results = await loop.runUntilDone({ maxCycles: 5 });
  const state = results.at(-1).state;
  assert.equal(state.status, "done");
  assert.equal(state.last_result, "goal_verified");
  assert.equal(state.verification.filter((entry) => entry.outcome === "pass").length, 4);
  assert.ok(existsSync(loop.journalPath));
  assert.ok(readFileSync(loop.journalPath, "utf8").includes("goal_verified") === false);
  assert.ok(readFileSync(loop.journalPath, "utf8").includes("Outcome: progress"));
});

await check("T14 a second loop run is a no-op (resumable, no duplicate dispatch)", async () => {
  const missionDir = join(work, "mission");
  const loop = createAutopilotLoop({ client, missionDir });
  const before = mcpCalls.length;
  const result = await loop.runCycle();
  assert.equal(result.result, "no_change");
  assert.equal(mcpCalls.length, before);
  const state = JSON.parse(readFileSync(loop.statePath, "utf8"));
  assert.equal(state.status, "done");
});

await check("T15 mission state satisfies the autopilot state contract", async () => {
  const state = JSON.parse(readFileSync(join(work, "mission", "state.json"), "utf8"));
  const statuses = new Set(["fresh", "idle", "running", "interrupted", "escalated", "paused", "done", "aborted"]);
  const results = new Set([null, "progress", "no_candidate", "no_change", "blocked", "failed", "goal_verified"]);
  assert.equal(state.schema_version, 1);
  assert.ok(statuses.has(state.status), `unexpected status ${state.status}`);
  assert.ok(results.has(state.last_result ?? null), `unexpected last_result ${state.last_result}`);
  assert.ok(Array.isArray(state.criteria) && state.criteria.length > 0, "criteria must be a non-empty array");
  assert.equal(new Set(state.criteria).size, state.criteria.length, "duplicate criterion ids");
  const verdicts = new Map();
  for (const record of state.verification) {
    assert.ok(state.criteria.includes(record.criterion), `unknown criterion ${record.criterion}`);
    assert.ok(!verdicts.has(record.criterion), `duplicate verification for ${record.criterion}`);
    assert.ok(["pass", "fail", "unverified"].includes(record.outcome), `bad outcome ${record.outcome}`);
    if (record.outcome === "pass") {
      for (const key of ["method", "target_version", "evidence"]) {
        assert.ok(typeof record[key] === "string" && record[key].trim().length > 0, `passing verification needs ${key}`);
      }
    }
    verdicts.set(record.criterion, record.outcome);
  }
  const allPass = state.criteria.every((criterion) => verdicts.get(criterion) === "pass");
  assert.equal(state.status, "done");
  assert.equal(state.last_result, "goal_verified");
  assert.ok(allPass, "goal_verified requires passing evidence for every criterion");
  assert.ok(typeof state.mission_id === "string" && state.mission_id.length > 0, "started mission needs mission_id");

  // Optional cross-check with the autopilot-mission validator when it is present
  // locally; CI has no agent-core directory, so it is not required.
  const script = process.env.CHECK_STATE_SCRIPT || "/home/accio/accounts/common/agents/MID-64commonU1798477-E7C269-1307-B635B5/agent-core/skills/autopilot-mission/scripts/check_state.py";
  if (existsSync(script)) {
    const report = JSON.parse(execFileSync("python3", [script, join(work, "mission", "state.json")], { encoding: "utf8" }));
    assert.equal(report.status, "done");
    assert.equal(report.completion_recorded, true);
  }
});
await a2a.close();
await gateway.close();

const failed = checks.filter((entry) => !entry.ok);
console.log(JSON.stringify({ ok: failed.length === 0, passed: checks.length - failed.length, total: checks.length, checks }, null, 2));
if (failed.length) process.exit(1);
