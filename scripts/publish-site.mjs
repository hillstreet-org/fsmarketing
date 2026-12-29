// Publish the built SPA bundle to R2 so the API worker serves it from `site/`.
//
// Usage: node scripts/publish-site.mjs --dir dist --prefix site [--bucket fsmarketing-os] [--dry-run]
//
// Requires CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID in the environment
// (or a logged-in wrangler). Every file is uploaded with its content type; the
// object key is `<prefix>/<relative path>` — e.g. dist/assets/main-abc.js becomes
// site/assets/main-abc.js, and dist/index.html becomes site/index.html, which is
// what workers/api/entry.mjs reads for the app host.
import { readdirSync, statSync } from "node:fs";
import { join, relative, extname, sep } from "node:path";
import { spawnSync } from "node:child_process";

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};
const dir = flag("dir", "dist");
const prefix = flag("prefix", "site").replace(/^\/+|\/+$/g, "");
const bucket = flag("bucket", process.env.R2_BUCKET || "fsmarketing-os");
const dryRun = args.includes("--dry-run");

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

function put(key, file, contentType) {
  const target = `${bucket}/${key}`;
  const base = ["r2", "object", "put", target, "--file", file, "--content-type", contentType];
  // wrangler v4 needs --remote for R2 writes; older builds reject the flag.
  let result = spawnSync("wrangler", [...base, "--remote"], { encoding: "utf8" });
  if (result.status !== 0 && /unknown|unexpected/i.test(`${result.stderr}${result.stdout}`)) {
    result = spawnSync("wrangler", base, { encoding: "utf8" });
  }
  return result;
}

const files = walk(dir);
let uploaded = 0;
const failures = [];
for (const { full, rel } of files) {
  const key = `${prefix}/${rel}`;
  const contentType = TYPES[extname(rel).toLowerCase()] || "application/octet-stream";
  if (dryRun) {
    console.log(`[dry-run] ${key} <- ${full} (${contentType})`);
    uploaded += 1;
    continue;
  }
  const result = put(key, full, contentType);
  if (result.status === 0) {
    uploaded += 1;
  } else {
    failures.push({ key, status: result.status, error: `${result.stderr || result.stdout}`.trim().slice(0, 300) });
  }
}

console.log(
  JSON.stringify(
    { bucket, prefix, dir, files: files.length, uploaded, failed: failures.length, failures: failures.slice(0, 5) },
    null,
    2,
  ),
);
process.exit(failures.length ? 1 : 0);
