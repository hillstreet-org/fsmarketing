# FSMarketing Cloudflare Migration Specification

**Status:** staged migration foundation; Worker remains undeployed
**Source of truth:** `hillstreet-org/fsmarketing`  
**Production remains:** Railway FastAPI renderer and its persistent `/data` volume until cutover gates pass.  
**Spend policy:** USD 0 authorized spend; no paid fallback, no automatic upgrades, no unapproved purchases.

## 1. Goals and non-goals

### Goals
- Move customer/admin API, durable job metadata, product records, approval state, and media-object storage to Cloudflare Workers, D1, and R2.
- Replace in-process daemon-thread rendering with durable queue/workflow orchestration.
- Keep FFmpeg outside Workers. Use an explicitly dispatched, quota-gated GitHub-hosted Actions runner as the temporary remote renderer.
- Integrate Open Connect as the model/provider gateway and Street Agentic AI as the orchestration layer through versioned adapters.
- Preserve Clerk authorization, auditability, privacy, and existing user-facing workflows.
- Provide organization-scoped, expiring agent tokens and a stateless Streamable HTTP MCP endpoint for job intake and status.
- Support compliant product research and creative production from permitted product/catalog sources; require review of product claims and rights.
- Keep all jobs paused when a free quota, credential, approval, or provider limit is unavailable.

### Non-goals / boundaries
- No direct TikTok website scraping, session-cookie automation, or bypass of platform restrictions.
- No automated monetized affiliate enrollment, commission-link generation, product tagging, or account publishing for an underage account. Publishing integrations must be separately authorized, age-eligible, and use official supported APIs.
- No local model inference or local video rendering as a required production dependency.
- No Supabase/InsForge dependency in the target architecture.
- No production DNS changes, secret rotation, destructive migration, Railway shutdown, or data deletion in this phase.

## 2. Target architecture

1. **Cloudflare Pages / static frontend:** studio UI; customer and owner/admin views remain separate.
2. **Cloudflare Worker API:** authenticated application API, webhooks, upload/download authorization, job dispatch.
3. **D1:** users/organization references, products, jobs, assets metadata, approvals, audit events, workflow state.
4. **R2:** uploaded source assets, generated media, thumbnails, exports, immutable migration backups.
5. **Queues first:** durable message delivery, bounded retries, idempotency, and dead-letter handling. Cloudflare Workflows remain disabled until a verified account-level hard spend stop is available because steps and state storage can incur billable usage beyond included allowances.
6. **Open Connect:** use the existing OpenAI-compatible endpoint `https://open-connect.site/v1/chat/completions`; require a server-held `sk-oc` key with `models:invoke`; use only managed free aliases (default `open-connect/auto`). Open Connect itself verifies live zero-priced models and blocks paid models/fallbacks. Never call provider APIs directly.
7. **Street Agentic AI:** reuse the existing Open Connect Street Agentic AI app and its documented server-side adapter contracts where verified; do not create a second identity plane or duplicate orchestration runtime. Any unavailable integration remains disabled until its API/MCP authorization contract is verified.
8. **Remote renderer:** GitHub-hosted Actions runner, manually dispatchable initially, FFmpeg/eSpeak container job, no persistent runner. Workflow is dispatched only after quota and spend controls are verified. If quota status cannot be proven, do not dispatch.
9. **Observability:** privacy-minimized logs, opaque job IDs, Sentry only if existing authorized project configuration and spend policy allow.

## 2A. Live Cloudflare resource inventory (verified 2026-12-21)

- Reuse the existing APAC D1 database `fsmarketing-db`; it was empty of application tables before this migration. The account already has 10 D1 databases, matching the Workers Free database allowance, so do not create another D1 database.
- Reuse the existing APAC Standard R2 bucket `fsmarketing-os`. R2 writes remain disabled in the Worker until account usage and hard spend controls are verified.
- Created queues `fsmarketing-jobs` and `fsmarketing-jobs-dlq`, each with 24-hour retention. The Worker consumer is not deployed yet.
- Applied and verified migration `0001_initial` to `fsmarketing-db`; tables now include `products`, `jobs`, `assets`, `approvals`, `audit_events`, and `schema_migrations`.
- No Worker deployment, DNS change, R2 object write, Railway change, or production traffic cutover has occurred.
- Resource names were rechecked on 2026-12-24. A read-only D1 query was blocked with Cloudflare error 7500 because the daily free-tier row-read limit was exhausted; current remote migration/schema state could not be revalidated. Do not apply a new migration until the quota resets and the migration list is checked.

## 3. Durable data model

D1 migration starts with:
- `products`: source, source_product_id, title, description, canonical_url, image object keys, source provenance, review state, timestamps.
- `jobs`: id, product_id, state, idempotency_key, workflow_id, attempts, error_code, timestamps.
- `assets`: object_key, job_id, media_type, byte_size, checksum, visibility, lifecycle state.
- `approvals`: job_id, reviewer_id, decision, notes, timestamp.
- `audit_events`: actor, action, target, request_id, timestamp, metadata allowlist.

All tenant-owned rows must include an organization scope before multi-tenant customer access is enabled. Never trust organization IDs supplied by a client without deriving membership from verified Clerk claims.

## 4. Job lifecycle

`draft -> queued -> researching -> planned -> awaiting_approval -> rendering -> quality_check -> ready -> exported`

Terminal states: `failed`, `cancelled`, `quota_paused`, `needs_review`.

- Every mutation is idempotent.
- Queue delivery is at-least-once; consumers must tolerate duplicate messages.
- A job cannot enter rendering unless approved and quota preflight returns `allowed`.
- Missing/unknown quota is treated as unavailable.
- Retry only transient failures, with bounded exponential backoff and dead-letter handling.
- Renderer callbacks must authenticate, bind to one job, validate checksums and sizes, and be replay-safe.

