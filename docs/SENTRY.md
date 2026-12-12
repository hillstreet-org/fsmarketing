# Optional Sentry monitoring

This repository is a FastAPI/SQLite/FFmpeg/eSpeak renderer. It does not call an AI model, implement an agent framework, or maintain chat sessions. Ordinary request/render spans are intentionally not labelled gen_ai. Render job IDs are not conversation IDs. Agent Tracing and Conversations are NOT implemented by this change.

## Current code

- One pinned Python SDK (2.77.0), initialized before FastAPI construction.
- Explicit FastAPI/Starlette/threading integrations; automatic unrelated integrations disabled.
- Empty SENTRY_DSN means no initialization or exports. Default trace sample rate is zero.
- Destination guard accepts only the supplied hillstreet/fsmarketing project and ingest host. Never copy this project's DSN into open-connect/open-system/Affidavit.
- Per-render isolated scopes and ordinary job transactions; only opaque UUID job IDs are tagged. Caught worker failures are reported without changing SQLite failure handling.
- Sensitive collection is explicitly disabled: user identity, headers, cookies, query values, HTTP bodies, locals/source context and AI inputs/outputs. Logs disabled. Allowlisted before-send callbacks remove request data, breadcrumbs, extra data, raw exception values, subprocess arguments/stderr, span descriptions/data and uploaded-product/media content. Diagnostic error types/locations remain; full error strings are deliberately unavailable.

## Runtime configuration

- Sentry project: `hillstreet/fsmarketing` (Python), created 2026-12-12.
- Project ID: `4512586884120576`; ingest host: `o4512041160015872.ingest.us.sentry.io`.
- The production Railway `web` service stores the DSN in `SENTRY_DSN`; never commit or print it.
- Keep `SENTRY_TRACES_SAMPLE_RATE=0` unless an explicit sampling budget is approved. Use `SENTRY_ENVIRONMENT=production` and a release identifier for deployments.
- After rollout, verify the service health endpoint and use one controlled synthetic event to confirm ingestion. Do not send real customer data.

## Agent Tracing and Conversations prerequisite

Identify the runtime that actually owns model calls and its provider/framework, then use its official Sentry integration (one span producer per runtime). Keep the same opaque conversation ID across genuine turns, setting it before each AI operation using the SDK's scoped conversation API. Do not fabricate model names, token counts, conversations or gen_ai spans around the renderer. Preserve privacy controls; content-free monitoring will not show full prompt/response transcripts or readable input-derived conversation titles.

## Verification

Run pytest and compileall with SENTRY_DSN unset and temporary DATA_DIR. Tests use memory-only transports, never real provider/Sentry requests. Docker must copy monitoring.py alongside main.py; the network-disabled container smoke verifies startup and /health.

References:
- https://skills.sentry.dev/agent-tracing
- https://docs.sentry.io/platforms/python/agent-tracing/
- https://docs.sentry.io/platforms/python/data-management/data-collected/
- https://docs.sentry.io/product/agents/conversations/
- https://sentry.io/agent-handoff.md
- https://docs.sentry.io/ai/agent-plugin/
