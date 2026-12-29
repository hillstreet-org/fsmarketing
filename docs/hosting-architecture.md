# FSMarketing hosting and infrastructure assessment

**Snapshot date:** 2026-12-29  
**Scope:** repository and read-only Cloudflare inventory review. This document is an assessment, not proof that every configured service is operational.

## Decision

Use Cloudflare for static delivery, edge routing, durable object storage and lightweight metadata. Use the existing Google Cloud Run target for containerized API and compute workloads only after its deployed state, identity configuration, trial-credit balance and expiry are verified. Do not create a VM for static images or text. Keep a VM as an exception only when a measured workload requires persistent host-level control.

| Workload | Preferred service | Notes |
| --- | --- | --- |
| Static images, uploaded files and generated media | Existing R2 bucket `fsmarketing-media` | Bind only after checking current object references and access paths. |
| Structured workspace and job metadata | Existing D1 database `fsmarketing-db` | The live database reports eight tables; inspect schema and backups before migrations. |
| API and edge routing | Existing Workers | Reconcile actual Worker domains and routes with repository configuration before changing them. |
| Background orchestration | Existing Queue binding `fsmarketing-jobs` | Confirm consumer, retry and dead-letter behavior before production use. |
| Containerized API / CPU-bound processing | Existing Cloud Run target | Verify live service, IAM, region, billing and health before deployment. |
| Video rendering | Cloud Run Jobs or another explicitly cost-bounded job runner | Benchmark a representative render before enabling concurrency. |
| Static customer interface | Cloudflare Pages or an explicitly selected Worker static-assets deployment | The current live App hostname mapping does not match the Pages-first description in older repository documentation. |

## Repository facts

- The README declares Cloud Run service `fsmarketing`, project `metal-cascade-517904-u7`, region `asia-southeast1`, and an origin URL in `.env.example`.
- The Dockerfile uses Node.js 22, builds the Vite application, and starts `server.ts` on port 3000 using `tsx`.
- The current GitHub Actions workflow validates TypeScript and the Vite build. It previously did not build the Docker image.
- `server.ts` stores workspace state at `data/workspace.json` using local filesystem operations. Cloud Run instance storage is ephemeral; this file must not be treated as durable production storage.
- The Worker configuration file names `fsmarketing-gateway`, while the read-only account inventory did not contain a Worker with that name.

## Read-only Cloudflare findings

The following were observed in the Primary Cloudflare account on 2026-12-29:

- R2 bucket `fsmarketing-media` exists in APAC Standard storage.
- D1 database `fsmarketing-db` exists in APAC and reports eight tables.
- Worker `fsmarketing-api` has a D1 binding named `DB`, a Queue binding named `JOB_QUEUE` for `fsmarketing-jobs`, and an R2 binding named `ASSETS` pointing to `fsmarketing-os` (not `fsmarketing-media`).
- Worker custom domains for `fsmarketing.pro`, `app.fsmarketing.pro`, `api.fsmarketing.pro`, and `mcp.fsmarketing.pro` were associated with `fsmarketing-api`.
- Worker routes include `www.fsmarketing.pro/*` to `fsmarketing-web`, `hooks.fsmarketing.pro/*` to `fsmarketing-hooks`, and MCP routes to `fsmarketing-mcp-gateway`.
- No `fsmarketing-gateway` Worker was found in the script inventory.
- `cdn.fsmarketing.pro` has a proxied DNS placeholder, but the `fsmarketing-media` R2 bucket returned no custom domains.
- `admin.fsmarketing.pro` and `portal.fsmarketing.pro` still point to legacy Railway CNAME targets. Preserve both until replacement routes, sign-in behavior and rollback are tested.
- The account-wide Pages project inventory endpoint returned HTTP 500 / error 8000000. Consequently, this assessment does not claim a fresh Pages project/custom-domain inventory.

These findings indicate configuration drift. They do not authorize changing DNS, Worker bindings, custom domains or existing objects.

## Storage and migration requirements

Before moving workspace persistence:

1. Export and checksum a backup of the existing workspace data and database.
2. Inspect the current D1 schema, migrations and data ownership.
3. Define the D1 schema for structured records and the R2 object-key convention for binary assets.
4. Implement an idempotent import with per-record/object verification.
5. Test reads and writes in a non-production environment.
6. Keep the existing filesystem implementation available for rollback until parity is demonstrated.
7. Cut over only after a reviewed dependency map and restore test.

Never store uploaded files or generated video binaries in D1. Store object metadata and references in D1; store the bytes in R2.

## Cloud Run and credit gates

The repository's Cloud Run project, service and region values are configuration declarations, not proof of a live service. The live `/health` and `/ready` endpoints could not be verified during this assessment.

The user reports that Google Cloud trial credit is available. The connected tools in this session do not expose the Google Cloud Billing trial balance or its expiry date. Before deploying, verify the remaining credit, expiry, billing account, project association, region availability, quotas and any post-trial billing behavior in Google Cloud Console.

A trial credit is a finite allowance, not a guarantee of zero spend after expiry or exhaustion. Do not enable paid fallback, upgrade billing, create a VM, or provision a service as part of this PR.

## Cost and security policy

- Keep AI model routing's existing `monthlyBudget: 0` and `allowPaidFallback: false` policy separate from the one-time Google Cloud trial credit.
- Prefer scale-to-zero Cloud Run services and bounded Cloud Run Jobs where compatible with the workload.
- Set explicit maximum instances, job task counts, retries, timeouts and concurrency only after measuring a representative workload.
- Do not expose secrets in repository files, logs, workflow output or PR descriptions.
- Use Workload Identity Federation for any future GitHub-to-Google Cloud deployment; do not add long-lived service-account keys.
- Production deployment must be a separate, manually approved action after billing and IAM review.

## Rollback

This PR changes repository documentation and CI validation only. Rollback is to revert this PR. It does not change DNS, Pages, Worker domains/bindings, D1, R2 objects, Clerk, Google Cloud resources or production deployments.
