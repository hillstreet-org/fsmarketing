# Autopilot Mission

**Created**: 2026-12-29T20:04:58Z
**Mode**: active
**Mission ID**: fsmarketing-autopilot-a2a

## Outcome and deliverables

An autonomous A2A loop for the FS Marketing agent stack: an AgentCard, an A2A 1.0.0 JSON-RPC server, an orchestrator client, and an autopilot loop that drives the mission to `goal_verified` without prompting between steps.

- `agent-card.json` — FS Marketing AgentCard with 7 skills mapped to the 7 live MCP tools.
- `server.mjs` — Node adapter over the portable handler in `lib/a2a-core.mjs`.
- `worker.mjs` — Cloudflare Workers adapter for `https://mcp.fsmarketing.pro/a2a`.
- `client.mjs` — discovery, card validation, skill matching, delegation, polling, cancellation.
- `loop.mjs` — mission state -> A2A dispatch -> verification -> journal -> state advance.
- `e2e.mjs` — 15-check end-to-end proof against a mock MCP gateway.

## Scope and authorization

- Targets: `a2a-autopilot/` in this workspace; FS Marketing A2A surface at `mcp.fsmarketing.pro`.
- Allowed actions: local build, local test, file writes inside this workspace.
- Forbidden scope: no deployment, no DNS changes, no changes to `fsmarketing` repo or its workers (owned by another agent).
- Existing edits or target revision: FS Marketing MCP gateway live at `https://mcp.fsmarketing.pro` (`/health` -> 200).

## Acceptance criteria

- C1: `health_check` skill returns `status: "ok"` from the gateway.
- C2: `list_products` skill returns a `products` array.
- C3: `list_assets` skill returns a numeric `count`.
- C4: `list_videos` skill returns a `videos` array.

Harness-level acceptance (not loop criteria): `node e2e.mjs` exits 0 with 15/15 checks, and `check_state.py` reports `status: done` with `completion_recorded: true`.

## Execution and stopping

- Kind: finite
- Invocation: checkpoint
- Checkpoint/time/budget limits: 5 cycles per run
- Stop or handoff when: all criteria pass, or a step fails and the state is escalated
- Schedule: none (local invocation only; cron trigger is a follow-up)

## Storage

- journal_root: mission/journal.md
- milestones_root: mission/

## Verification and evidence

- `node e2e.mjs` — runs the mock gateway, A2A server, client, and loop; asserts protocol behaviour and mission completion.
- `python3 <autopilot-mission>/scripts/check_state.py mission/state.json` — validates the mission checkpoint.

## Lessons and remaining work

- The handler is Web-standard (Request/Response) so the same code runs on Node and Workers.
- Remaining: deploy `worker.mjs`, publish the card on the public host, attach a scheduled trigger, add push notifications.
