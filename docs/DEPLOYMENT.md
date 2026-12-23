# FSMarketing — deployment and security

## Service map

- GitHub: `hillstreet-org/fsmarketing` — canonical source and CI
- Railway: `affiliate-video-factory` project / `affiliate-video-web` service — current production Python app and FFmpeg renderer
- Railway volume: `/data` — current production SQLite, uploaded images, and generated video; do not change during migration
- Docker Hub: `hillstreetorg/fsmarketing:latest` — image registry; GitHub publishing requires working Actions runners and Docker Hub secrets
- Cloudflare: target Worker API, existing D1 database `fsmarketing-db`, R2 buckets, and queues; the Worker is not deployed and the existing production domain is not routed to it
- Cloudflare Pages: optional static dashboard only; the present FastAPI app **cannot** run on Pages
- InsForge: legacy proposal/project recorded in [REGISTRY_INSFORGE.md](REGISTRY_INSFORGE.md); not part of the selected target and not connected to Railway
- Sentry: `hillstreet/fsmarketing` Python project; production DSN is held in Railway `web` service environment; sensitive request data remains disabled and tracing defaults to zero.
- Linear: not connected to the current coding-agent session
- Databricks: optional analytics only; not necessary for video rendering

The Cloudflare account already has ten D1 databases, so do not create another one. A read-only D1 query on 2026-12-24 was rejected because the account had exhausted its daily free-tier row-read allowance; remote schema validation and migration application must wait until the quota resets.

## Automation

On pull requests: Python tests, Docker build, container health and authentication checks.
On pushes to main: same validation; Railway source integration may build automatically.
On signed-off semantic version tags (vMAJOR.MINOR.PATCH): GitHub release notes are generated.
Production auto-merge, automatic code-fixing agents, Docker Hub publishing, DNS changes, and production migrations are **not enabled** without scoped credentials and verified checks.
The latest GitHub Actions runs failed before starting any job steps because the organization did not start runners; local checks do not replace restoring the GitHub Actions billing/spending limit.

## Cloudflare deployment design

Use the existing `cloudflare/` Worker package for the REST API and stateless Streamable HTTP MCP endpoint. Reuse the existing D1/R2/queue resources; do not create duplicate databases or change production DNS. Do not upload the Python server or Dockerfile to Pages. See [API_AND_MCP.md](API_AND_MCP.md) and the [migration specification](architecture/CLOUDFLARE_MIGRATION_SPEC.md).

Cloudflare inventory verified 2026-12-24: the staging R2 bucket exists, and `fsmarketing-staging-jobs` exists but has no producer or consumer bindings. All ten account D1 slots are occupied, with no dedicated FSMarketing staging D1. Wrangler's staging dry-run confirms that D1 and queues are not configured for that environment. Do not bind production or another project's database into staging; staging deployment remains blocked until isolated database capacity is available.

## Secrets

Use repository/environment secrets for Docker Hub username/access token, Cloudflare Worker credentials, Clerk Worker configuration, Open Connect, and Sentry. The existing Railway production secrets stay in Railway until the rollback window ends. Use a secret manager; never commit tokens.

## Database transition

The current production service stores jobs and media on the Railway volume. The target is Cloudflare D1/R2, using additive migrations and a verified backup/import/rollback plan. Do not replace `DATA_DIR`, delete the Railway volume, or cut production traffic until every migration and cutover gate passes.

## Operational limitations

The Railway renderer still uses an in-process daemon thread. The Cloudflare queue consumer deliberately pauses jobs with `REMOTE_RENDERER_NOT_CONFIGURED`; the Worker does not render video. The default Railway eSpeak narration is robotic and not AI-generated UGC. Keep rendering disabled on Cloudflare until a quota-verified free renderer and callback path pass staging tests.
