# Open Affiliate — InsForge backend setup

## Verified repository state

GitHub: `master-kanor/open-affiliate` (private).
The actual Railway production service currently uses the GitHub source, SQLite metadata, and persistent `/data` storage.
The InsForge PostgreSQL adapter and `insforge/schema.sql` are currently in feature PR #1, not verified in production.

The InsForge user key is **not** stored in the source tree. Never commit `.insforge/project.json`, database URLs, `.env` files, provider tokens, or generated credential bundles. Rotate any key exposed in chat or logs.

## First-time cloud provisioning

The manual GitHub Actions workflow `.github/workflows/insforge-bootstrap.yml` executes the official InsForge CLI **inside the checked-out repository**. Because a GitHub Actions runner is ephemeral, its generated `.insforge/project.json` is not a persistent developer-machine link and is intentionally excluded from artifacts.

1. Open GitHub repository **Settings → Secrets and variables → Actions → New repository secret**. Configure `INSFORGE_USER_API_KEY` from an unexposed, rotated user key using GitHub's secure form.
2. Open **Actions → InsForge Backend Bootstrap (manual) → Run workflow**, select `inspect`. Download the sanitized `insforge-bootstrap-report` artifact and identify the appropriate existing organization and projects.
3. If an Open Affiliate backend already exists, run `link` with its exact organization and project IDs. Otherwise run `create`, choose the organization ID, and select `ap-southeast` if it is available for the target workload.
4. Download the generated `AGENTS.md` artifact. Read the instructions and generated agent skill paths before running any migrations.
5. The workflow never adds the private InsForge project binding to Git or prints secrets. Creating a project does not automatically migrate existing SQLite data.

## Database and server integration

Use the InsForge CLI to inspect the actual project metadata, existing tables, settings, and connection string *privately*, after the project is linked. The official command for cloud projects is `npx @insforge/cli db connection-string`; its output includes credentials, so do not paste it into public chat, issue descriptions, pull requests, or logs.

Review `insforge/schema.sql` in PR #1 and compare with the live schema. Apply migrations only after a database backup and compatibility review; do not run destructive synchronization automatically.

Once the database is ready:
- Configure `INSFORGE_DATABASE_URL` as a **Railway service variable**, with a TLS-required PostgreSQL URL and read/write access limited to the application's schema.
- Run a staging healthcheck, a real write/read test for a video job, and a restart-persistence test.
- Retain the Railway volume while migrating uploaded media; PostgreSQL job metadata is not a replacement for object storage.
- Implement InsForge Auth JWT verification and per-user authorization separately before replacing the current HTTP Basic Auth.
- Configure InsForge storage, edge functions, schedule policies, retention and backups only after verifying the exact project capabilities, quota, and account permissions.

## Security and deployment gates

Keep the workflow manual; use branch protections and CI for application code. Never run provisioning on untrusted pull requests with an organization-level user key. Require successful integration tests and a rollback plan before swapping Railway production settings. Rotate user keys after bootstrap and preferably use shorter-lived least-privilege service credentials for production runtime operations.

## Status definitions

- **Prepared:** workflow and CLI runner checked into GitHub.
- **Unverified:** InsForge account sign-in, project creation/linking, generated AGENTS.md contents, schema application.
- **Not deployed:** actual InsForge database connection and user authentication in Railway.
