// Node adapter for the A2A handler: real HTTP server, file-backed task store.
import http from "node:http";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createA2AHandler } from "./lib/a2a-core.mjs";
import { createFileStore } from "./lib/store-file.mjs";
import { createLocalExecutor, createMcpExecutor } from "./lib/skills.mjs";

const here = dirname(fileURLToPath(import.meta.url));

export function loadAgentCard(cardPath = join(here, "agent-card.json")) {
  return JSON.parse(readFileSync(cardPath, "utf8"));
}

export function createA2AServer({
  port = 8787,
  host = "127.0.0.1",
  card = loadAgentCard(),
  store,
  execute,
  authToken = process.env.A2A_TOKEN || null,
} = {}) {
  const taskStore = store || createFileStore(process.env.A2A_TASK_STORE || join(here, "data", "tasks.json"));
  const executor =
    execute ||
    (process.env.MCP_GATEWAY_URL
      ? createMcpExecutor({ gatewayUrl: process.env.MCP_GATEWAY_URL, token: process.env.MCP_ACCESS_TOKEN || null })
      : createLocalExecutor());

  const handler = createA2AHandler({ card, store: taskStore, execute: executor, authToken });

  const server = http.createServer(async (req, res) => {
    try {
      const url = `http://${req.headers.host || `${host}:${port}`}${req.url}`;
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const body = chunks.length ? Buffer.concat(chunks) : undefined;
      const request = new Request(url, {
        method: req.method,
        headers: req.headers,
        body: req.method === "GET" || req.method === "HEAD" ? undefined : body,
      });
      const response = await handler(request);
      res.statusCode = response.status;
      response.headers.forEach((value, key) => res.setHeader(key, value));
      if (response.body) {
        const reader = response.body.getReader();
        res.flushHeaders?.();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          res.write(Buffer.from(value));
        }
      }
      res.end();
    } catch (error) {
      res.statusCode = 500;
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ error: "internal_error", detail: String(error?.message || error) }));
    }
  });

  return new Promise((resolve) => {
    server.listen(port, host, () => {
      const address = server.address();
      const baseUrl = `http://${host}:${address.port}`;
      resolve({
        baseUrl,
        rpcUrl: `${baseUrl}/a2a`,
        cardUrl: `${baseUrl}/.well-known/agent-card.json`,
        port: address.port,
        handler,
        store: taskStore,
        close: () => new Promise((done) => server.close(done)),
      });
    });
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const port = Number(process.env.PORT || 8787);
  const server = await createA2AServer({ port });
  console.log(JSON.stringify({ listening: server.baseUrl, card: server.cardUrl, rpc: server.rpcUrl }));
}
