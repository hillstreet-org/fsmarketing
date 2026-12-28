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

## Domain & Deployment Naming (`fsmarketing.pro` / `fsmarketing-app`)

1. **GitHub (`hillstreet-org/fsmarketing`)** — Push to `main` to run `.github/workflows/deploy.yml` (`verify` → Docker Hub, Cloudflare Pages `fsmarketing-app`, and optional Cloudflare Worker gateway).
2. **Root (`https://fsmarketing.pro`)** — Routed via `wrangler.worker.toml` → `https://app.fsmarketing.pro`.
3. **Web App (`https://app.fsmarketing.pro`)** — Cloudflare Pages project `fsmarketing-app` (`wrangler.toml`).
4. **API (`https://api.fsmarketing.pro`)** — Proxied by `cloudflare-worker.js` to your Cloud Run / Docker origin (`ORIGIN_URL`).
5. **MCP (`https://mcp.fsmarketing.pro/mcp`)** — Proxied by `cloudflare-worker.js` directly to origin `/mcp`.
6. **Docker Hub & Google Cloud Run (`fsmarketing-app`)** — Build with `Dockerfile` (listens on `PORT=3000`, exposes `/api/health` and `/mcp`).
7. **Clerk / Sentry / Linear / Notion / GitBook** — Configure credentials through environment variables documented in `.env.example` without revoking active tokens.

## Notes & Boundaries

- External SaaS accounts (Alibaba.com, 1688, Shopify, Clerk, Linear, Sentry, Notion, GitBook, GitHub, Docker Hub, Cloudflare) require user-owned credentials and are never hardcoded into source code.
