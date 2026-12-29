# FS Marketing (`fsmarketing-app`) — Architecture & REA Blueprint

GitBook / Notion-ready technical reference modeled after [`morluto/rea`](https://github.com/morluto/rea) structured evidence manifests and the full Accio Work platform (`https://www.accio.com/work`, `https://www.accio-ai.com/work/tutorial`, `https://www.accio.com/work/doc?slug=help-skills`).

## Core Modules

- `src/components/Sidebar.tsx` — Persistent navigation, Agent/Group switcher, More popover, Account menu
- `src/components/ChatWorkspace.tsx` — Agent quick-switcher strip, composer with cascading `+` menu & `/` skill slash command, SSE streaming responses, collapsible reasoning steps, `01`–`04` follow-up actions
- `src/components/AgentsView.tsx` — `My agents` / `Marketplace`, custom agent builder, group creation
- `src/components/PluginsHub.tsx` — `Plugins`, `Skills` (with **Install Local Skill** `SKILL.md` upload and role-based best practices), and `Connectors` (Commerce, Social Ops, Workspace & DevOps)
- `src/components/TradeToolsView.tsx` — All 10 AccioWork open-source calculators, HS-to-duty handoff, Product Description Generator, and Repos/`SKILL.md` Hub
- `src/components/TutorialsView.tsx` — Interactive onboarding walkthrough checklist mirroring `accio-ai.com/work/tutorial`
- `src/components/KnowledgeView.tsx` — Personal Knowledge Base file upload & Task Outputs artifact table
- `src/components/ChannelsView.tsx` — Telegram, Discord, DingTalk, WeChat & custom webhook bots
- `src/components/SourcingView.tsx` — Global sourcing studio with structured factory benchmark tables
- `src/components/DesignView.tsx` — Design Expert creative brief, storyboard & multilingual UGC script generator
- `src/components/MessagesView.tsx` — Unified inbox across agent threads and group rooms
- `src/components/AgentHubView.tsx` — Agent Hub mirror of `https://agenthub.accio-ai.com` (full 790-capability catalogue: 319 agents + 471 skills with client-side search, kind tabs, domain filters and paging; topic taxonomy, Agent-vs-Skill guide, install steps; install/login link out to the live hub). Data: `src/data/agentHub.ts` (metadata + totals) and `src/data/agentHubCards.ts` (card rows, lazy chunk), assets: `public/agenthub/`
- `src/landing/LandingPage.tsx` + `landing.html` — public marketing page for the apex `fsmarketing.pro` (hero, Agent Hub stats, capability cards, workflow, subdomain map); `fsmarketing-api` serves it as `site/landing.html` on the apex host and 302s workspace paths to `app.fsmarketing.pro`
- `src/components/SignedOutLanding.tsx` + `src/components/LoginModal.tsx` + `src/components/SSOCallback.tsx` — pre-login workspace landing, the captured login dialog backed by Clerk (`@clerk/react` v6: email code sign-in/sign-up, Google SSO redirect, `/sso-callback` handshake), and the Clerk-backed sign-out; `src/lib/clerkConfig.ts` holds the publishable key

## Server API (`server.ts`)

| Endpoint | Method | Purpose |
| --- | --- | --- |
| `/api/health` | GET | Container & uptime readiness probe |
| `/api/workspace` | GET / PUT | Persist workspace JSON state (`data/workspace.json`) |
| `/api/chat/stream` | POST | Single-agent SSE stream via Gemini Interactions API |
| `/api/group/stream` | POST | Multi-agent sequential group room SSE stream |
| `/api/sourcing/compare` | POST | Structured supplier benchmark JSON |
| `/api/design/generate` | POST | Creative brief & UGC script markdown |
| `/api/description/generate` | POST | SEO product listing generator (ClawHub skill) |
| `/api/channels/test` | POST | Bot webhook & pairing validation |
| `/api/rea/blueprint` | GET | Structured architecture manifest JSON |
| `/mcp` | GET / POST | Streamable HTTP MCP JSON-RPC 2.0 endpoint (`calculate_cbm`, `calculate_uk_duty`, `get_fsmarketing_domains`) |

## Domain & Deployment Naming (`fsmarketing.pro`)

1. **GitHub (`hillstreet-org/fsmarketing`)** — push to `main` runs `.github/workflows/deploy.yml`: `verify` (lint, build, Docker build) → `dockerhub` → `cloudflare-edge` (deploys `fsmarketing-docs` and `fsmarketing-status` when `DEPLOY_CF_WORKER=true`).
2. **Root (`https://fsmarketing.pro`)** — `fsmarketing-api` custom domain; serves the Accio Work SPA bundle published from R2 (`site/` prefix).
3. **Web App (`https://app.fsmarketing.pro`)** — same Worker; the SPA calls its same-origin `/api/*` backend implemented in `workers/api/spa-api.mjs` (KV workspace, SSE chat, generators).
4. **API (`https://api.fsmarketing.pro`)** — `workers/api/entry.mjs` wraps the production bundle and adds the standard surface; `/v1/*` maps to the bundle's `/api/*`.
5. **MCP (`https://mcp.fsmarketing.pro/mcp`)** — zone route `mcp.fsmarketing.pro/*` → `fsmarketing-mcp-gateway` (Clerk JWT) → `fsmarketing-mcp`.
6. **Webhooks (`https://hooks.fsmarketing.pro`)** — `fsmarketing-hooks` verifies signatures, enforces replay window + KV idempotency, archives to R2 `fsmarketing-media`.
7. **Docs / Status** — `fsmarketing-docs` renders the live OpenAPI document; `fsmarketing-status` probes all six services (public fetch, with service bindings for hooks and docs).
8. **Admin / Auth / OAuth / CDN** — one edge worker `fsmarketing-web` (zone routes for `admin.`, `auth.`, `oauth.`, `cdn.` plus the `www` redirect): admin console at `/`, Clerk sign-in redirect at `auth.`, OAuth discovery + authorize redirect at `oauth.`, and public media delivery from R2 `fsmarketing-media` (`media/` and `public/` prefixes only; webhook archives stay private).
9. **Removed** — Railway (`admin.`, `portal.` records), the Cloud Run origin proxy, the `fsmarketing-gateway` legacy gateway, and the duplicate `mcp.*` path routes + `mcp` custom domain on `fsmarketing-api`.

## Notes & Boundaries

- External SaaS accounts (Alibaba.com, 1688, Shopify, Clerk, Linear, Sentry, Notion, GitBook, GitHub, Docker Hub, Cloudflare) require user-owned credentials and are never hardcoded into source code.
