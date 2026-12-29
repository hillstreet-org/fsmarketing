# FS Marketing Autopilot A2A

An Agent2Agent (A2A 1.0.0) server, orchestrator client, and autopilot loop for the FS Marketing agent stack. The loop turns a mission plan into A2A tasks, tracks each task to a terminal state, verifies the artifact, writes a journal entry, and advances the mission checkpoint.

## Layout

| File | Role |
|---|---|
| `agent-card.json` | FS Marketing AgentCard (7 skills mapped to the 7 live MCP tools) |
| `lib/a2a-core.mjs` | Portable A2A JSON-RPC handler (Web `Request`/`Response`, no dependencies) |
| `lib/skills.mjs` | Skill executors: MCP gateway client and deterministic local stub |
| `lib/store-file.mjs` | Atomic, restart-safe JSON task store |
| `server.mjs` | Node HTTP adapter (`node server.mjs`, default port 8787) |
| `worker.mjs` | Cloudflare Workers adapter (KV task store) |
| `client.mjs` | Orchestrator: card discovery, validation, skill match, delegate, poll, cancel, stream |
| `loop.mjs` | Autopilot loop over `mission/plan.json` with `mission/state.json` checkpoint |
| `e2e.mjs` | 15-check end-to-end suite (mock MCP gateway + real HTTP A2A server) |
| `mission/` | `mission.md`, `state.json`, `plan.json`, `journal.md` |

## Protocol coverage

| Method | Behaviour |
|---|---|
| `SendMessage` | Blocking by default; `configuration.returnImmediately: true` returns `TASK_STATE_WORKING` |
| `SendStreamingMessage` | SSE: `statusUpdate` SUBMITTED/WORKING, `artifactUpdate`, terminal `statusUpdate`, then close |
| `GetTask` | Returns task with optional `historyLength`; `-32001` when unknown |
| `ListTasks` | Filters `contextId` / `status`, `pageSize`, `pageToken` |
| `CancelTask` | Aborts running work, sets `TASK_STATE_CANCELED`; `-32002` when already terminal |
| `SubscribeToTask` | SSE for non-terminal tasks; `-32004` when terminal |
| `GetExtendedAgentCard` | `-32007` (not configured, matches `capabilities.extendedAgentCard: false`) |
| Push notification methods | `-32003` (not supported) |
| Idempotency | `metadata.idempotencyKey` returns the original task instead of duplicating work |

Auth: when `A2A_TOKEN` is set, `POST /a2a` requires `Authorization: Bearer <token>`; otherwise HTTP 401 with `WWW-Authenticate: Bearer`.

## Run locally

```bash
node server.mjs                       # local stub executor
MCP_GATEWAY_URL=https://mcp.fsmarketing.pro/mcp MCP_ACCESS_TOKEN=... node server.mjs
```

```bash
node loop.mjs                         # drives mission/state.json to goal_verified
A2A_BASE_URL=https://mcp.fsmarketing.pro A2A_TOKEN=... node loop.mjs
```

## Test

```bash
node e2e.mjs
```

Expected: `ok: true`, 15/15 checks. The suite covers the card, auth, blocking and non-blocking sends, streaming order, cancellation, error codes, idempotency, restart recovery, the autopilot loop, resumability, and `check_state.py` validation.

## Deployment (live)

Deployed as Worker `fsmarketing-a2a` on 2026-12-29 with routes `mcp.fsmarketing.pro/a2a`, `mcp.fsmarketing.pro/a2a/*` and `mcp.fsmarketing.pro/.well-known/agent-card.json`.

| Binding | Value |
|---|---|
| `A2A_TASKS` | KV namespace (tasks, push configs, audit, mission state) |
| `API` | service binding -> `fsmarketing-api` (`/api/mcp/rpc`, shared `FSM_INTERNAL_TOKEN`) |
| `DB` | D1 (atomic rate-limit counters in `a2a_rate_limits`) |
| `AUTOPILOT` | Durable Object `AutopilotScheduler` (self-rearming alarm) |
| `A2A_TOKEN`, `FSM_INTERNAL_TOKEN` | encrypted secrets |

| Endpoint | Notes |
|---|---|
| `GET /.well-known/agent-card.json` | public AgentCard (pushNotifications: true) |
| `POST /a2a` | JSON-RPC + SSE, bearer protected |
| `GET /a2a/audit` | last audit entries, bearer protected |
| `POST /a2a/cycle` | run one autopilot cycle now, bearer protected |
| `GET /a2a/summary` | last per-cycle mission summary, bearer protected |
| `POST /a2a/push-retry` | drain due push retries now, bearer protected |
| `POST /a2a/prune` | run the retention sweep now, bearer protected |
| `POST/GET /a2a/scheduler/{arm,status}` | arm/read the Durable Object alarm; `status` includes the last mission summary |

The account's Workers Free plan allows five cron triggers and all five are in use by other scripts, so the loop is driven by a Durable Object alarm (`AutopilotScheduler`) that re-arms after every cycle; `/a2a/scheduler/arm?everyMs=900000` sets the 15-minute steady state.

### Push retries, retention and mission summary

- **Push delivery.** A terminal-state notification is POSTed once inline. A non-2xx response or a network error queues the job under `pushq:<dueAtMs>:<taskId>` and retries on the ladder 1m → 5m → 15m → 60m (four retries, five attempts in total). After the fifth failed attempt the job moves to `pushdlq:<atMs>:<taskId>` (30-day TTL) and raises the `a2a_push_dead_letter` alert. `PUSH_MAX_ATTEMPTS` overrides the attempt ceiling.
- **Retry drain.** `runPushRetries()` runs at the start of every autopilot cycle, including no-op cycles, and can be triggered with `POST /a2a/push-retry`.
- **Retention.** `pruneOldData()` deletes `audit:`, `alert:`, `journal:`, `pushdlq:` and `push:received:` KV rows older than 30 days plus D1 rows in `a2a_rate_limits` and `autopilot_alerts` past the same cutoff. It runs at most once every 24 hours (`prune:last`) at the start of a cycle, capped at 500 KV keys per sweep.
- **Mission summary.** Each cycle writes `mission:summary` (cycle number, status, result, steps passed/total/remaining, smoke result, push-retry and prune counts, dispatched steps, elapsed ms). It is returned by `GET /a2a/summary` and embedded in `/a2a/scheduler/status`.
- **Alert fan-out.** Besides `ALERT_WEBHOOK_URL` (our own `/api/alerts/autopilot`), alerts can fan out to `ALERT_SLACK_WEBHOOK_URL` (Slack `{"text": ...}` shape) and to a comma-separated `ALERT_FORWARD_URLS` list. Each forward is audited as `alert_forwarded` / `alert_forward_failed`.
- **Offline proof.** `node workers/a2a/ops.e2e.mjs` covers the retry ladder, dead-lettering, retention sweep, cycle summary and the scheduler status payload.
