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

## Deploy to Cloudflare Workers

Not deployed from this workspace: no `wrangler` binary and no Cloudflare API token are available here. To deploy on the existing zone:

```toml
# wrangler.toml
name = "fsmarketing-a2a"
main = "worker.mjs"
compatibility_date = "2026-01-01"
routes = [{ pattern = "mcp.fsmarketing.pro/a2a", zone_name = "fsmarketing.pro" }]
# plus a route for /.well-known/agent-card.json, or serve it from the gateway worker

[[kv_namespaces]]
binding = "A2A_TASKS"
id = "<kv namespace id>"

[vars]
MCP_GATEWAY_URL = "https://mcp.fsmarketing.pro/mcp"
```

```bash
wrangler kv namespace create A2A_TASKS
wrangler secret put A2A_TOKEN
wrangler secret put MCP_ACCESS_TOKEN
wrangler deploy
```

Then verify:

```bash
curl https://mcp.fsmarketing.pro/.well-known/agent-card.json
curl -X POST https://mcp.fsmarketing.pro/a2a -H "authorization: Bearer $A2A_TOKEN" \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"SendMessage","params":{"message":{"messageId":"m1","role":"ROLE_USER","parts":[{"data":{"skillId":"health_check"}}]},"metadata":{"skillId":"health_check"}}}'
```

## Known limits

- `import_tiktok` returns `422 rights_confirmation_required` unless the backend receives `rights_confirmed: true`; the MCP tool schema exposes only `url`.
- `mcp.fsmarketing.pro` currently returns 404 for `/.well-known/agent-card.json`; the card is not published until the worker is deployed.
- No scheduled trigger is attached; `loop.mjs` is invoked manually or by an external scheduler.
