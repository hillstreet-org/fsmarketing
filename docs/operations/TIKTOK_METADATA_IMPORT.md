# Authorized TikTok metadata intake

FSMarketing supports importing metadata for a public TikTok video through TikTok's official oEmbed endpoint. This is **not a video downloader**.

## Scope and rights

- Submit only a canonical public URL: `https://www.tiktok.com/@creator/video/VIDEO_ID`.
- Confirm that you own the video or have permission to use it.
- The Worker requests only the official oEmbed metadata endpoint.
- It stores the video URL, title, creator name, thumbnail URL and rights-confirmation provenance.
- It does not fetch, proxy, store, or export the video file; it does not use session cookies, scrape TikTok pages, resolve short links, or bypass platform controls.
- Imported records start in `needs_review`. Review all claims, creator attribution and media rights before any reuse.
- This feature does not create affiliate links, tag products, enroll accounts, or publish content.

## API

All endpoints require an authenticated FSMarketing owner/admin or organization admin session.

### Import metadata

`POST /api/v1/imports/tiktok`

JSON body:

```json
{
  "url": "https://www.tiktok.com/@creator/video/123456789",
  "rights_confirmed": true
}
```

The response includes the product record and `media_downloaded: false`. Existing imports of the same video within the organization return the existing record.

Short URLs, noncanonical paths and other hosts are rejected. If TikTok's oEmbed endpoint is unavailable, the import fails closed; no alternate scraping method is attempted.

### Export product records

- JSON: `GET /api/v1/exports/products?format=json`
- CSV: `GET /api/v1/exports/products?format=csv`
- Optional row cap: `limit=1..1000` (default 500).

Exports are organization-scoped, include source provenance and review state, and are returned as downloads. CSV cells are quoted and formula-leading values are neutralized.

## Zero-spend behavior

The import performs one bounded metadata request and one D1 write batch. It does not write media to R2, dispatch a Queue job, run FFmpeg, or invoke an AI model. R2 remains disabled unless a separately reviewed deployment configuration enables it.
