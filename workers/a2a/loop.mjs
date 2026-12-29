// Autopilot loop: mission state -> A2A dispatch -> verification -> journal -> state advance.
// Resumable: every step is keyed by an idempotency key, so re-running never duplicates work.
import { readFileSync, writeFileSync, renameSync, mkdirSync, appendFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function writeJsonAtomic(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`);
  renameSync(tmp, path);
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

function journalAppend(journalPath, entry) {
  const block = [
    `## ${entry.timestamp} — ${entry.missionId} / ${entry.runId} / ${entry.stepId}`,
    "",
    `- Target and baseline: ${entry.target}`,
    `- Work: ${entry.work}`,
    `- Verification: ${entry.verification}`,
    `- Outcome: ${entry.outcome}`,
    `- Remaining: ${entry.remaining}`,
    `- Lesson: ${entry.lesson}`,
    `- Next: ${entry.next}`,
    "",
  ].join("\n");
  appendFileSync(journalPath, `${block}\n`);
}

export function createAutopilotLoop({ client, missionDir = join(here, "mission"), log = () => {} } = {}) {
  const statePath = join(missionDir, "state.json");
  const planPath = join(missionDir, "plan.json");
  const journalPath = join(missionDir, "journal.md");

  function load() {
    return { state: readJson(statePath), plan: readJson(planPath) };
  }

  function passed(state, criterion) {
    return (state.verification || []).some((record) => record.criterion === criterion && record.outcome === "pass");
  }

  async function runCycle() {
    const { state, plan } = load();
    if (state.status === "done") {
      return { state, changed: false, result: "no_change", dispatched: [] };
    }

    const runId = state.run_id || `run-${Date.now()}`;
    state.run_id = runId;
    state.status = "running";
    state.cycle_started_at = new Date().toISOString();
    state.cycle_count = (state.cycle_count || 0) + 1;
    state.verification = state.verification || [];
    state.criteria = state.criteria?.length ? state.criteria : plan.steps.map((step) => step.criterion);

    const dispatched = [];
    let anyProgress = false;

    for (const step of plan.steps) {
      if (passed(state, step.criterion)) continue;

      const idempotencyKey = `${plan.missionId}:${step.id}`;
      const started = Date.now();
      const outcome = await client.delegate({
        skillId: step.skillId,
        input: step.input || {},
        idempotencyKey,
        pollIntervalMs: 50,
        timeoutMs: 20000,
      });

      const task = outcome.task;
      const stateName = task?.status?.state || "TASK_STATE_UNKNOWN";
      const data = outcome.artifacts?.data?.[0] ?? {};
      const ok = stateName === "TASK_STATE_COMPLETED" && checkExpectation(data, step.expect);

      const record = {
        criterion: step.criterion,
        outcome: ok ? "pass" : "fail",
        method: `A2A SendMessage skill=${step.skillId} task=${task?.id || "none"} state=${stateName} expect=${JSON.stringify(step.expect || {})}`,
        target_version: `agent-card@${(await client.getAgentCard()).version}`,
        evidence: `artifact=${JSON.stringify(data).slice(0, 400)} elapsedMs=${Date.now() - started}`,
      };
      const existingIndex = state.verification.findIndex((entry) => entry.criterion === step.criterion);
      if (existingIndex >= 0) state.verification[existingIndex] = record;
      else state.verification.push(record);

      anyProgress = anyProgress || ok;
      dispatched.push({ stepId: step.id, criterion: step.criterion, skillId: step.skillId, taskId: task?.id, state: stateName, ok });

      journalAppend(journalPath, {
        timestamp: new Date().toISOString(),
        missionId: plan.missionId,
        runId,
        stepId: step.id,
        target: state.target,
        work: `Dispatched A2A task ${task?.id} for skill ${step.skillId} (${step.title}); terminal state ${stateName}.`,
        verification: `${step.criterion} ${ok ? "pass" : "fail"} — ${record.evidence}`,
        outcome: ok ? "progress" : "failed",
        remaining: plan.steps.filter((s) => !passed(state, s.criterion) && s.id !== step.id).map((s) => s.criterion).join(", ") || "none",
        lesson: ok ? "A2A task lifecycle closed as COMPLETED and the artifact matched the expectation." : "Task did not satisfy the expectation; inspect the artifact and the gateway log.",
        next: "next autopilot cycle",
      });

      state.last_tool_used = `a2a:SendMessage:${step.skillId}`;
      state.last_run_at = new Date().toISOString();

      if (!ok) {
        state.consecutive_failures = (state.consecutive_failures || 0) + 1;
        state.status = "escalated";
        state.last_result = "failed";
        writeJsonAtomic(statePath, state);
        return { state, changed: true, result: "failed", dispatched };
      }
      state.consecutive_failures = 0;
    }

    const allPassed = state.criteria.length > 0 && state.criteria.every((criterion) => passed(state, criterion));
    if (allPassed) {
      state.status = "done";
      state.last_result = "goal_verified";
    } else {
      state.status = "idle";
      state.last_result = anyProgress ? "progress" : "no_change";
    }
    state.last_run_at = new Date().toISOString();
    writeJsonAtomic(statePath, state);
    log({ cycle: state.cycle_count, status: state.status, result: state.last_result, dispatched });
    return { state, changed: anyProgress || allPassed, result: state.last_result, dispatched };
  }

  async function runUntilDone({ maxCycles = 10, intervalMs = 0 } = {}) {
    const results = [];
    for (let i = 0; i < maxCycles; i += 1) {
      const result = await runCycle();
      results.push(result);
      if (result.state.status === "done" || result.state.status === "escalated") break;
      if (intervalMs > 0) await new Promise((resolve) => setTimeout(resolve, intervalMs));
    }
    return results;
  }

  return { runCycle, runUntilDone, load, statePath, planPath, journalPath, ensureJournal: () => existsSync(journalPath) || writeFileSync(journalPath, "# Autopilot Journal\n\n") };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { createA2AClient } = await import("./client.mjs");
  const baseUrl = process.env.A2A_BASE_URL || "http://127.0.0.1:8787";
  const token = process.env.A2A_TOKEN || null;
  const client = createA2AClient({ baseUrl, token });
  const loop = createAutopilotLoop({ client, log: (entry) => console.log(JSON.stringify(entry)) });
  loop.ensureJournal();
  const results = await loop.runUntilDone({ maxCycles: Number(process.env.MAX_CYCLES || 5), intervalMs: Number(process.env.INTERVAL_MS || 0) });
  const last = results.at(-1)?.state;
  console.log(JSON.stringify({ ok: last?.status === "done", status: last?.status, last_result: last?.last_result, cycles: last?.cycle_count }));
}
