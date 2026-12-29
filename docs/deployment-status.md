# FSMarketing — Standard Domain Rollout Status

Standard: **HillStreet Domain Architecture v1.0.0** · Project: FSMarketing (`fsmarketing.pro`) · Repository: `hillstreet-org/fsmarketing`
Last verified: 2026-12-29 (UTC) · Verification method: live HTTP probes against the Cloudflare account `c0e6bd9a7249856cb8497e7fe340e7ce`, plus Cloudflare API inventory.

Nothing in this document is inferred from configuration alone; every "live" line was confirmed by an HTTP response.

---

## 1. Confirmed existing infrastructure (preserved, not modified)

| Layer | Resource | Identity / value |
|---|---|---|
| Zone | `fsmarketing.pro` | `b7ba1baeaef7abf1be0489b121be8daa` (Free plan, Cloudflare DNS, proxied) |
| Worker | `fsmarketing-api` | version 35, updated 2026-12-28T16:24:14Z; holds the REST surface and serves apex / www / app |
| Worker | `fsmarketing-mcp-gateway` | OAuth protected-resource front for MCP |
| Worker | `fsmarketing-mcp` | MCP backend behind service binding `BACKEND` |
| Worker | `fsmarketing-api-staging` | staging twin, no hostname attached |
| Database | D1 `fsmarketing-db` | `7d4e5e1a-0909-46eb-8423-4f8da9d49341` (binding `DB`) |
| Storage | R2 `fsmarketing-os`, `fsmarketing-staging-os`, `fsmarketing-media`, `hillstreet-website-backups`, `master-backups-os` | `fsmarketing-media` created this session |
| KV | `fsmarketing-wk` | `63f0c009504d4eeeacc7b61205bf1946` (reused as `IDEMPOTENCY` for the hooks worker) |
| Queue | `fsmarketing-jobs`, `fsmarketing-jobs-dlq`, `fsmarketing-staging-jobs` | binding `JOB_QUEUE` |
| Identity | Clerk custom domain | `clerk.fsmarketing.pro`, `accounts.`, `clk._domainkey`, `clk2._domainkey`, `clkmail.` |
| AI | Vertex AI env on `fsmarketing-api` | project `metal-cascade-517904-u7`, region `us-central1`, Veo2/Veo3 model ids |
| Observability | Langfuse env on `fsmarketing-api` | `https://us.cloud.langfuse.com` |

Legacy API prefix still authenticated: `https://api.fsmarketing.pro/api/v1/products` → **401** (auth enforced), confirming the live REST surface is mounted under `/api/v1`, not `/v1`.

---

## 2. DNS / hostname map (current, verified)

| Hostname | DNS | Routed to | Live behaviour |
|---|---|---|---|
| `fsmarketing.pro` | AAAA `100::` proxied | `fsmarketing-api` custom domain | 200 `text/html` |
| `www.fsmarketing.pro` | AAAA `100::` proxied (record `af214d285917b54d5f8d3eec54890153`) | zone route `www.fsmarketing.pro/*` → `fsmarketing-web` | **301** → `https://fsmarketing.pro{path}{query}`, `x-served-by: fsmarketing-web` |
| `app.fsmarketing.pro` | AAAA `100::` proxied | `fsmarketing-api` custom domain | 200 `text/html` |
| `api.fsmarketing.pro` | AAAA `100::` proxied | `fsmarketing-api` custom domain | `/health` 200; `/api/v1/*` 401 |
| `mcp.fsmarketing.pro` | AAAA `100::` proxied | routes `/mcp*` + `/.well-known/oauth-protected-resource/mcp` → `fsmarketing-mcp-gateway` | `/health` 200, `/mcp` 401 |
| `hooks.fsmarketing.pro` | AAAA `100::` proxied | zone route `hooks.fsmarketing.pro/*` → `fsmarketing-hooks` | `/health` 200, `/ready` 200, `/version` 200 |
| `admin.fsmarketing.pro` | CNAME → Railway (`pknxz61a.up.railway.app`, proxied) | Railway service | 404 JSON |
| `portal.fsmarketing.pro` | CNAME → Railway (`z6vysszi.up.railway.app`) | Railway service | outside the standard; needs decision |
| `docs.` `status.` `auth.` `cdn.` `oauth.` | AAAA `100::` proxied | none | 522 (dangling records) |
| `hillstreet.fsmarketing.pro` | CNAME → Cloudflare Tunnel | external tunnel | not part of the standard |

