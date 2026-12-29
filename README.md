# FS Marketing (`fsmarketing-app`)

Complete end-to-end AI business workspace built from the full [Accio Work](https://www.accio.com/work) platform blueprint — featuring specialist AI agents, multi-agent group rooms, plugins, skills (`SKILL.md` + `/` command invocation + local skill upload), connectors, knowledge base, bot channels, global sourcing studio, creative brief & UGC studio, all 10 AccioWork trade calculators, the Product Description Generator, and interactive tutorials.

## Project Naming & Deployment Mapping

| Platform / Domain | Target | Config File |
| --- | --- | --- |
| Website / Root | `https://fsmarketing.pro/` | `wrangler.worker.toml` (`cloudflare-worker.js` gateway → 302 to `app.fsmarketing.pro`) + `wrangler.jsonc` (`worker.js` origin proxy for all 12 custom domains) |
| Web App (Cloudflare Pages) | `https://app.fsmarketing.pro/` (`fsmarketing-app`) | `.github/workflows/deploy.yml` (`wrangler pages deploy dist --project-name=fsmarketing-app`) |
| REST API (v1, no `/api` prefix) | `https://api.fsmarketing.pro/v1/` (`/health`, `/ready`, `/version`, `/docs`, `/openapi.json`) | `cloudflare-worker.js` + `server.ts` |
| MCP Streamable HTTP | `https://mcp.fsmarketing.pro/mcp` | `cloudflare-worker.js` + `server.ts` (`GET/POST/DELETE /mcp`) |
| Webhook Gateway | `https://hooks.fsmarketing.pro/v1/inbound/{provider}` & `/v1/outbound` | `cloudflare-worker.js` + `server.ts` |
| Docs / Status | `https://docs.fsmarketing.pro/` · `https://status.fsmarketing.pro/` | `cloudflare-worker.js` |
| GitHub Repository | [`hillstreet-org/fsmarketing`](https://github.com/hillstreet-org/fsmarketing) | `.github/workflows/deploy.yml` |
| Docker Hub Image | `hillstreet-org/fsmarketing:latest` | `Dockerfile` |
| Google Cloud Run Service | `fsmarketing` (`metal-cascade-517904-u7`, `asia-southeast1`) | `Dockerfile` (`PORT=3000`, `/health`) |

## Reference Documentation

- Platform Overview: https://www.accio.com/work
- Tutorials Curriculum: https://www.accio-ai.com/work/tutorial
- Skills Guide (`help-skills`): https://www.accio.com/work/doc?slug=help-skills
- Architecture Blueprint: `docs/architecture.md` (live JSON at `GET /api/rea/blueprint`)

## Included Modules

- **Chat Workspace (`New Task`)**: Agent quick-switcher strip, cascading `+` menu (Files/Photos, Skills, Plugins, Knowledge Base), **`/` slash command** skill picker, thinking mode selector (`Auto` / `Fast` / `Deep`), SSE streaming with collapsible reasoning steps, and `01`–`04` follow-up prompt cards.
- **Agents & Group Rooms**: `My agents` / `Marketplace`, custom agent builder, and sequential multi-agent group collaboration rooms.
- **Plugins, Skills & Connectors**: Install/toggle plugins, manage categorized Skills, **Install Local Skill** (`.md` / `SKILL.md` upload or paste), uninstall custom skills, and configure Commerce / Social Ops / Workspace & DevOps connectors.
- **Trade Tools (`AccioWork` Suite)**:
  - CBM & Volumetric Weight Calculator
  - MOQ & Cashflow Analyzer
  - China → UK Shipping Calculator
  - UK HMRC Import Duty & VAT Calculator
  - Global Import Duty & Landed Tax Calculator
  - Global Shipping Cost Estimator
  - Incoterms 2020 Matrix
  - HS / HTS Code Lookup (with 1-click handoff to UK/Global Duty)
  - Sourcing Cost Analyzer
  - Profit Margin & Break-Even ROAS Calculator
  - Open Accio Product Description Generator (instant offline SEO templates + optional Gemini AI enhancement)
  - Repos & Downloadable `SKILL.md` Playbooks Hub
- **Knowledge Base & Task Outputs**: Upload/index reference docs and promote saved outputs into shared context.
- **Channels**: Telegram, Discord, DingTalk, WeChat, and custom webhook bot routing matrix.
- **Sourcing Studio & Design Expert**: Structured supplier comparison matrix and multilingual UGC script / storyboard generator.
- **Interactive Tutorials**: Trackable 6-module onboarding checklist mirroring `accio.com/work/tutorial`.

## Local Development

```bash
npm install
npm run dev
```

Verify types and build:

```bash
npm run lint
npm run build
```

## Credential Setup (Keep Existing Tokens Intact)

Never commit real secrets and **do not revoke** any existing active tokens. Set the variables from `.env.example` directly in your hosting dashboards:

1. **AI Studio / Server Secrets**: Set `GEMINI_API_KEY` (paid/billing-enabled key required for live Gemini AI calls).
2. **GitHub (`FS Marketing`)**:
   - Repository Variables: `CLOUDFLARE_ACCOUNT_ID`, `DOCKERHUB_USERNAME`
   - Repository Secrets: `CLOUDFLARE_API_TOKEN`, `DOCKERHUB_TOKEN`
3. **Cloudflare Pages (`fsmarketing-app`)**:
   ```bash
   npx wrangler pages deploy dist --project-name=fsmarketing-app
   ```
   For server-side `/v1/*` streaming, `/mcp`, and webhook routes in production, deploy the container to Cloud Run (`fsmarketing`) and route through Cloudflare Worker `fsmarketing-gateway`.
4. **Docker Hub / Cloud Run (`fsmarketing`)**:
   ```bash
   docker build -t hillstreet-org/fsmarketing:latest .
   docker push hillstreet-org/fsmarketing:latest
   ```
5. **Optional Integrations**: Populate `CLERK_PUBLISHABLE_KEY`, `SENTRY_DSN`, `LINEAR_API_KEY`, `NOTION_TOKEN`, and `GITBOOK_API_TOKEN` in host environment settings as needed.

## Security Notes

- All AI calls run server-side inside `server.ts` using `@google/genai`.
- No API keys or OAuth secrets are hardcoded in the repository or exposed in the browser UI.
