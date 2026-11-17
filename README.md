# Open Affiliate

Open-source, self-hosted affiliate short-form video rendering and production application.

## Current capabilities
- Authenticated product image intake with product description and disclosures
- FFmpeg 720×1280 videos, three variations, locally rendered narration
- Job progress dashboard and MP4 downloads
- GitHub Actions Python tests, Docker build and container smoke tests
- Railway Docker deployment with attached 1GB persistent volume

## Deployment
- Source: https://github.com/master-kanor/open-affiliate
- Railway application: https://affiliate-video-web-production.up.railway.app
- Sentry project: https://hillstreet.sentry.io/projects/open-affiliate/
- Configuration detail: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)

## Limitations
The initial app is not a full AI UGC engine, AI-powered script generator, visual timeline editor, TikTok API publisher, or real-time analytics platform. InsForge migration, Cloudflare Pages, Docker Hub publishing and credentials are still pending verification. All claims and media rights must be reviewed before commercial use.

## Local run
Install Python 3.12, FFmpeg, eSpeak NG, and DejaVu fonts, then run:

```bash
python -m pip install -r requirements.txt
APP_PASSWORD='replace-with-long-random-secret' DATA_DIR=./data uvicorn main:app --host 127.0.0.1 --port 8080
```

Never commit environment credentials; maintain backups of data volumes. Hosted compute may incur charges.
