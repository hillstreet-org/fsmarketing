# FSMarketing

Merge of open-affiliate, open-video-editor, and free247editor repositories.

## Overview

FSMarketing is a unified platform combining affiliate short-form video rendering, personal AI video editing, and agent skill integration capabilities.

## Components

### FSMarketing Renderer (legacy)
- Self-hosted affiliate short-form video rendering and production application
- Authenticated product image intake with product description and disclosures
- FFmpeg 720×1280 videos, three variations, locally rendered narration
- Job progress dashboard and MP4 downloads
- GitHub Actions Python tests, Docker build and container smoke tests
- Railway Docker deployment with attached 1GB persistent volume

### Open Video Editor (legacy)
- Free, open-source personal AI video editor that runs inside AI coding agents
- Drop in a raw video and say **"edit this"** to get a cut, captioned edit with motion graphics, zoom-ins, and sound
- Give notes in plain words; lasting notes become rules it follows on future edits
- Supports vertical 9:16 for Reels/TikTok/Shorts and horizontal for YouTube
- Cuts, captions, hooks, motion graphics, camera work, color, sound, and style learning

### Free247Editor (skill)
- Agent skill for free AI video editing via Claude Code, Codex, Cursor, Antigravity, and other agents
- Single `.agents/skills/free247editor/SKILL.md` file shared across all agent platforms
- One-prompt setup: paste setup text into any agent folder
- Drop in a raw video and say **"edit this"** for captioned edits with motion graphics
- Notes saved as rules in `my-rules.md` applied on every future edit
- Supports vertical 9:16 (Reels/TikTok/Shorts) and horizontal (YouTube)

## Features

### Affiliate Rendering
- Product image intake with disclosures
- FFmpeg-based video rendering at 720×1280 with three variations
- Local narration generation
- Job progress tracking and MP4 downloads

### AI Video Editing
- Natural language editing commands ("edit this")
- Automatic captioning with word-by-word highlighting
- Motion graphics and animated overlays (HyperFrames + GSAP)
- Camera zoom-ins and reframing
- Color grading (natural, warm, cool, B&W, orange and teal)
- Sound effects and music bed from `my-sounds` folder
- Style learning from user notes saved in `my-rules.md`

## Setup

### Prerequisites
- AI coding agent (Claude Code, Codex, Cursor, Antigravity, Gemini CLI, GitHub Copilot agent mode, Windsurf)
- Node.js 22+, Git, FFmpeg, Chrome
- Groq API key (for transcription) or local faster-whisper
- About 1 GB of disk space

### Installation
```bash
git clone https://github.com/hillstreet-org/fsmarketing.git
```

### One-prompt setup (for agent skills)
Open your agent in any folder and paste:

```text
Set up free247editor for me. Clone https://github.com/hillstreet-org/fsmarketing.git into my
Documents folder (install Git first if it is missing, after asking me). Then follow the
"start" steps in its skill, .agents/skills/free247editor/SKILL.md: run node setup.mjs from
that folder, install anything it reports missing after asking me, help me choose free
transcription (a Groq key, which you get for me if you have browser tools such as Claude in
Chrome, or local faster-whisper), open the test video, and walk me through style setup. When
you finish, tell me the full path of the inbox folder and remind me to open my agent in the
free247editor folder from now on.
```

From then on, open your agent in the `free247editor` folder so it finds the skill.

## Authentication

- Customer portal: https://fsmarketing.pro with Clerk sign-in, sign-up, organizations, membership, invitations, and organization roles (`org:admin`, `org:member`).
- Owner/admin portal: https://admin.fsmarketing.pro; platform access uses verified Clerk `public_metadata.role` `owner` or `admin`, with organization administration through `org:admin`.
- Existing HTTP Basic authentication (`APP_PASSWORD`, `APP_USER`, default user `admin`) remains supported as an additive fallback. `/studio`, FSMarketing rendering APIs, and admin APIs accept either verified Clerk admins or valid Basic credentials. The legacy FastAPI `/mcp` endpoint is read-only and is not the target agent transport; see the Cloudflare API/MCP status below.
- Configure matching Clerk development or production keys. FSMarketing needs `CLERK_SECRET_KEY`; the separate portals need `VITE_CLERK_PUBLISHABLE_KEY`. Set `CLERK_AUTHORIZED_PARTIES` to the customer, admin, portal, and accounts origins. `CUSTOMER_PORTAL_URL` points to the rendered customer app proxied at `https://fsmarketing.pro`.
- State-changing Basic/Clerk admin requests retain the `X-FSMarketing-Request` CSRF header and same-origin checks.

## Deployment

- Source: https://github.com/hillstreet-org/fsmarketing
- Configuration: See DEPLOYMENT.md for detailed setup
- Cloudflare REST/MCP API: See [docs/API_AND_MCP.md](docs/API_AND_MCP.md). The Worker endpoint is implemented on the feature branch but is not deployed; `fsmarketing.pro` still serves the legacy Railway app.

## Limitations
- Initial app is not a full AI UGC engine, visual timeline editor, TikTok API publisher, or real-time analytics platform
- All claims and media rights must be reviewed before commercial use
- Hosted compute may incur charges

## License
MIT. See LICENSE.
