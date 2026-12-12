# FSMarketing — deployment and security

## Service map

- GitHub: `hillstreet-org/fsmarketing` — canonical source and CI
- Railway: `affiliate-video-factory` project / `affiliate-video-web` service — Python app and FFmpeg renderer
- Railway volume: `/data` — SQLite, uploaded images and generated video
- Docker Hub: `hillstreetorg/fsmarketing:latest` — target image registry
- Cloudflare Pages: target future static dashboard; the present FastAPI app **cannot** run on Pages
- InsForge: proposed primary Postgres/Auth/Storage backend; not connected or migrated
- Sentry: `hillstreet/fsmarketing` Python project; production DSN is held in Railway `web` service environment; sensitive request data remains disabled and tracing defaults to zero.
- Linear: proposed issue workflow; not yet linked
- Databricks: optional analytics only; not necessary for video rendering

## Automation

On pull requests: Python tests, Docker build, container health and authentication checks.
On pushes to main: same validation; Railway source integration may build automatically.
On signed-off semantic version tags (vMAJOR.MINOR.PATCH): GitHub release notes are generated.
Production auto-merge, automatic code-fixing agents, Docker Hub publishing, DNS changes, and production migrations are **not enabled** without scoped credentials and verified checks.

## Cloudflare deployment design

Use a static client on Cloudflare Pages (future `frontend/` directory) with its API pointed to Railway or a protected Cloudflare-proxied domain. Do not upload the Python server or Dockerfile to Pages. A real owned hostname must be selected before DNS records are modified.

## Secrets

Use repository/environment secrets for Docker Hub username/access token, Sentry DSN, InsForge service account keys, and Railway deployment credentials. Use a secret manager; never commit tokens. Rotate the previous temporary Railway app password after onboarding.

## Database transition

The current service stores jobs in SQLite. Moving to InsForge requires a **new Postgres adapter**, schema migrations, Auth integration and a data migration with backup/rollback. Do not replace `DATA_DIR` or delete the Railway volume until a tested migration completes.

## Operational limitations

The initial worker is an in-process daemon thread. It can lose in-progress jobs on restarts, and the app is not yet multi-replica safe. Replace with durable queued workers before calling production self-healing complete. The default eSpeak narration is robotic and not AI-generated UGC.