---

## 3. Standard conformance: endpoint probe results

`api.fsmarketing.pro` (Worker `fsmarketing-api`):

| Path | Status | Standard requirement |
|---|---|---|
| `/` | 200 | — |
| `/health` | 200 `{"status":"ok","service":"fsmarketing-api","environment":"production"}` | met |
| `/ready` | 404 | required |
| `/version` | 404 | required |
| `/docs` | 404 | required |
| `/openapi.json` | 404 | required |
| `/v1` | 404 | required base |
| `/v1/{auth,users,projects,products,jobs,media,integrations,analytics,webhooks}` | 404 (all) | required resources |
| `/api/v1/products` | 401 | legacy prefix still the live surface |

`mcp.fsmarketing.pro`: `/health` 200, `/mcp` 401 (auth enforced), `/ready` 404, `/version` 404.

`hooks.fsmarketing.pro`: fully standard — see §4.

---

## 4. Implemented in this session

### 4.1 `fsmarketing-hooks` (new Worker, deployed and validated)

- Source: `workers/hooks/index.mjs`; Wrangler config: `wrangler.hooks.jsonc`.
- Bindings: `IDEMPOTENCY` → KV `fsmarketing_wk`; `MEDIA` → R2 `fsmarketing-media`; `CORS_ORIGINS` → `https://fsmarketing.pro,https://app.fsmarketing.pro`.
- Route: `hooks.fsmarketing.pro/*` (id `1b65445b0e1246a9a4599796f37056ce`). `workers.dev` disabled for the account script.
- Live results:

| Test | Result |
|---|---|
| `GET /health` · `/live` | 200 `{"status":"ok","service":"fsmarketing-hooks","version":"1.0.0"}` |
| `GET /ready` | 200, checks `idempotency:true`, `archive:true`, `providersConfigured:[]` |
| `GET /version` | 200, `standard: "HillStreet Domain Architecture v1.0.0"` |
| `GET /` | 200 index of providers and endpoints |
| `POST /v1/outbound` | 202 `{"queued":true,"dispatchId":"out_75f1e1b11d76"}`; archived to R2 `events/outbound/out_75f1e1b11d76.json` |
| `POST /v1/inbound/github` (no secret configured) | 503 `provider_not_configured` |
| `POST /v1/inbound/nope` | 404 `unknown_provider` + supported list |
| Signed GitHub delivery (temporary secret) | 202 `received:true, duplicate:false`; archived to `events/inbound/github/2026-12-29/test-delivery-1798505010.json` |
| Replay of same delivery | 200 `duplicate:true` (idempotency working) |
| Tampered signature | 401 `invalid_signature` |
| Stale timestamp | 401 `replay_protection / replay_window_exceeded` |
| Missing signature | 401 `missing_signature` |

The temporary `GITHUB_WEBHOOK_SECRET` was deleted after the test; `fsmarketing-hooks` currently has **zero secrets**, so all inbound providers answer 503 until real secrets are set.

### 4.2 `fsmarketing-web` (new Worker, canonical `www` redirect)

- Source: `workers/web/index.mjs`; config: `wrangler.web.jsonc` (declares `www.fsmarketing.pro` as a custom domain; the account API rejected the domain attachment — see §5 — so it is attached by zone route today).
- Behaviour: `www.` → 301 to apex, path and query preserved, `cache-control: public, max-age=3600`; `/health`, `/live`, `/version`, `/ready` answer 200; all other paths 404 JSON `role: canonical-hostname-redirect`.
- `www` was previously served by `fsmarketing-api` as a custom domain; that attachment was detached so one hostname has one owner.

### 4.3 Repo

- `ccdd10a` — adds the two Workers and their Wrangler configs (local commit).
- `276dd11` — build/docs/deploy hardening (local commit).
- Both commits are **local only**; `origin/main` is still `3d87e9a`.

---

## 5. Outstanding gaps and blockers

