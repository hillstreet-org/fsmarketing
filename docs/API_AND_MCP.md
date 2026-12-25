# FSMarketing REST API and MCP

This document describes the Cloudflare Worker API and agent access. The Worker is implemented but not deployed; production `fsmarketing.pro` still runs the legacy Railway renderer.

## Endpoints

After deployment, use the Worker URL printed by Wrangler:

- REST base: `<worker-url>/api/v1`
- MCP: `<worker-url>/mcp`

The current public domain is not the Worker URL. The legacy FastAPI `POST https://fsmarketing.pro/create` accepts multipart form data, renders on Railway, and redirects to `/studio`; it is not a JSON video-generation API. Its legacy `/mcp` endpoint is read-only JSON-RPC and does not implement Streamable HTTP.

## Agent tokens

An existing Clerk owner/admin creates tokens with `POST /api/v1/agent-tokens` using their Clerk bearer session:

```json
{
  "label": "Copilot agent",
  "scopes": ["mcp:read", "jobs:read", "jobs:create"],
  "expires_days": 30
}
```

Supported scopes are `mcp:read`, `jobs:read`, and `jobs:create`. A token must include `mcp:read` and at least one job scope. The raw token is returned once; only its SHA-256 digest is stored in D1. `GET /api/v1/agent-tokens` lists active-token metadata by default; use `include_history=true` to include revoked and expired records. Results are paginated with `limit` (1–100) and the returned `next_cursor`. `DELETE /api/v1/agent-tokens/{id}` revokes a token. Token creation and first-time revocation are organization-scoped and audited; listing and repeat revocation are not mutations and do not create audit events.

Use the token as `Authorization: Bearer <token>`. REST agent tokens are limited to `GET /api/v1/jobs`, `GET /api/v1/jobs/{id}`, and `POST /api/v1/jobs`; all other REST operations require an authorized Clerk session.

## MCP tools

Connect an MCP client to `<worker-url>/mcp` using the same bearer token over Streamable HTTP:

- `list_jobs` and `get_job` require `jobs:read`.
- `request_video_generation` requires `jobs:create`, an approved `product_id`, and an `idempotency_key`. Reusing a key for a different product returns `idempotency_key_conflict`; replaying the same request reports the saved job state.

Job requests are tenant-scoped and remain `awaiting_approval` until a human owner/admin approves them. The remote renderer is not configured; the queue consumer remains fail-closed and no MCP tool claims that a video has been rendered.

The endpoint is stateless, uses the Cloudflare Agents SDK MCP handler, and disables browser CORS. Do not put agent tokens in source control, client bundles, workflow inputs, or logs.

## Verification and deployment gates

Local validation:

```bash
cd cloudflare
pnpm install --frozen-lockfile
pnpm run typecheck
pnpm test
```

Before deploying, inspect and apply the additive D1 migration `0003_agent_tokens.sql` to the existing `fsmarketing-db` only. Do not create another D1 database. Confirm account usage, free-tier spend controls, Worker secrets, and GitHub Actions quotas first. The account's daily D1 read allowance was exhausted on 2026-12-24, so remote schema validation and deployment remain blocked until the quota resets.
