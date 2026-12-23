# FSMarketing Migration and Cutover Runbook

## Safety invariants
- Production Railway remains live and untouched until cutover approval.
- Never delete, truncate, or overwrite the Railway `/data` volume during migration.
- Unknown quota means pause. No paid fallback.
- No production secrets in source control, workflow inputs, logs, or issue comments.

## Preflight
1. Verify Cloudflare account plan and hard-stop billing controls.
2. Verify GitHub Actions included minutes and account/organization spending limits.
3. Reuse the existing APAC D1 database `fsmarketing-db` and R2 bucket `fsmarketing-os`; the Cloudflare account is already at its Workers Free allowance of 10 D1 databases, so do not attempt to create another database. Confirm the account ID, region, current usage, and that the target database is the intended migration target before applying a new migration.
4. Configure Worker secrets using platform secret settings. Apply only additive, versioned D1 migrations; do not reset or recreate the existing database.
5. Verify Clerk issuer, JWKS, authorized parties, and owner/admin claims.
6. Verify Open Connect and Street Agentic AI endpoints and their free-tier policy.
7. Confirm no production DNS or Railway configuration changes are required for the test deployment.

## Data migration
1. Pause new writes only during a separately approved maintenance window.
2. Export SQLite using a consistent database snapshot.
3. Copy media objects without changing originals.
4. Generate SHA-256 checksums and a manifest containing object key, size, checksum, and source job ID.
5. Import products/jobs/assets/audit records into D1 using versioned migrations and batched writes.
6. Upload media to R2 and verify byte count and checksum.
7. Compare source and target record counts; report every mismatch.
8. Resume Railway writes; do not cut over on a partial or inconsistent snapshot.

## Rendering verification
- Use a non-production job with authorized source assets.
- Validate 9:16 dimensions, codec, duration, audio track, captions, output size, and successful download.
- Test duplicate dispatch, cancellation, retry, worker restart, callback replay, and quota pause.
- Do not trigger a GitHub-hosted render if remaining included quota cannot be verified.

## Cutover gates
- All acceptance checklist items in `CLOUDFLARE_MIGRATION_SPEC.md` are complete.
- A rollback rehearsal has been recorded.
- Owner approves the exact cutover window and DNS/API routing change.
- Railway service and volume remain available for rollback until the retention window ends.

## Rollback
1. Disable Cloudflare job dispatch and pause consumers.
2. Restore traffic to the existing Railway origin.
3. Preserve all Cloudflare records and R2 objects for reconciliation.
4. Identify jobs created after the migration snapshot; reconcile by immutable ID.
5. Resume operations only after state and media integrity checks pass.