| # | Gap | Why it is not done | What unblocks it |
|---|---|---|---|
| 1 | Standard REST paths on `api.fsmarketing.pro` (`/ready /version /docs /openapi.json /v1/*`) | The deployed `fsmarketing-api` source cannot be read back: `GET /accounts/{acct}/workers/scripts/fsmarketing-api/content` returns 405 for the supplied token, and `/versions` exposes metadata only. Editing blind risks breaking a live API. | Either a Cloudflare token with Workers Scripts read/write for that account, or the original source of `fsmarketing-api` (repo/PR), or `wrangler` + dashboard access. |
| 2 | `mcp.fsmarketing.pro` `/ready`, `/version` | Same Worker source unavailable. | as #1 |
| 3 | Inbound webhook providers live | No `GITHUB_/TIKTOK_/ZAPIER_/APIFY_/CLOUDFLARE_WEBHOOK_SECRET` values supplied. | Issue the provider webhook secrets; then `wrangler secret put` / API `PUT /workers/scripts/fsmarketing-hooks/secrets`. |
| 4 | `docs.`, `status.`, `auth.`, `cdn.`, `oauth.` return 522 | DNS records exist (`AAAA 100::`, proxied) but no Worker owns them. | Decide owner per hostname (docs → GitBook/Pages, status → status page) and attach; otherwise delete the dangling records. |
| 5 | `admin.fsmarketing.pro` → Railway 404; `portal.` non-standard | Railway service exists but is not part of the standard. | Decision: keep Railway for admin or move to a Worker; `portal.` needs a documented exception or redirect. |
| 6 | `www` attached by zone route, not custom domain | `POST /accounts/{acct}/workers/domains` → 405 code 10405 with the supplied token. | Attach the custom domain from dashboard/wrangler; then `wrangler.web.jsonc` already matches. |
| 7 | Repo commits unpushed | No GitHub credential with push scope; the GitHub connector exposes issues/PRs/repos only, no file or commit tools. | A fine-grained PAT (`contents:write`) or `gh auth login` on the workstation. |
| 8 | Docker Hub `hillstreet-org/fsmarketing` | Anonymous lookup 404; `hub.docker.com/v2` rejects the PAT without a username. | Docker Hub username for the PAT. |
| 9 | Cloud Run service name | `gcloud beta run services ssh fs-marketing` → service not found; README says `fsmarketing`. Cannot verify from here. | `gcloud run services list --region=asia-southeast1` output, or Cloud Run API credentials. |
| 10 | Staging hostnames (`*.staging.fsmarketing.pro`) | `fsmarketing-api-staging` exists with no DNS. | Same source/token constraint as #1. |
| 11 | `fsmarketing-video-workflow`, `fsmarketing-master-backups-os` | Not inventoried (workflows API not probed). | Cloudflare Workflows read scope. |
| 12 | Security finding | `fsmarketing-api` stores `CLERK_SECRET_KEY` and `LANGFUSE_SECRET_KEY` as `plain_text` instead of `secret_text`. Not changed (would require rewriting bindings on a live Worker). | Approved change window to re-put them as `secret_text` (no rotation needed). |
| 13 | Clerk / Sentry / Notion | No management credentials supplied (Clerk secret key is `plain_text` on the Worker only; no Sentry/Notion token in the secrets table). | Clerk management key, Sentry org auth token + project slug, Notion integration token. |
| 14 | `dist/src/`, `dist/assets/aistudio/` in the local build output | Unexplained extra directories from an earlier build; `dist/` is gitignored. | Clean rebuild (`npm run build`) before any Pages/Workers asset upload. |

---

## 6. Rollback

**`fsmarketing-hooks`** — it is additive and owns only `hooks.fsmarketing.pro`:
1. `DELETE /zones/{zone}/workers/routes/{routeId}` (`1b65445b0e1246a9a4599796f37056ce`).
2. `DELETE /accounts/{account}/workers/scripts/fsmarketing-hooks`.
3. Optional: delete the probe objects `events/inbound/github/2026-12-29/test-delivery-1798505010.json` and `events/outbound/out_75f1e1b11d76.json` from R2 `fsmarketing-media`.
No existing service depended on this Worker; nothing else changes.

