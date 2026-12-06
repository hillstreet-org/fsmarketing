# FSMarketing

Merge of open-affiliate and open-video-editor repositories.

## Overview

FSMarketing is a unified platform combining affiliate short-form video rendering and personal AI video editing capabilities.

## Components

### Open Affiliate (legacy)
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

## Features

### Affiliate Rendering
- Product image intake with disclosures
- FFmpeg-based video rendering at 720×1280 with three variations
- Local narration generation
- Job progress tracking and MP4 downloads

### AI Video Editing
- Natural language editing commands ("edit this")
- Automatic captioning with word-by-word highlighting
- Motion graphics and animated overlays
- Camera zoom-ins and reframing
- Color grading and sound bed generation
- Style learning from user notes

## Setup

### Prerequisites
- AI coding agent (Claude Code, Codex, Cursor, Antigravity, etc.)
- Node.js 22+, Git, FFmpeg, Chrome
- Groq API key (for transcription) or local faster-whisper
- About 1 GB of disk space

### Installation
```bash
git clone https://github.com/hillstreet-org/fsmarketing.git
# Then follow the skill setup in .agents/skills/free247editor/SKILL.md
```

## Deployment

- Source: https://github.com/hillstreet-org/fsmarketing
- Configuration: See DEPLOYMENT.md for detailed setup

## Limitations
- Initial app is not a full AI UGC engine, visual timeline editor, TikTok API publisher, or real-time analytics platform
- All claims and media rights must be reviewed before commercial use
- Hosted compute may incur charges

## License
MIT. See LICENSE.
