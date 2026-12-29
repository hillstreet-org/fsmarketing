// Live production smoke checks for the FS Marketing A2A surface.
// Used by the post-deploy CI job and the nightly run. Requires A2A_TOKEN.
const BASE = process.env.A2A_BASE_URL || "https://mcp.fsmarketing.pro";
const APP = process.env.APP_BASE_URL || "https://app.fsmarketing.pro";
const token = process.env.A2A_TOKEN || "";
const checks = [];

function record(name, ok, detail) {
  checks.push({ name, ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}  ${detail}`);
}

async function run(name, fn) {
  try {
    await fn();
  } catch (error) {
    record(name, false, `threw ${error?.message || error}`);
  }
}

await run("agent-card", async () => {
  const response = await fetch(`${BASE}/.well-known/agent-card.json`);
  const card = await response.json();
  record(
    "agent-card",
    response.status === 200 && Array.isArray(card.skills) && card.skills.length >= 7 && card.capabilities?.pushNotifications === true,
    `status=${response.status} version=${card.version} skills=${card.skills?.length} push=${card.capabilities?.pushNotifications}`,
  );
});

await run("auth-gate", async () => {
  const response = await fetch(`${BASE}/a2a`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "GetTask", params: { id: "smoke" } }),
  });
  record("auth-gate", response.status === 401, `status=${response.status}`);
});

await run("send-message:health_check", async () => {
  const response = await fetch(`${BASE}/a2a`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "SendMessage",
      params: {
        message: { messageId: crypto.randomUUID(), role: "ROLE_USER", parts: [{ data: { skillId: "health_check" } }] },
        metadata: { skillId: "health_check" },
      },
    }),
  });
  const payload = await response.json();
  const task = payload?.result?.task;
  const data = task?.artifacts?.[0]?.parts?.[0]?.data || {};
  record(
    "send-message:health_check",
    response.status === 200 && task?.status?.state === "TASK_STATE_COMPLETED" && data.status === "ok",
    `status=${response.status} state=${task?.status?.state} service=${data.service}`,
  );
});

await run("smoke-record", async () => {
  const response = await fetch(`${BASE}/a2a/smoke`, { headers: { authorization: `Bearer ${token}` } });
  const data = await response.json();
  record("smoke-record", response.status === 200 && data.ok === true, `ok=${data.ok} latencyMs=${data.latencyMs} at=${data.at}`);
});

await run("scheduler", async () => {
  const response = await fetch(`${BASE}/a2a/scheduler/status`, { headers: { authorization: `Bearer ${token}` } });
  const data = await response.json();
  record("scheduler", response.status === 200 && Boolean(data.alarmAt), `alarmAt=${data.alarmAt} runs=${data.runs} everyMs=${data.everyMs}`);
});

await run("mcp-status", async () => {
  const response = await fetch(`${APP}/api/mcp/status`);
  const data = await response.json();
  record("mcp-status", response.status === 200 && data.ok === true && data.probe?.toolCount === 7, `ok=${data.ok} tools=${data.probe?.toolCount}`);
});

await run("mcp-tools", async () => {
  const response = await fetch(`${APP}/api/mcp/tools`);
  const data = await response.json();
  record("mcp-tools", response.status === 200 && data.ok === true && data.count === 7, `count=${data.count}`);
});

const failed = checks.filter((check) => !check.ok);
console.log(`\n${checks.length - failed.length}/${checks.length} checks passed`);
if (!checks.length || failed.length) process.exit(1);