**`www` canonical redirect** — this one changed an existing behaviour, so the rollback is explicit:
1. `DELETE /zones/{zone}/workers/routes/{routeId}` (`760f303019f24605b1a4e9d6429d63bc`).
2. Delete the DNS record `www` (`af214d285917b54d5f8d3eec54890153`) — otherwise `www` is a dangling proxy record after the route is gone.
3. Re-attach `www.fsmarketing.pro` to `fsmarketing-api` as a Custom Domain (`POST /accounts/{account}/workers/domains` with `{zone_id, hostname:"www.fsmarketing.pro", service:"fsmarketing-api", environment:"production"}`). Requires a token/dashboard that permits that endpoint — the token used here returns 405, so this step must be done from the dashboard or with wrangler.
4. Delete the `fsmarketing-web` Worker.
Result: restores the pre-session state where `www` served the app HTML directly instead of redirecting to the apex.

**R2 `fsmarketing-media`** — new bucket, empty apart from the probe objects; deleting it does not affect other buckets.

**Repo** — `git reset --hard 3d87e9a` in the local clone drops both local commits; nothing was pushed.

---

## 7. Next actions, in dependency order

1. Provide a Cloudflare token with Workers Scripts read/write (or the `fsmarketing-api` source) → implement `/ready`, `/version`, `/docs`, `/openapi.json` and the `/v1/*` resource routes on the real API Worker, keeping `/api/v1/*` working for backward compatibility.
2. Provide a GitHub PAT with `contents:write` → push `276dd11` + `ccdd10a` and open a PR.
3. Set provider webhook secrets → inbound providers move from 503 to 202.
4. Decide owners for `docs.`, `status.`, `auth.`, `cdn.`, `oauth.`, `admin.`, `portal.` → attach or remove the dangling records.
5. Attach `www` as a real custom domain from dashboard/wrangler → then re-verify 301.
6. Approve moving `CLERK_SECRET_KEY` / `LANGFUSE_SECRET_KEY` to `secret_text`.

---

## Host split + Clerk login (2026-12-29, verified)

| Probe | Result |
|---|---|
| `GET https://fsmarketing.pro/` | 200, `<title>FS Marketing — AI agent team for global trade</title>` (public landing, `site/landing.html`) |
| `GET https://fsmarketing.pro/agents` | 302 → `https://app.fsmarketing.pro/agents` |
| `GET https://fsmarketing.pro/health` | 200 JSON (`fsmarketing-api`, environment `production`) |
| `GET https://app.fsmarketing.pro/` | 200, `<title>Accio Work — AI Business Agent Workspace</title>` (workspace SPA) |
| `GET https://app.fsmarketing.pro/landing.html` | 302 → `https://fsmarketing.pro/` |
| `GET https://api.fsmarketing.pro/health` | 200 |

- `fsmarketing-api` worker (redeployed via `.tools/deploy_api.py`, bindings preserved from the live settings snapshot) now branches on `Host`: apex serves the landing bundle, `app.` serves the workspace SPA, workspace deep links on the apex 302 to `app.fsmarketing.pro`.
- `CLERK_AUTHORIZED_PARTIES` was extended to `https://fsmarketing.pro,https://app.fsmarketing.pro,https://admin.fsmarketing.pro`.
- Clerk instance `clerk.fsmarketing.pro` (production, `ins_3N8dGFftHJiZR9uXj7esOMrk8qS`): `identification_strategies = email_address, oauth_github, oauth_google`; `first_factors = email_code, oauth_google, oauth_github, password`; `phone_number = off`. The login dialog therefore runs the email-code flow through Clerk and states that phone/WeChat are not enabled on the instance.
- Browser check (headless Chromium, live): `window.Clerk.publishableKey = pk_live_Y2xlcmsuZnNtYXJrZXRpbmcucHJvJA`, `frontendApi = clerk.fsmarketing.pro`, Clerk JS `6.50.6`; submitting an invalid identifier surfaces Clerk's `Identifier is invalid.` in the dialog (HTTP 422 from `clerk.fsmarketing.pro/v1/client/sign_ins`, expected); `/sso-callback` renders the handshake view.
- Not verified end-to-end: completing a real sign-in (requires a code sent to a mailbox in the Clerk instance).