## 5. Zero-spend controls

- Cloudflare account and GitHub organization billing must be configured to prevent overage/paid upgrades; if the account cannot enforce a hard stop, automated dispatch remains disabled.
- Current Cloudflare free-plan reference limits: Workers 100,000 requests/day and 10 ms CPU/invocation; D1 5 million rows read/day, 100,000 rows written/day, 5 GB total account storage; Queues 10,000 operations/day and 24-hour retention; R2 Standard 10 GB-month, 1 million Class A operations/month, and 10 million Class B operations/month. These are ceilings, not reserved capacity, and are shared with the rest of the account.
- R2 usage beyond the free allowance can be billable. Keep uploads disabled until account usage and a hard spend guard are confirmed; enforce object-size caps, retention, and storage budgets.
- Cloudflare Workflows include 3,000 steps/day and 1 GB-month on Free; step and storage billing is enabled from August 10, 2026. Do not enable Workflows under the zero-spend policy until the account's spend controls are verified.
- GitHub Actions workflow must be `workflow_dispatch` only until verified.
- Set workflow concurrency to one renderer job initially; cap wall-clock time and artifact sizes.
- No scheduled or push-triggered video rendering.
- Check GitHub included minutes before dispatch. If no authoritative quota endpoint is available to the controller, require manual dispatch after owner verifies remaining allowance.
- Never use a paid runner, paid model, paid storage class, or alternate provider automatically.
- On any limit or quota uncertainty: persist `quota_paused`, keep source assets, and wait for an authorized reset/approval.

## 6. Migration sequence

### Phase A — foundation
- Separate branch; add Cloudflare Worker package, D1 schema, tests, and migration docs.
- Keep Python app unchanged.
- Add CI validation for Cloudflare package without deploying.

### Phase B — API and storage
- Implement Worker endpoints and Clerk verification.
- Implement hashed, expiring agent tokens, narrowly scoped REST access, and stateless Streamable HTTP MCP tools.
- Implement R2 upload/download with signed, short-lived grants.
- Add D1 repository adapter and integration tests.
- Build import/export tools for SQLite data and filesystem assets; preserve source IDs and checksums.

### Phase C — durable orchestration
- Add Queue consumer, retry policy, and dead-letter handling. Keep Workflows behind a separate opt-in flag until hard spend controls are verified.
- Add idempotency, retry, dead-letter, cancellation, and quota-paused states.
- Add remote renderer dispatch/callback only after spend controls and secrets are verified.

### Phase D — integrations and studio
- Add Open Connect and Street Agentic AI adapters behind feature flags.
- Add product-source connectors only for official APIs, permitted feeds, or user-provided data.
- Add product review, creative approval, export and audit UI.

### Phase E — shadow and cutover
- Back up Railway SQLite and `/data`; compute manifests and checksums.
- Import a copy into D1/R2; compare record counts, checksums, and access behavior.
- Run shadow jobs; compare output duration, dimensions, codecs, audio, captions, and file integrity.
- Canary with non-production data; verify rollback.
- Cut traffic only after all gates pass and owner explicitly authorizes.
- Retain Railway and original volume through the agreed rollback window.

## 7. Acceptance gates

- [ ] Existing Railway service and volume remain unchanged.
- [ ] Worker health and auth tests pass.
- [ ] MCP initialization, tool listing, tenant-scoped job access, token expiry/revocation, and approval gating pass.
- [ ] D1 migration is repeatable and schema versioned.
- [ ] R2 upload/download checksums match.
- [ ] Clerk owner/admin authorization is verified server-side; no client role trust.
- [ ] Job creation and queue consumption are idempotent.
- [ ] Duplicate queue delivery does not duplicate render jobs.
- [ ] Quota unknown/zero blocks renderer dispatch.
- [ ] Runner callbacks are authenticated and replay-safe.
- [ ] Open Connect provider failures do not leak keys or trigger paid fallback.
- [ ] Street Agentic AI actions require policy and approval gates.
- [ ] Product data has source provenance and review state.
- [ ] No unapproved TikTok scraping/publishing or commission workflows.
- [ ] Exported video is validated and downloadable.
- [ ] Restore and rollback rehearsal passes.
- [ ] Cloudflare deployment credentials, account limits, DNS, and secrets are verified before production deployment.

## 8. Secrets and required configuration

Cloudflare: existing D1 database `fsmarketing-db` (APAC), existing R2 Standard bucket `fsmarketing-os` (APAC), Worker deployment token, queue bindings after queue resources are provisioned. Do not provision additional D1 databases; the account is already at the Workers Free limit of 10 databases.  
Clerk: instance issuer/JWKS configuration and authorized parties.  
Agent MCP: issue tokens through the Clerk-admin-protected `/api/v1/agent-tokens` endpoint; store only SHA-256 digests in D1; require `mcp:read` plus a job scope; tokens expire within 1–365 days and can be revoked.
Open Connect: `OPEN_CONNECT_BASE_URL=https://open-connect.site/v1` and a scoped server-only `OPEN_CONNECT_API_KEY` with `models:invoke`. The API key is not yet provisioned in this Worker.  
Street Agentic AI: orchestrator endpoint and scoped service credential.  
GitHub runner: scoped GitHub App or fine-grained token for workflow dispatch; callback authentication secret.  
All secrets are configured in platform secret stores, never committed or echoed in CI logs.

## 9. Rollback

- Route application traffic back to existing Railway service.
- Do not delete or rewrite Railway `/data`.
- Disable Worker dispatch and pause queue consumers.
- Preserve D1/R2 data for reconciliation; do not reverse-sync blindly.
- Reconcile jobs by immutable job ID and checksum manifest before resuming.
