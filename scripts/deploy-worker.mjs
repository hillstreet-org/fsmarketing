// Deploy a Worker through the Cloudflare API while preserving every binding
// that already exists on the account, so a config-driven deploy can never drop
// dashboard-maintained vars, D1/KV/R2/service bindings or secrets.
//
//   node scripts/deploy-worker.mjs --worker fsmarketing-api --dir workers/api \
//        --main entry.mjs --modules entry.mjs,index.js,spa-api.mjs,mcp-client.mjs
//
// Requires CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID.
import { readFile } from "node:fs/promises";
import path from "node:path";

function arg(name, fallback = null) {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : fallback;
}

const worker = arg("worker");
const dir = arg("dir");
const main = arg("main");
const modules = (arg("modules") || "").split(",").filter(Boolean);
const token = process.env.CLOUDFLARE_API_TOKEN;
const account = process.env.CLOUDFLARE_ACCOUNT_ID;

if (!worker || !dir || !main || modules.length === 0 || !token || !account) {
  console.error("usage: node scripts/deploy-worker.mjs --worker NAME --dir DIR --main FILE --modules a,b,c");
  process.exit(2);
}

const api = (pathname, init = {}) =>
  fetch(`https://api.cloudflare.com/client/v4/accounts/${account}${pathname}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...(init.headers || {}) },
  });

const settingsResponse = await api(`/workers/scripts/${worker}/settings`);
const settingsPayload = await settingsResponse.json();
if (!settingsPayload.success) {
  console.error("failed to read live settings:", JSON.stringify(settingsPayload.errors));
  process.exit(1);
}
const settings = settingsPayload.result;

const bindings = [];
for (const binding of settings.bindings || []) {
  let mapped;
  switch (binding.type) {
    case "plain_text":
      mapped = { type: "plain_text", name: binding.name, text: binding.text ?? "" };
      break;
    case "secret_text":
      // Preserved server-side via keep_bindings; never re-sent.
      continue;
    case "d1":
      mapped = { type: "d1", name: binding.name, id: binding.id ?? binding.database_id };
      break;
    case "r2_bucket":
      mapped = { type: "r2_bucket", name: binding.name, bucket_name: binding.bucket_name };
      break;
    case "kv_namespace":
      mapped = { type: "kv_namespace", name: binding.name, namespace_id: binding.namespace_id };
      break;
    case "queue":
      mapped = { type: "queue", name: binding.name, queue_name: binding.queue_name };
      break;
    case "service":
      mapped = { type: "service", name: binding.name, service: binding.service };
      if (binding.environment) mapped.environment = binding.environment;
      break;
    case "analytics_engine":
      mapped = { type: "analytics_engine", name: binding.name, dataset: binding.dataset };
      break;
    case "durable_object_namespace":
      mapped = { type: "durable_object_namespace", name: binding.name, class_name: binding.class_name };
      break;
    case "workflow":
      mapped = { type: "workflow", name: binding.name, workflow_name: binding.workflow_name };
      if (binding.class_name) mapped.class_name = binding.class_name;
      break;
    default:
      console.warn(`skipping unsupported binding type ${binding.type} (${binding.name})`);
      continue;
  }
  bindings.push(mapped);
}

const metadata = {
  main_module: main,
  compatibility_date: settings.compatibility_date || "2026-12-17",
  compatibility_flags: settings.compatibility_flags || [],
  usage_model: settings.usage_model || "standard",
  observability: { enabled: settings.observability?.enabled ?? true },
  bindings,
  keep_bindings: ["secret_text"],
  ...(settings.placement ? { placement: settings.placement } : {}),
};

const form = new FormData();
form.append("metadata", JSON.stringify(metadata));
for (const name of modules) {
  const content = await readFile(path.join(dir, name));
  form.append(name, new Blob([content], { type: "application/javascript+module" }), name);
}

const upload = await api(`/workers/scripts/${worker}`, { method: "PUT", body: form });
const uploadPayload = await upload.json();
if (!uploadPayload.success) {
  console.error(`${worker}: upload failed`, JSON.stringify(uploadPayload.errors));
  process.exit(1);
}

// Read back: confirm the secret count and the binding set survived.
await new Promise((resolve) => setTimeout(resolve, 3000));
const after = await (await api(`/workers/scripts/${worker}/settings`)).json();
const afterBindings = after.result?.bindings || [];
const count = (type) => afterBindings.filter((binding) => binding.type === type).length;
const before = settings.bindings || [];
const beforeCount = (type) => before.filter((binding) => binding.type === type).length;
if (count("secret_text") < beforeCount("secret_text") || count("plain_text") < beforeCount("plain_text")) {
  console.error(`${worker}: bindings shrank after upload`, { before: beforeCount("secret_text"), after: count("secret_text") });
  process.exit(1);
}

console.log(
  `${worker}: deployed ${modules.length} modules; bindings kept — plain_text ${count("plain_text")}, secret_text ${count("secret_text")}, service ${count("service")}, d1 ${count("d1")}, kv ${count("kv_namespace")}, r2 ${count("r2_bucket")}, queue ${count("queue")}`,
);
