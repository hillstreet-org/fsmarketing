# FS Marketing (`fsmarketing-app`)

Complete end-to-end AI business workspace built from the full [Accio Work](https://www.accio.com/work) platform blueprint — featuring specialist AI agents, multi-agent group rooms, plugins, skills (`SKILL.md` + `/` command invocation + local skill upload), connectors, knowledge base, bot channels, global sourcing studio, creative brief & UGC studio, all 10 AccioWork trade calculators, the Product Description Generator, and interactive tutorials.

## Project Naming & Deployment Mapping

| Platform / Domain | Target | Served by |
| --- | --- | --- |
| Public landing page | `https://fsmarketing.pro/` | `fsmarketing-api` custom domain — serves `site/landing.html` from R2 (Vite `landing.html` entry); workspace deep links 302 → `app.fsmarketing.pro` |
| Canonical `www` | `https://www.fsmarketing.pro/` → 301 apex | `fsmarketing-web` (`wrangler.web.jsonc`, zone route) |
| Web App (platform) | `https://app.fsmarketing.pro/` | `fsmarketing-api` custom domain — `site/index.html` SPA + same-origin `/api/*` backend; `/landing.html` 302 → apex |
| REST API (v1, no `/api` prefix) | `https://api.fsmarketing.pro/v1/` (`/health`, `/ready`, `/version`, `/docs`, `/openapi.json`, `/v1/auth`) | `wrangler.api.jsonc` → `fsmarketing-api` (`workers/api/entry.mjs` + `index.js` + `spa-api.mjs`) |
| MCP Streamable HTTP | `https://mcp.fsmarketing.pro/mcp` | `wrangler.mcp-gateway.jsonc` → `fsmarketing-mcp-gateway` (zone route `mcp.fsmarketing.pro/*`) → `fsmarketing-mcp` |
| Webhook Gateway | `https://hooks.fsmarketing.pro/v1/inbound/{provider}` & `/v1/outbound` | `wrangler.hooks.jsonc` → `fsmarketing-hooks` (KV idempotency + R2 archive) |
| Docs | `https://docs.fsmarketing.pro/` | `wrangler.docs.jsonc` → `fsmarketing-docs` |
| Status | `https://status.fsmarketing.pro/` (`/api/status`) | `wrangler.status.jsonc` → `fsmarketing-status` (service bindings to hooks + docs) |
| Admin | `https://admin.fsmarketing.pro/` | `fsmarketing-web` (role `admin`) — operations console linking every standard endpoint |
| Auth | `https://auth.fsmarketing.pro/` | `fsmarketing-web` (role `auth`) — 302 to Clerk hosted `accounts.fsmarketing.pro/sign-in` |
| OAuth | `https://oauth.fsmarketing.pro/` | `fsmarketing-web` (role `oauth`) — `/.well-known/oauth-authorization-server` + `/authorize` → Clerk |
| CDN | `https://cdn.fsmarketing.pro/` | `fsmarketing-web` (role `cdn`) — R2 `fsmarketing-media`, only `media/` and `public/` keys |
| GitHub Repository | [`hillstreet-org/fsmarketing`](https://github.com/hillstreet-org/fsmarketing) | `.github/workflows/deploy.yml` (`verify` → `dockerhub` → `cloudflare-edge`) |
| Docker Hub Image | `hillstreet-org/fsmarketing:latest` | `Dockerfile` |
| Google Cloud Run | not used for serving — Railway and the legacy Cloud Run origin proxy were removed | `server.ts` is retained as the local/Node runtime reference |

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
- **Agent Hub (`Agent Hub` in the More menu)**: In-app mirror of [agenthub.accio-ai.com](https://agenthub.accio-ai.com) — the Accio Agent & Skill marketplace. Ships the full catalogue captured on 2026-12-29 from the hub's public listing API — 790 capabilities (319 agents + 471 skills) with author, version, download counts and category labels — plus hero search with hot terms, the 3 value propositions, topic-recommendation taxonomy, the Agent-vs-Skill comparison table, install steps, and provenance/legal notes. Filtering, kind tabs (all/agents/skills), domain filters, paging and search run client-side over the mirrored cards; install and login link out to the live hub. Source data: `src/data/agentHub.ts` (metadata + totals) and `src/data/agentHubCards.ts` (790 card rows, lazy-loaded as its own chunk), both generated by `.tools/gen_agenthub_data.py`; view: `src/components/AgentHubView.tsx`, assets: `public/agenthub/`.
- **Public landing page (`fsmarketing.pro`)**: Vite `landing.html` entry (`src/landing/LandingPage.tsx`) — hero, 790/319/471 Agent Hub stats, six capability cards, workflow steps, the subdomain map and CTAs into `https://app.fsmarketing.pro`. Served by `fsmarketing-api` from R2 `site/landing.html` when the Host is the apex; every other path on the apex 302s to the workspace host (`/agents` → `https://app.fsmarketing.pro/agents`), while `/health`, `/ready`, `/version`, `/docs`, `/openapi.json`, `/v1/*`, `/api/*`, `/mcp/*` keep their service semantics.
- **Signed-out landing & Clerk login dialog**: the pre-login `/work/app` screen captured on 2026-12-29 (zh-CN) — greeting, `Accio 助手` card stack, composer, 28-chip category rail, 4 sourcing starter prompts, AI disclaimer; the sidebar shows `登录即可获得每日免费额度` + `登录 / 注册`. The login dialog mirrors the captured `NewMainSignIn` panel (banner carousel, `手机号登录 / 邮箱登录 / 微信登录` tabs, SSO icons, terms links) and is backed by **Clerk** (`@clerk/react` v6 / Core 3, instance `clerk.fsmarketing.pro`, publishable key `pk_live_Y2xlcmsuZnNtYXJrZXRpbmcucHJvJA`): email tab runs `signIn.create → emailCode.sendCode → emailCode.verifyCode → finalize`, falls back to `signUp.create → verifications.sendEmailCode → verifyEmailCode → finalize` when the identifier is unknown; the Google icon runs `signIn.sso({ strategy: 'oauth_google' })` with `/sso-callback` handled by `HandleSSOCallback`; the phone and WeChat tabs state that the Clerk instance has those strategies disabled. Sign-in state comes from `useAuth()`; the account popover's Sign out calls `signOut()`. Views: `src/components/SignedOutLanding.tsx`, `src/components/LoginModal.tsx`, `src/components/SSOCallback.tsx`, `src/lib/clerkConfig.ts`.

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
