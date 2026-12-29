// Publish the built SPA bundle to R2 so the API worker serves it from `site/`,
// then prune stale hashed assets that the new build no longer references.
//
// Usage: node scripts/publish-site.mjs --dir dist --prefix site [--bucket fsmarketing-os] [--dry-run] [--no-prune]
//
// Uses the Cloudflare REST API directly (no wrangler binary needed):
//   PUT    /accounts/{account}/r2/buckets/{bucket}/objects/{key}
//   GET    /accounts/{account}/r2/buckets/{bucket}/objects?prefix=...
//   DELETE /accounts/{account}/r2/buckets/{bucket}/objects/{key}
// Requires CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, extname, sep } from "node:path";

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};
const dir = flag("dir", "dist");
const prefix = flag("prefix", "site").replace(/^\/+|\/+$/g, "");
const bucket = flag("bucket", process.env.R2_BUCKET || "fsmarketing-os");
const dryRun = args.includes("--dry-run");
const prune = !args.includes("--no-prune");
const token = process.env.CLOUDFLARE_API_TOKEN || "";
const account = process.env.CLOUDFLARE_ACCOUNT_ID || "";

if (!token || !account) {
  console.error("CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID are required");
  process.exit(2);
}

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

const encodeKey = (key) => key.split("/").map(encodeURIComponent).join("/");
const r2 = (pathname, init = {}) =>
  fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/r2/buckets/${bucket}${pathname}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...(init.headers || {}) },
  });

function walk(root, base = root) {
  const out = [];
  for (const entry of readdirSync(root)) {
    if (entry === ".DS_Store") continue;
    const full = join(root, entry);
    const info = statSync(full);
    if (info.isDirectory()) out.push(...walk(full, base));
    else out.push({ full, rel: relative(base, full).split(sep).join("/") });
  }
  return out;
}

async function listRemoteKeys() {
  const keys = [];
  let cursor = null;
  for (;;) {
    const query = `prefix=${encodeURIComponent(`${prefix}/`)}&per_page=1000${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`;
    const response = await r2(`/objects?${query}`);
    if (!response.ok) throw new Error(`list failed ${response.status}: ${(await response.text()).slice(0, 200)}`);
    const payload = await response.json();
    const items = payload.result || [];
    keys.push(...items.map((item) => item.key));
    cursor = payload.result_info?.cursor || null;
    if (!cursor || items.length === 0) break;
  }
  return keys;
}

const files = walk(dir);
const failures = [];
let uploaded = 0;

for (const { full, rel } of files) {
  const key = `${prefix}/${rel}`;
  const contentType = TYPES[extname(rel).toLowerCase()] || "application/octet-stream";
  if (dryRun) {
    uploaded += 1;
    continue;
  }
  const response = await r2(`/objects/${encodeKey(key)}`, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body: readFileSync(full),
  });
  if (response.ok) uploaded += 1;
  else failures.push({ key, status: response.status, error: (await response.text()).slice(0, 200) });
}

let stale = [];
let removed = 0;
const removeFailures = [];
if (prune && failures.length === 0) {
  const keep = new Set(files.map(({ rel }) => `${prefix}/${rel}`));
  const remote = await listRemoteKeys();
  // Only hashed build output under assets/ is pruned; anything else in the
  // bucket (site/index.html, site/landing.html, ...) is always part of a build.
  stale = remote.filter((key) => !keep.has(key) && key.startsWith(`${prefix}/assets/`));
  for (const key of stale) {
    if (dryRun) {
      removed += 1;
      continue;
    }
    const response = await r2(`/objects/${encodeKey(key)}`, { method: "DELETE" });
    if (response.ok) removed += 1;
    else removeFailures.push({ key, status: response.status });
  }
}

console.log(
  JSON.stringify(
    {
      bucket,
      prefix,
      dir,
      files: files.length,
      uploaded,
      failed: failures.length,
      failures: failures.slice(0, 5),
      staleFound: stale.length,
      staleRemoved: removed,
      removeFailures: removeFailures.slice(0, 5),
      dryRun,
    },
    null,
    2,
  ),
);
process.exit(failures.length || removeFailures.length ? 1 : 0);
