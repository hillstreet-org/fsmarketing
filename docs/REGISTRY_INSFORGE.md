# Historical: InsForge backend proposal

**Retired for the current migration.** This document records an earlier InsForge project and proposal. The selected target is Cloudflare Workers/D1/R2; do not provision, connect, or migrate production data to InsForge. The legacy project is left untouched, and this file is retained for audit history.

## Actual infrastructure at 2026-11-17

- Source: `hillstreet-org/fsmarketing` (GitHub)
- Railway: project `0fab8756-fa2a-4c9b-8124-3c2ae4a3c24a`, service `de49c808-0f29-4fb1-bd10-77e12c926ca4`
- Railway currently deploys from GitHub `main` and retains a 1 GB persistent volume at `/data`.
- Intended Docker Hub image: `docker.io/hillstreetorg/fsmarketing:latest`
- InsForge project **created and linked**: project ID `0720eca9-bdbc-467b-9519-e0e5070d669a` in the existing HillStreet organization, backend `https://m7cn8n88.ap-southeast.insforge.app`.
- Database migration succeeded via [GitHub Actions run #44059251118](https://github.com/master-kanor/open-affiliate/actions/runs/44059251118), verifying all ten application tables. Railway is **not yet connected** to InsForge.

## Publishing image on every verified main push

The `docker-publish.yml` workflow validates tests and smoke-tests the container before publishing. On main, it tags `latest` and a short commit SHA. On semantic version tags, it additionally tags that release version.

GitHub repository secrets required:
- `DOCKERHUB_USERNAME`: authorized account with write permission to `hillstreetorg/fsmarketing`
- `DOCKERHUB_TOKEN`: least-privilege Docker Hub personal or organization access token with repository push permission

If either secret is absent, **building and smoke testing still run**, but publishing is skipped with a GitHub Actions notice. Store secrets in GitHub Actions Secrets / approved credential vault, not in this repository.

Do not switch Railway source to Docker Hub until the first image push succeeds, you have verified the image digest, and Railway image pull/healthcheck succeeds in a staging environment. Changing production source prematurely will cause an outage.

## InsForge PostgreSQL

The dedicated InsForge cloud project exists and its versioned schema migration is applied. Obtain its direct PostgreSQL connection URL through the official dashboard / CLI on a trusted secret-handling surface. Add `sslmode=require`. The full URL includes a privileged database password: **server-side only**.

Set `INSFORGE_DATABASE_URL` in Railway (not GitHub source or browser) once the InsForge project is provisioned. The application will use the migrated `public.jobs`, `public.studio_settings`, `public.api_tokens`, and `public.mcp_integrations` tables; PostgreSQL startup checks schema presence and does not create schemas. Without the variable, it uses the SQLite file on the Railway volume. The authoritative schema is the applied `migrations/20261117094000_open-affiliate-base.sql` file on `main`. Do not use the retired `insforge/schema.sql` draft.

**Important**: Authentication is still HTTP Basic Auth. Do not claim InsForge OAuth, JWT validation, social login, Storage, or Edge Functions are integrated merely because PostgreSQL is configured. Implement server-side JWT verification and per-user authorization before replacing Basic Auth.

## Renderer and persistence

The current renderer is image-backed FFmpeg with offline eSpeak narration and three variations. It does not generate real UGC actors, lip-sync, or professional voice clones. Final MP4 files and source assets remain on the Railway volume; PostgreSQL only stores job metadata until an InsForge storage adapter is implemented.

## Promotion, safety, and recovery

Do not auto-merge untested code or auto-apply database migrations. Require passing CI and staging smoke checks before production promotion. Avoid automatic posting of undisclosed affiliate promotions. Roll back to the previous verified image digest when a deployment fails.
