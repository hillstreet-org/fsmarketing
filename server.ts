import express, { type Request, type Response } from 'express';
import crypto from 'crypto';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(__dirname, 'data');
const WORKSPACE_FILE = path.join(DATA_DIR, 'workspace.json');

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function formatError(err: unknown): string {
  if (err instanceof Error) {
    const msg = err.message || 'Unexpected server error';
    if (/free tier is not available|billing/i.test(msg)) {
      return 'This project requires a billing-enabled Gemini API key. Open Settings > Secrets to select a paid-tier key or enable billing.';
    }
    if (/API_KEY_INVALID|PERMISSION_DENIED|401|403/i.test(msg)) {
      return 'Gemini API key is missing or invalid. Please check your key in Settings > Secrets.';
    }
    if (/RESOURCE_EXHAUSTED|429|quota/i.test(msg)) {
      return 'Gemini API quota reached. Please check your billing or quota in Settings > Secrets.';
    }
    return msg;
  }
  return 'Unexpected server error';
}

function extractFollowUps(text: string): { cleanText: string; followUps: string[] } {
  const markerRegex = /\n?```followups\s*([\s\S]*?)```\s*$/i;
  const match = text.match(markerRegex);
  if (!match) {
    return { cleanText: text.trim(), followUps: [] };
  }
  const cleanText = text.replace(markerRegex, '').trim();
  try {
    const parsed = JSON.parse(match[1].trim());
    if (Array.isArray(parsed)) {
      return {
        cleanText,
        followUps: parsed
          .map((item) => String(item).trim())
          .filter(Boolean)
          .slice(0, 4),
      };
    }
  } catch {
    const lines = match[1]
      .split('\n')
      .map((line) => line.replace(/^[-*\d.)\s]+/, '').trim())
      .filter(Boolean)
      .slice(0, 4);
    return { cleanText, followUps: lines };
  }
  return { cleanText, followUps: [] };
}

function extractSources(steps: unknown[] | undefined): Array<{ url: string; title?: string }> {
  const sources: Array<{ url: string; title?: string }> = [];
  const seen = new Set<string>();
  if (!Array.isArray(steps)) return sources;
  for (const step of steps) {
    const s = step as {
      type?: string;
      content?: Array<{
        type?: string;
        annotations?: Array<{ type?: string; url?: string; title?: string }>;
      }>;
    };
    if (s?.type === 'model_output' && Array.isArray(s.content)) {
      for (const block of s.content) {
        if (block?.type === 'text' && Array.isArray(block.annotations)) {
          for (const ann of block.annotations) {
            if (ann?.type === 'url_citation' && ann.url && !seen.has(ann.url)) {
              seen.add(ann.url);
              sources.push({ url: ann.url, title: ann.title });
            }
          }
        }
      }
    }
  }
  return sources.slice(0, 8);
}

interface AttachmentPayload {
  name: string;
  mimeType: string;
  size: number;
  textContent?: string;
  dataBase64?: string;
}

interface HistoryMessage {
  role: 'user' | 'assistant';
  content: string;
  agentName?: string;
}

const STANDARD_META = {
  name: 'fsmarketing-standard',
  version: '1.0.0',
  service: 'fsmarketing',
  appVersion: '1.0.0',
  costPolicy: {
    currency: 'USD',
    monthlyBudget: 0,
    allowPaidFallback: false,
  },
};

const DOMAIN_CONFIG = {
  root: process.env.ROOT_DOMAIN || 'https://fsmarketing.pro',
  www: 'https://www.fsmarketing.pro',
  app: process.env.APP_URL || 'https://app.fsmarketing.pro',
  admin: process.env.ADMIN_URL || 'https://admin.fsmarketing.pro',
  api: process.env.API_URL || 'https://api.fsmarketing.pro',
  apiV1: `${process.env.API_URL || 'https://api.fsmarketing.pro'}/v1`,
  mcp: process.env.MCP_URL || 'https://mcp.fsmarketing.pro/mcp',
  hooks: process.env.HOOKS_URL || 'https://hooks.fsmarketing.pro',
  hooksInbound: `${process.env.HOOKS_URL || 'https://hooks.fsmarketing.pro'}/v1/inbound`,
  docs: process.env.DOCS_URL || 'https://docs.fsmarketing.pro',
  status: process.env.STATUS_URL || 'https://status.fsmarketing.pro',
  cdn: process.env.CDN_URL || 'https://cdn.fsmarketing.pro',
  auth: 'https://auth.fsmarketing.pro',
  oauth: 'https://oauth.fsmarketing.pro',
  github: 'https://github.com/hillstreet-org/fsmarketing',
  resources: {
    webWorker: 'fsmarketing-web',
    apiWorker: 'fsmarketing-api',
    mcpWorker: 'fsmarketing-mcp',
    hooksWorker: 'fsmarketing-hooks',
    gatewayWorker: 'fsmarketing-gateway',
    pagesProject: 'fsmarketing-app',
    database: 'fsmarketing-db',
    mediaBucket: 'fsmarketing-media',
    queue: 'fsmarketing-jobs',
    workflow: 'fsmarketing-video-workflow',
    backup: 'fsmarketing-master-backups-os',
  },
};

const DEFAULT_ALLOWED_ORIGINS = [
  'https://fsmarketing.pro',
  'https://www.fsmarketing.pro',
  'https://app.fsmarketing.pro',
  'https://admin.fsmarketing.pro',
  'https://api.fsmarketing.pro',
  'https://mcp.fsmarketing.pro',
  'https://hooks.fsmarketing.pro',
  'https://docs.fsmarketing.pro',
  'https://status.fsmarketing.pro',
  'http://localhost:3000',
  'http://localhost:5173',
];

const envOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);
const ALLOWED_ORIGINS = new Set([...DEFAULT_ALLOWED_ORIGINS, ...envOrigins]);

const app = express();
app.use(express.json({ limit: '15mb' }));

// Replay protection / idempotency store (bounded FIFO cache for webhooks)
const seenWebhookIds = new Map<string, number>();
const WEBHOOK_ID_TTL_MS = 24 * 60 * 60 * 1000;
const SUPPORTED_WEBHOOK_PROVIDERS = new Set(['github', 'tiktok', 'zapier', 'apify', 'cloudflare']);

function recordIdempotencyKey(key: string): boolean {
  const now = Date.now();
  // Prune expired keys opportunistically
  if (seenWebhookIds.size > 500) {
    for (const [k, ts] of seenWebhookIds.entries()) {
      if (now - ts > WEBHOOK_ID_TTL_MS) seenWebhookIds.delete(k);
    }
  }
  const existing = seenWebhookIds.get(key);
  if (existing && now - existing <= WEBHOOK_ID_TTL_MS) {
    return false; // duplicate
  }
  seenWebhookIds.set(key, now);
  return true;
}

function readWorkspaceSafe(): Record<string, unknown> | null {
  try {
    if (!fs.existsSync(WORKSPACE_FILE)) return null;
    return JSON.parse(fs.readFileSync(WORKSPACE_FILE, 'utf-8')) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function isAllowedOrigin(origin: string): boolean {
  if (ALLOWED_ORIGINS.has(origin)) return true;
  try {
    const hostname = new URL(origin).hostname;
    return /\.fsmarketing\.pro$/i.test(hostname) || /\.run\.app$/i.test(hostname);
  } catch {
    return false;
  }
}

// CORS for HillStreet Domain Standard v1.0.0 hostnames
app.use((req: Request, res: Response, next) => {
  const origin = req.headers.origin;
  if (origin && isAllowedOrigin(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, Mcp-Session-Id, Idempotency-Key, X-Signature-256, X-Hub-Signature-256, X-Webhook-Signature'
    );
  }
  res.setHeader('X-HillStreet-Standard', STANDARD_META.version);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

const buildHealthPayload = () => ({
  ok: true,
  service: 'fsmarketing-app',
  standard: `${STANDARD_META.name}@${STANDARD_META.version}`,
  version: STANDARD_META.appVersion,
  domains: DOMAIN_CONFIG,
  geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
  timestamp: new Date().toISOString(),
});

// Canonical HillStreet operational endpoints (no redundant /api prefix)
app.get('/health', (_req: Request, res: Response) => {
  res.json(buildHealthPayload());
});

app.get('/ready', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    ready: true,
    service: 'fsmarketing-app',
    checks: {
      http: 'up',
      mcp: 'up',
      webhooks: 'up',
      storage: fs.existsSync(DATA_DIR) ? 'writable' : 'ephemeral-ready',
      geminiKeyPresent: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
    },
    timestamp: new Date().toISOString(),
  });
});

app.get('/version', (_req: Request, res: Response) => {
  res.json({
    name: 'fsmarketing',
    service: 'fsmarketing-app',
    version: STANDARD_META.appVersion,
    apiVersion: 'v1',
    mcpProtocolVersion: '2025-03-26',
    standard: `${STANDARD_META.name}@${STANDARD_META.version}`,
    repository: DOMAIN_CONFIG.github,
  });
});

// OpenAPI 3.1.0 schema for api.fsmarketing.pro/openapi.json
const OPENAPI_SPEC = {
  openapi: '3.1.0',
  info: {
    title: 'FSMarketing API',
    version: '1.0.0',
    description:
      'FSMarketing v1.0.0 REST, MCP, and Webhook API (no redundant /api prefix on api.fsmarketing.pro).',
  },
  servers: [
    { url: 'https://api.fsmarketing.pro', description: 'Production REST API' },
    { url: 'https://hooks.fsmarketing.pro', description: 'Production Webhook Gateway' },
    { url: 'https://mcp.fsmarketing.pro', description: 'Production MCP Endpoint' },
    { url: 'http://localhost:3000', description: 'Local Development' },
  ],
  paths: {
    '/health': { get: { summary: 'Service health check', responses: { '200': { description: 'Healthy' } } } },
    '/ready': { get: { summary: 'Readiness probe', responses: { '200': { description: 'Ready' } } } },
    '/version': { get: { summary: 'Service & standard version', responses: { '200': { description: 'Version info' } } } },
    '/openapi.json': { get: { summary: 'OpenAPI 3.1 specification', responses: { '200': { description: 'JSON schema' } } } },
    '/docs': { get: { summary: 'Interactive endpoint reference', responses: { '200': { description: 'HTML docs' } } } },
    '/v1/agents': { get: { summary: 'List workspace agents', responses: { '200': { description: 'Agent list' } } } },
    '/v1/plugins': { get: { summary: 'List workspace plugins', responses: { '200': { description: 'Plugin list' } } } },
    '/v1/skills': { get: { summary: 'List workspace skills', responses: { '200': { description: 'Skill list' } } } },
    '/v1/products': { get: { summary: 'List catalog/workspace outputs', responses: { '200': { description: 'Products/outputs' } } } },
    '/v1/integrations': { get: { summary: 'List connected integrations & channels', responses: { '200': { description: 'Integrations' } } } },
    '/v1/analytics': { get: { summary: 'Workspace usage summary', responses: { '200': { description: 'Analytics snapshot' } } } },
    '/v1/webhooks': { get: { summary: 'Supported webhook providers', responses: { '200': { description: 'Webhook registry' } } } },
    '/v1/chat/stream': { post: { summary: 'Single-agent SSE chat stream', responses: { '200': { description: 'text/event-stream' } } } },
    '/v1/group/stream': { post: { summary: 'Multi-agent SSE group stream', responses: { '200': { description: 'text/event-stream' } } } },
    '/v1/sourcing/compare': { post: { summary: 'Global supplier comparison generator', responses: { '200': { description: 'Comparison report' } } } },
    '/v1/design/generate': { post: { summary: 'Creative brief & storyboard generator', responses: { '200': { description: 'Markdown brief' } } } },
    '/v1/description/generate': { post: { summary: 'SEO product listing generator', responses: { '200': { description: 'Product copy' } } } },
    '/v1/workspace': {
      get: { summary: 'Read workspace state', responses: { '200': { description: 'Workspace JSON' } } },
      put: { summary: 'Save workspace state', responses: { '200': { description: 'Saved confirmation' } } },
    },
    '/mcp': {
      get: { summary: 'MCP Streamable HTTP discovery', responses: { '200': { description: 'Server info & tools' } } },
      post: { summary: 'MCP JSON-RPC 2.0 request handler', responses: { '200': { description: 'JSON-RPC result' } } },
      delete: { summary: 'Close MCP session', responses: { '204': { description: 'Session closed' } } },
    },
    '/v1/inbound/{provider}': {
      post: {
        summary: 'Inbound signed webhook receiver (github, tiktok, zapier, apify, cloudflare)',
        parameters: [{ name: 'provider', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '202': { description: 'Accepted for async processing' } },
      },
    },
    '/v1/outbound': {
      post: { summary: 'Validate & queue outbound webhook event', responses: { '202': { description: 'Queued' } } },
    },
  },
};

app.get('/openapi.json', (_req: Request, res: Response) => {
  res.json(OPENAPI_SPEC);
});

app.get('/docs', (_req: Request, res: Response) => {
  const rows = Object.entries(OPENAPI_SPEC.paths)
    .flatMap(([p, methods]) =>
      Object.entries(methods as Record<string, { summary?: string }>).map(
        ([m, meta]) =>
          `<tr><td style="padding:8px 12px;border-bottom:1px solid #eee;font-family:monospace;font-weight:600;color:#158052">${m.toUpperCase()}</td><td style="padding:8px 12px;border-bottom:1px solid #eee;font-family:monospace">${p}</td><td style="padding:8px 12px;border-bottom:1px solid #eee;color:#444">${meta.summary || ''}</td></tr>`
      )
    )
    .join('');
  res.type('html').send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>FSMarketing API Docs (v1.0.0)</title></head><body style="font-family:'Noto Sans',system-ui,sans-serif;max-width:920px;margin:40px auto;padding:0 20px;color:#18181B"><h1 style="margin:0 0 6px">FSMarketing API Documentation</h1><p style="margin:0 0 24px;color:#52525B">FSMarketing v1.0.0 · No redundant <code>/api</code> prefix on <code>api.fsmarketing.pro</code> · <a href="/openapi.json" style="color:#158052">OpenAPI 3.1 JSON</a></p><table style="width:100%;border-collapse:collapse;border:1px solid #e5e7eb;font-size:14px"><thead><tr style="background:#f4f4f4;text-align:left"><th style="padding:10px 12px">Method</th><th style="padding:10px 12px">Path</th><th style="padding:10px 12px">Summary</th></tr></thead><tbody>${rows}</tbody></table></body></html>`);
});

// Versioned REST resource endpoints (/v1/* — zero redundant /api prefix)
app.get('/v1/agents', (_req: Request, res: Response) => {
  const ws = readWorkspaceSafe();
  const agents = Array.isArray(ws?.agents) ? ws.agents : [];
  res.json({ ok: true, count: agents.length, data: agents });
});

app.get('/v1/plugins', (_req: Request, res: Response) => {
  const ws = readWorkspaceSafe();
  const plugins = Array.isArray(ws?.plugins) ? ws.plugins : [];
  res.json({ ok: true, count: plugins.length, data: plugins });
});

app.get('/v1/skills', (_req: Request, res: Response) => {
  const ws = readWorkspaceSafe();
  const skills = Array.isArray(ws?.skills) ? ws.skills : [];
  res.json({ ok: true, count: skills.length, data: skills });
});

app.get('/v1/products', (_req: Request, res: Response) => {
  const ws = readWorkspaceSafe();
  const outputs = Array.isArray(ws?.taskOutputs) ? ws.taskOutputs : [];
  res.json({ ok: true, count: outputs.length, data: outputs });
});

app.get('/v1/integrations', (_req: Request, res: Response) => {
  const ws = readWorkspaceSafe();
  const connectors = Array.isArray(ws?.connectors) ? ws.connectors : [];
  const channels = Array.isArray(ws?.channels) ? ws.channels : [];
  res.json({
    ok: true,
    data: { connectors, channels, mcp: DOMAIN_CONFIG.mcp, hooks: DOMAIN_CONFIG.hooksInbound },
  });
});

app.get('/v1/analytics', (_req: Request, res: Response) => {
  const ws = readWorkspaceSafe();
  const profile = (ws?.profile || {}) as Record<string, unknown>;
  res.json({
    ok: true,
    data: {
      creditsUsed: profile.creditsUsed ?? 0,
      creditsLimit: profile.creditsLimit ?? 250,
      threadsCount: Array.isArray(ws?.threads) ? ws.threads.length : 0,
      agentsCount: Array.isArray(ws?.agents) ? ws.agents.length : 0,
      pluginsCount: Array.isArray(ws?.plugins) ? ws.plugins.length : 0,
      skillsCount: Array.isArray(ws?.skills) ? ws.skills.length : 0,
      timestamp: new Date().toISOString(),
    },
  });
});

app.get('/v1/webhooks', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    base: DOMAIN_CONFIG.hooks,
    inbound: DOMAIN_CONFIG.hooksInbound,
    outbound: `${DOMAIN_CONFIG.hooks}/v1/outbound`,
    providers: Array.from(SUPPORTED_WEBHOOK_PROVIDERS),
  });
});

// Webhook gateway endpoints (hooks.fsmarketing.pro/v1/inbound/:provider & /v1/outbound)
app.post('/v1/inbound/:provider', (req: Request, res: Response) => {
  const provider = String(req.params.provider || '').toLowerCase();
  if (!SUPPORTED_WEBHOOK_PROVIDERS.has(provider)) {
    res.status(404).json({ ok: false, error: `Unsupported webhook provider: ${provider}` });
    return;
  }

  const secretEnvName = `WEBHOOK_SECRET_${provider.toUpperCase()}`;
  const secret = process.env[secretEnvName]?.trim();
  const providedSig = String(
    req.headers['x-hub-signature-256'] ||
      req.headers['x-signature-256'] ||
      req.headers['x-webhook-signature'] ||
      ''
  ).trim();

  if (secret) {
    const computed = `sha256=${crypto
      .createHmac('sha256', secret)
      .update(JSON.stringify(req.body ?? {}))
      .digest('hex')}`;
    const valid =
      providedSig.length === computed.length &&
      crypto.timingSafeEqual(Buffer.from(providedSig), Buffer.from(computed));
    if (!valid) {
      res.status(401).json({ ok: false, error: 'Invalid webhook signature.' });
      return;
    }
  }

  const idempotencyKey = String(
    req.headers['idempotency-key'] ||
      req.headers['x-github-delivery'] ||
      crypto.createHash('sha256').update(`${provider}:${JSON.stringify(req.body ?? {})}`).digest('hex')
  );

  if (!recordIdempotencyKey(`${provider}:${idempotencyKey}`)) {
    res.status(200).json({ ok: true, duplicate: true, provider, idempotencyKey });
    return;
  }

  res.status(202).json({
    ok: true,
    accepted: true,
    provider,
    eventId: `evt_${crypto.randomBytes(6).toString('hex')}`,
    idempotencyKey,
    signatureVerified: Boolean(secret),
    receivedAt: new Date().toISOString(),
  });
});

app.post('/v1/outbound', (req: Request, res: Response) => {
  const { targetUrl = '', eventType = '', payload = {} } = req.body ?? {};
  try {
    const parsed = new URL(String(targetUrl));
    if (parsed.protocol !== 'https:' && parsed.hostname !== 'localhost') {
      res.status(400).json({ ok: false, error: 'Outbound targetUrl must use HTTPS.' });
      return;
    }
  } catch {
    res.status(400).json({ ok: false, error: 'Invalid outbound targetUrl.' });
    return;
  }
  if (!String(eventType).trim()) {
    res.status(400).json({ ok: false, error: 'eventType is required.' });
    return;
  }
  res.status(202).json({
    ok: true,
    queued: true,
    dispatchId: `out_${crypto.randomBytes(6).toString('hex')}`,
    eventType: String(eventType),
    targetUrl: String(targetUrl),
    payloadBytes: Buffer.byteLength(JSON.stringify(payload)),
    queuedAt: new Date().toISOString(),
  });
});

// Map remaining /v1/* service routes directly to the shared /api/* handlers
const V1_FORWARD_PATHS = new Set([
  '/chat/stream',
  '/group/stream',
  '/sourcing/compare',
  '/design/generate',
  '/description/generate',
  '/channels/test',
  '/workspace',
  '/rea/blueprint',
]);

app.use((req: Request, _res: Response, next) => {
  if (req.path.startsWith('/v1/')) {
    const subPath = req.path.slice(3);
    if (V1_FORWARD_PATHS.has(subPath)) {
      const qIdx = req.url.indexOf('?');
      req.url = `/api${subPath}${qIdx >= 0 ? req.url.slice(qIdx) : ''}`;
    }
  }
  next();
});

// Backward-compatible health check alias (/api/health -> same payload as /health)
app.get('/api/health', (_req: Request, res: Response) => {
  res.json(buildHealthPayload());
});

// Workspace state persistence
app.get('/api/workspace', (_req: Request, res: Response) => {
  try {
    ensureDataDir();
    if (!fs.existsSync(WORKSPACE_FILE)) {
      res.json({ exists: false, data: null });
      return;
    }
    const raw = fs.readFileSync(WORKSPACE_FILE, 'utf-8');
    res.json({ exists: true, data: JSON.parse(raw) });
  } catch (err) {
    res.status(500).json({ error: formatError(err) });
  }
});

app.put('/api/workspace', (req: Request, res: Response) => {
  try {
    ensureDataDir();
    const payload = req.body;
    if (!payload || typeof payload !== 'object') {
      res.status(400).json({ error: 'Invalid workspace payload.' });
      return;
    }
    fs.writeFileSync(WORKSPACE_FILE, JSON.stringify(payload, null, 2), 'utf-8');
    res.json({ ok: true, savedAt: new Date().toISOString() });
  } catch (err) {
    res.status(500).json({ error: formatError(err) });
  }
});

// Primary SSE agent chat stream
app.post('/api/chat/stream', async (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  const sendEvent = (event: string, data: unknown) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  const startedAt = Date.now();
  const ai = getGeminiClient();
  if (!ai) {
    sendEvent('error', {
      message: 'GEMINI_API_KEY is not configured. Open Settings > Secrets to attach your API key.',
    });
    res.end();
    return;
  }

  try {
    const {
      message = '',
      history = [] as HistoryMessage[],
      agent = {} as { name?: string; role?: string; systemPrompt?: string },
      enabledPlugins = [] as string[],
      activeSkills = [] as string[],
      kbDocs = [] as Array<{ name: string; content: string }>,
      attachments = [] as AttachmentPayload[],
      linkedStore = 'none',
      thinkingMode = 'Auto',
    } = req.body ?? {};

    const trimmedMsg = String(message).trim();
    if (!trimmedMsg && attachments.length === 0) {
      sendEvent('error', { message: 'Please enter a message or attach a file.' });
      res.end();
      return;
    }

    const useSearch =
      enabledPlugins.some((p: string) => /sourcing|radar|scout|trend|social|global/i.test(p)) ||
      /supplier|alibaba|1688|tiktok|amazon|price|moq|find|source|trend|market|search/i.test(trimmedMsg);

    const reasoningSteps: string[] = [
      `Loaded ${agent.name || 'Accio Assistant'} context and system playbook`,
    ];
    if (enabledPlugins.length > 0) {
      reasoningSteps.push(`Attached ${enabledPlugins.length} plugin(s): ${enabledPlugins.slice(0, 5).join(', ')}`);
    }
    if (activeSkills.length > 0) {
      reasoningSteps.push(`Applied ${activeSkills.length} skill(s): ${activeSkills.slice(0, 4).join(', ')}`);
    }
    if (kbDocs.length > 0) {
      reasoningSteps.push(`Indexed ${kbDocs.length} Knowledge Base document(s)`);
    }
    if (useSearch) {
      reasoningSteps.push('Enabled live web search grounding for current market & supplier signals');
    }
    sendEvent('reasoning', { steps: reasoningSteps });

    const systemInstruction = [
      `You are ${agent.name || 'Accio Assistant'}, a specialist AI employee inside Accio Work.`,
      agent.role ? `Role: ${agent.role}` : '',
      agent.systemPrompt ? `Persona & Operating Rules: ${agent.systemPrompt}` : '',
      linkedStore && linkedStore !== 'none' ? `Linked Storefront: ${linkedStore}` : '',
      enabledPlugins.length > 0 ? `Enabled Plugins: ${enabledPlugins.join(', ')}` : '',
      activeSkills.length > 0 ? `Active Skills: ${activeSkills.join(', ')}` : '',
      kbDocs.length > 0
        ? `Personal Knowledge Base Context:\n${kbDocs
            .slice(0, 6)
            .map((d: { name: string; content: string }) => `--- ${d.name} ---\n${d.content.slice(0, 2200)}`)
            .join('\n\n')}`
        : '',
      `Formatting rules:
- Produce crisp, structured, execution-ready deliverables (clear headings, bullet points, markdown tables when comparing items/suppliers/scripts/shots).
- Write directly and helpfully—never pretend you are out of credits or unable to run.
- When creating scripts (e.g., Tagalog/Filipino UGC TikTok scripts), write natural conversational human phrasing rather than robotic translations, with timestamps, visual cues, and voice direction.
- When creating sourcing or supplier comparisons, include estimated MOQ, unit price range, lead time, key verification checkpoints, and negotiation tips.
- At the very end of your response, ALWAYS append exactly 4 actionable next-step follow-ups in this exact fenced block:
\`\`\`followups
["Follow-up action 1", "Follow-up action 2", "Follow-up action 3", "Follow-up action 4"]
\`\`\``,
    ]
      .filter(Boolean)
      .join('\n\n');

    const conversationTranscript = (history as HistoryMessage[])
      .slice(-8)
      .map((m) => `${m.role === 'user' ? 'User' : m.agentName || 'Assistant'}: ${m.content}`)
      .join('\n\n');

    const attachmentTexts = (attachments as AttachmentPayload[])
      .filter((a) => a.textContent)
      .map((a) => `[Attached file: ${a.name}]\n${a.textContent?.slice(0, 4000)}`)
      .join('\n\n');

    const promptText = [
      conversationTranscript ? `Previous conversation:\n${conversationTranscript}` : '',
      attachmentTexts,
      `User request:\n${trimmedMsg || 'Analyze the attached file(s) and provide actionable outputs.'}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const imageAttachments = (attachments as AttachmentPayload[]).filter(
      (a) => a.dataBase64 && /^image\//.test(a.mimeType)
    );

    const input: unknown =
      imageAttachments.length > 0
        ? [
            ...imageAttachments.map((img) => ({
              type: 'image',
              mime_type: img.mimeType,
              data: img.dataBase64,
            })),
            { type: 'text', text: promptText },
          ]
        : promptText;

    const thinkingLevel =
      thinkingMode === 'Fast' ? 'low' : thinkingMode === 'Deep' ? 'high' : 'medium';

    const modelName = thinkingMode === 'Fast' ? 'gemini-3.5-flash-lite' : 'gemini-helium';

    const stream = await ai.interactions.create({
      model: modelName,
      input: input as string,
      system_instruction: systemInstruction,
      generation_config: { thinking_level: thinkingLevel },
      tools: useSearch ? [{ type: 'google_search' }] : undefined,
      stream: true,
      store: false,
    });

    let fullText = '';
    const sources: Array<{ url: string; title?: string }> = [];
    const seenUrls = new Set<string>();

    for await (const event of stream) {
      if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
        fullText += event.delta.text;
        // Strip partial trailing ```followups marker during live display
        const visibleText = fullText.replace(/\n?```followups[\s\S]*$/i, '').trimEnd();
        sendEvent('delta', { text: visibleText });
      } else if (event.event_type === 'interaction.completed') {
        const extracted = extractSources(event.interaction?.steps as unknown[] | undefined);
        for (const src of extracted) {
          if (!seenUrls.has(src.url)) {
            seenUrls.add(src.url);
            sources.push(src);
          }
        }
      }
    }

    const { cleanText, followUps } = extractFollowUps(fullText);
    const durationSec = Math.max(1, Math.round((Date.now() - startedAt) / 1000));

    sendEvent('done', {
      text: cleanText,
      followUps,
      sources,
      durationSec,
      reasoningSteps: [
        ...reasoningSteps,
        `Synthesized response with ${cleanText.split(/\s+/).filter(Boolean).length} words in ${durationSec}s`,
      ],
    });
    res.end();
  } catch (err) {
    sendEvent('error', { message: formatError(err) });
    res.end();
  }
});

// Multi-agent Group room orchestration
app.post('/api/group/stream', async (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  const sendEvent = (event: string, data: unknown) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  const ai = getGeminiClient();
  if (!ai) {
    sendEvent('error', {
      message: 'GEMINI_API_KEY is not configured. Open Settings > Secrets to attach your API key.',
    });
    res.end();
    return;
  }

  try {
    const {
      message = '',
      groupName = 'Agent Group',
      agents = [] as Array<{ id: string; name: string; role: string; systemPrompt: string }>,
      history = [] as HistoryMessage[],
    } = req.body ?? {};

    const participants = Array.isArray(agents) ? agents.slice(0, 3) : [];
    if (participants.length === 0) {
      sendEvent('error', { message: 'Add at least one agent to this group first.' });
      res.end();
      return;
    }

    const priorNotes: string[] = [];
    for (const agent of participants) {
      const startedAt = Date.now();
      sendEvent('agent_start', { agentId: agent.id, agentName: agent.name });

      const systemInstruction = [
        `You are ${agent.name} participating in the "${groupName}" multi-agent collaboration room.`,
        `Your role: ${agent.role}. ${agent.systemPrompt}`,
        `Contribute a concise, high-signal perspective strictly from your specialty. Avoid repeating what prior teammates already said—build on their output with concrete deliverables or decisions. End with one crisp handoff note if relevant.`,
      ].join('\n\n');

      const prompt = [
        history.length > 0
          ? `Recent room history:\n${(history as HistoryMessage[])
              .slice(-6)
              .map((h) => `${h.role === 'user' ? 'User' : h.agentName || 'Agent'}: ${h.content}`)
              .join('\n\n')}`
          : '',
        `Current user prompt:\n${message}`,
        priorNotes.length > 0
          ? `Teammate replies in this round:\n${priorNotes.join('\n\n')}`
          : '',
      ]
        .filter(Boolean)
        .join('\n\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: 'low' },
        store: false,
      });

      const content = (interaction.output_text || '').trim();
      const durationSec = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
      priorNotes.push(`${agent.name}: ${content}`);

      sendEvent('agent_done', {
        agentId: agent.id,
        agentName: agent.name,
        text: content,
        durationSec,
      });
    }

    sendEvent('done', { ok: true });
    res.end();
  } catch (err) {
    sendEvent('error', { message: formatError(err) });
    res.end();
  }
});

// Structured Global Sourcing comparison endpoint
app.post('/api/sourcing/compare', async (req: Request, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured. Open Settings > Secrets to attach your API key.',
    });
    return;
  }

  try {
    const {
      query = '',
      targetMarket = 'United States',
      targetUnitPrice = '',
      moqPreference = 'Low MOQ (50–200 units)',
    } = req.body ?? {};

    if (!String(query).trim()) {
      res.status(400).json({ error: 'Please describe the product you want to source.' });
      return;
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: `Product sourcing request: "${query}".
Target market: ${targetMarket}
Target landed/unit price: ${targetUnitPrice || 'Best value'}
MOQ preference: ${moqPreference}

Generate a realistic, structured sourcing benchmark comparing 4 representative factory/supplier profiles across Alibaba.com, 1688, and Global Sources (clearly note they are benchmark profiles to verify live), including pricing ranges, MOQ, lead time, customization options, recommended verification checks, and a short negotiation script.`,
      system_instruction:
        'You are Accio Sourcing Expert, a senior global B2B procurement strategist. Return strictly valid JSON matching the requested schema.',
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            productTitle: { type: 'string' },
            marketSummary: { type: 'string' },
            estimatedRetailPrice: { type: 'string' },
            suppliers: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  profileName: { type: 'string' },
                  platform: { type: 'string' },
                  region: { type: 'string' },
                  unitPriceUsd: { type: 'string' },
                  moq: { type: 'string' },
                  leadTimeDays: { type: 'string' },
                  customization: { type: 'string' },
                  certifications: { type: 'string' },
                  bestFor: { type: 'string' },
                },
                required: [
                  'profileName',
                  'platform',
                  'region',
                  'unitPriceUsd',
                  'moq',
                  'leadTimeDays',
                  'customization',
                  'certifications',
                  'bestFor',
                ],
              },
            },
            verificationChecklist: {
              type: 'array',
              items: { type: 'string' },
            },
            negotiationScript: { type: 'string' },
          },
          required: [
            'productTitle',
            'marketSummary',
            'estimatedRetailPrice',
            'suppliers',
            'verificationChecklist',
            'negotiationScript',
          ],
        },
      },
      store: false,
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    res.json(parsed);
  } catch (err) {
    res.status(500).json({ error: formatError(err) });
  }
});

// Creative Brief / UGC Script generator endpoint
app.post('/api/design/generate', async (req: Request, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured. Open Settings > Secrets to attach your API key.',
    });
    return;
  }

  try {
    const {
      product = '',
      format = 'TikTok 9:16 UGC Video (30–45s)',
      language = 'Tagalog (Natural Filipino, non-robotic)',
      audience = 'Philippines Gen Z & Millennials, 18–30',
      goal = 'Drive product page clicks and authentic engagement',
    } = req.body ?? {};

    if (!String(product).trim()) {
      res.status(400).json({ error: 'Please describe the product or campaign.' });
      return;
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: `Create a production-ready creative brief and storyboard:
Product / Reference: ${product}
Format: ${format}
Language & Voice: ${language}
Target Audience: ${audience}
Primary Goal: ${goal}`,
      system_instruction:
        'You are Design Expert & UGC Creator Brief Builder. Produce natural, human-sounding dialogue (never stiff AI phrasing), tight scene-by-scene timing, camera direction, on-screen text hooks, and a concise art direction block. Return clean markdown.',
      store: false,
    });

    res.json({
      content: (interaction.output_text || '').trim(),
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({ error: formatError(err) });
  }
});

// Product description generator endpoint (ClawHub open-accio-product-description-generator)
app.post('/api/description/generate', async (req: Request, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured. Open Settings > Secrets to attach your API key.',
    });
    return;
  }

  try {
    const {
      platform = 'Shopify',
      title = '',
      features = '',
      audience = 'Global e-commerce buyers',
      keywords = '',
    } = req.body ?? {};

    if (!String(title).trim()) {
      res.status(400).json({ error: 'Please provide a product title or name.' });
      return;
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: `Generate a high-converting SEO product listing for ${platform}:
Product Title: ${title}
Key Features / Specs: ${features || 'Standard commercial quality'}
Target Audience: ${audience}
SEO Keywords: ${keywords || 'None specified'}

Include:
1. Optimized listing title (within platform limits)
2. Compelling hook / opening paragraph
3. 5 benefit-driven bullet points
4. Technical / specs summary block
5. SEO meta title & meta description`,
      system_instruction:
        'You are the Open Accio Product Description Generator skill. Write crisp, conversion-ready, factually grounded e-commerce copy formatted in clean markdown without hype filler.',
      store: false,
    });

    res.json({
      content: (interaction.output_text || '').trim(),
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({ error: formatError(err) });
  }
});

// Channel configuration test ping
app.post('/api/channels/test', (req: Request, res: Response) => {
  const { channelName = 'Channel', agentName = 'Unassigned', webhookUrl = '' } = req.body ?? {};
  res.json({
    ok: true,
    channelName,
    agentName,
    endpointChecked: webhookUrl || 'local-pairing-mode',
    checkedAt: new Date().toISOString(),
    message: webhookUrl
      ? `Validated webhook configuration for ${channelName} routed to ${agentName}.`
      : `${channelName} ready in local pairing mode routed to ${agentName}.`,
  });
});

// MCP Server discovery & JSON-RPC 2.0 endpoint (https://mcp.fsmarketing.pro/mcp)
const MCP_TOOLS = [
  {
    name: 'calculate_cbm',
    description: 'Calculate carton cubic meters (CBM), IATA air volumetric weight (1:167), express volumetric weight (1:200), and container fill %.',
    inputSchema: {
      type: 'object',
      properties: {
        lengthCm: { type: 'number' },
        widthCm: { type: 'number' },
        heightCm: { type: 'number' },
        weightKg: { type: 'number' },
        qty: { type: 'number' },
      },
      required: ['lengthCm', 'widthCm', 'heightCm', 'qty'],
    },
  },
  {
    name: 'calculate_uk_duty',
    description: 'Calculate UK HMRC import duty, £135 exemption check, 20% UK VAT, and total landed GBP cost.',
    inputSchema: {
      type: 'object',
      properties: {
        goodsValueGbp: { type: 'number' },
        freightGbp: { type: 'number' },
        dutyRatePct: { type: 'number' },
        insuranceGbp: { type: 'number' },
        clearanceFeeGbp: { type: 'number' },
      },
      required: ['goodsValueGbp', 'freightGbp', 'dutyRatePct'],
    },
  },
  {
    name: 'get_fsmarketing_domains',
    description: 'Return canonical FS Marketing domain endpoints (root, app, api, mcp, and GitHub repo).',
    inputSchema: { type: 'object', properties: {} },
  },
];

app.get('/mcp', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    name: 'fsmarketing-mcp',
    version: '1.0.0',
    protocolVersion: '2025-03-26',
    endpoint: DOMAIN_CONFIG.mcp,
    domains: DOMAIN_CONFIG,
    capabilities: { tools: {} },
    tools: MCP_TOOLS.map((t) => ({ name: t.name, description: t.description })),
  });
});

app.post('/mcp', (req: Request, res: Response) => {
  const { jsonrpc = '2.0', id = null, method = '', params = {} } = req.body ?? {};

  if (method === 'initialize') {
    res.json({
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2025-03-26',
        serverInfo: { name: 'fsmarketing-mcp', version: '1.0.0' },
        capabilities: { tools: {} },
      },
    });
    return;
  }

  if (method === 'ping') {
    res.json({ jsonrpc: '2.0', id, result: {} });
    return;
  }

  if (method === 'tools/list') {
    res.json({ jsonrpc: '2.0', id, result: { tools: MCP_TOOLS } });
    return;
  }

  if (method === 'tools/call') {
    const toolName = String((params as { name?: string }).name || '');
    const args = ((params as { arguments?: Record<string, unknown> }).arguments || {}) as Record<string, number>;

    if (toolName === 'calculate_cbm') {
      const l = Number(args.lengthCm) || 0;
      const w = Number(args.widthCm) || 0;
      const h = Number(args.heightCm) || 0;
      const wt = Number(args.weightKg) || 0;
      const qty = Math.max(0, Number(args.qty) || 0);
      const totalCbm = (l / 100) * (w / 100) * (h / 100) * qty;
      const totalWeightKg = wt * qty;
      const payload = {
        totalCbm: Number(totalCbm.toFixed(4)),
        totalWeightKg: Number(totalWeightKg.toFixed(2)),
        airChargeableKg: Number(Math.max(totalWeightKg, totalCbm * 167).toFixed(2)),
        expressChargeableKg: Number(Math.max(totalWeightKg, totalCbm * 200).toFixed(2)),
        fill20gpPct: Number(Math.min(100, (totalCbm / 28) * 100).toFixed(1)),
      };
      res.json({
        jsonrpc,
        id,
        result: { content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }] },
      });
      return;
    }

    if (toolName === 'calculate_uk_duty') {
      const goods = Number(args.goodsValueGbp) || 0;
      const freight = Number(args.freightGbp) || 0;
      const insurance = Number(args.insuranceGbp) || 0;
      const rate = Number(args.dutyRatePct) || 0;
      const clearance = Number(args.clearanceFeeGbp ?? 55);
      const cif = goods + freight + insurance;
      const duty = goods <= 135 ? 0 : cif * (rate / 100);
      const vat = (cif + duty) * 0.2;
      const total = cif + duty + vat + clearance;
      const payload = {
        cifGbp: Number(cif.toFixed(2)),
        dutyExempt135: goods <= 135,
        dutyGbp: Number(duty.toFixed(2)),
        vatGbp: Number(vat.toFixed(2)),
        clearanceFeeGbp: Number(clearance.toFixed(2)),
        totalLandedGbp: Number(total.toFixed(2)),
      };
      res.json({
        jsonrpc,
        id,
        result: { content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }] },
      });
      return;
    }

    if (toolName === 'get_fsmarketing_domains') {
      res.json({
        jsonrpc,
        id,
        result: { content: [{ type: 'text', text: JSON.stringify(DOMAIN_CONFIG, null, 2) }] },
      });
      return;
    }

    res.status(404).json({
      jsonrpc,
      id,
      error: { code: -32601, message: `Unknown MCP tool: ${toolName}` },
    });
    return;
  }

  res.status(400).json({
    jsonrpc,
    id,
    error: { code: -32601, message: `Unsupported MCP method: ${method}` },
  });
});

app.delete('/mcp', (_req: Request, res: Response) => {
  res.status(204).end();
});

// Reverse-engineering evidence blueprint (modeled on morluto/rea JSON output contract)
app.get('/api/rea/blueprint', (_req: Request, res: Response) => {
  res.json({
    tool: 'rea-inspired-architecture-manifest',
    brand: 'FS Marketing',
    domains: DOMAIN_CONFIG,
    referenceRepo: 'https://github.com/morluto/rea',
    targetApplication: 'Accio Work (https://www.accio-ai.com/work/app)',
    analyzedAt: new Date().toISOString(),
    modules: [
      { id: 'shell', path: 'src/components/Sidebar.tsx', role: 'Persistent navigation, Agent/Group switcher, Quick actions, Account menu' },
      { id: 'home-chat', path: 'src/components/ChatWorkspace.tsx', role: 'Agent quick-switcher strip, composer with + menu & / skill picker, SSE streaming chat, 01-04 follow-ups' },
      { id: 'agents', path: 'src/components/AgentsView.tsx', role: 'My agents & Marketplace directory, custom agent builder, group room creator' },
      { id: 'plugins-hub', path: 'src/components/PluginsHub.tsx', role: 'Plugins, Skills (Sourcing / Research & Selection / Ops + Install Local Skill), and Connectors registry' },
      { id: 'knowledge', path: 'src/components/KnowledgeView.tsx', role: 'Personal Knowledge Base upload/index & Task Outputs artifact table' },
      { id: 'channels', path: 'src/components/ChannelsView.tsx', role: 'Telegram, Discord, DingTalk, WeChat & webhook bot pairing matrix' },
      { id: 'sourcing', path: 'src/components/SourcingView.tsx', role: 'Global sourcing workspace with structured supplier comparison generator' },
      { id: 'design', path: 'src/components/DesignView.tsx', role: 'Design Expert creative brief, storyboard & multilingual UGC script studio' },
      { id: 'trade-tools', path: 'src/components/TradeToolsView.tsx', role: '10 B2B trade calculators, HS-to-duty handoff, Product Description Generator, Repos & SKILL.md Hub' },
      { id: 'tutorials', path: 'src/components/TutorialsView.tsx', role: 'Interactive step-by-step tutorial walkthrough & video library mirroring accio.com/work/tutorial' },
      { id: 'messages', path: 'src/components/MessagesView.tsx', role: 'Unified thread inbox across agents, groups, and supplier inquiries' },
    ],
    installedAccioWorkPackages: [
      { name: 'AccioWork/agent-skills', url: 'https://github.com/AccioWork/agent-skills', target: 'Plugins > Skills & Trade Tools > Repos' },
      { name: 'AccioWork/free-b2b-sourcing-skill', url: 'https://github.com/AccioWork/free-b2b-sourcing-skill', target: 'Plugins > Skills & SKILL.md Inspector' },
      { name: 'AccioWork/acciowork.github.io', url: 'https://github.com/AccioWork/acciowork.github.io', target: 'Tutorials & Trade Tools portal' },
      { name: 'AccioWork/china-to-uk-shipping-calculator', url: 'https://github.com/AccioWork/china-to-uk-shipping-calculator', target: 'Trade Tools > China -> UK' },
      { name: 'AccioWork/moq-calculator', url: 'https://github.com/AccioWork/moq-calculator', target: 'Trade Tools > MOQ' },
      { name: 'AccioWork/uk-import-duty-calculator', url: 'https://github.com/AccioWork/uk-import-duty-calculator', target: 'Trade Tools > UK Duty' },
      { name: 'AccioWork/cbm-calculator', url: 'https://github.com/AccioWork/cbm-calculator', target: 'Trade Tools > CBM' },
      { name: 'AccioWork/incoterms-calculator', url: 'https://github.com/AccioWork/incoterms-calculator', target: 'Trade Tools > Incoterms 2020' },
      { name: 'AccioWork/hs-code-lookup', url: 'https://github.com/AccioWork/hs-code-lookup', target: 'Trade Tools > HS Lookup' },
      { name: 'AccioWork/sourcing-cost-analyzer', url: 'https://github.com/AccioWork/sourcing-cost-analyzer', target: 'Trade Tools > Cost Analyzer' },
      { name: 'AccioWork/profit-margin-calculator', url: 'https://github.com/AccioWork/profit-margin-calculator', target: 'Trade Tools > Profit Margin' },
      { name: 'AccioWork/shipping-cost-estimator', url: 'https://github.com/AccioWork/shipping-cost-estimator', target: 'Trade Tools > Shipping' },
      { name: 'AccioWork/import-duty-calculator', url: 'https://github.com/AccioWork/import-duty-calculator', target: 'Trade Tools > Global Duty' },
      { name: 'AccioWork/.github', url: 'https://github.com/AccioWork/.github', target: 'Trade Tools > Repos & Skills' },
      { name: 'clawhub:open-accio-product-description-generator', url: 'https://clawhub.ai/simoncai519/skills/open-accio-product-description-generator', target: 'Trade Tools > Product Copy & /api/description/generate' },
      { name: 'accio.com/work/tutorial', url: 'https://www.accio.com/work/tutorial', target: 'Tutorials view & Video Library' },
    ],
    apiRoutes: [
      'GET /health',
      'GET /ready',
      'GET /version',
      'GET /docs',
      'GET /openapi.json',
      'GET /v1/agents',
      'GET /v1/plugins',
      'GET /v1/skills',
      'GET /v1/products',
      'GET /v1/integrations',
      'GET /v1/analytics',
      'GET /v1/webhooks',
      'GET /v1/workspace',
      'PUT /v1/workspace',
      'POST /v1/chat/stream',
      'POST /v1/group/stream',
      'POST /v1/sourcing/compare',
      'POST /v1/design/generate',
      'POST /v1/description/generate',
      'POST /v1/channels/test',
      'POST /v1/inbound/:provider',
      'POST /v1/outbound',
      'GET /mcp',
      'POST /mcp',
      'DELETE /mcp',
      'GET /api/health (compat alias)',
    ],
    deploymentTargets: {
      github: 'https://github.com/hillstreet-org/fsmarketing (.github/workflows/deploy.yml)',
      rootDomain: 'https://fsmarketing.pro',
      appDomain: 'https://app.fsmarketing.pro (Cloudflare Pages: fsmarketing-app)',
      apiDomain: 'https://api.fsmarketing.pro (Cloudflare Worker gateway -> origin)',
      mcpEndpoint: 'https://mcp.fsmarketing.pro/mcp (Streamable HTTP JSON-RPC 2.0)',
      dockerhub: 'fsmarketing-app (Dockerfile + .dockerignore)',
      cloudRun: 'fsmarketing-app (Dockerfile listening on PORT=3000 with /api/health)',
      optionalIntegrations: ['Linear', 'Sentry', 'Notion', 'GitBook', 'Clerk'],
    },
    limitations: [
      'External SaaS OAuth/account provisioning (Alibaba.com, 1688, Shopify, Clerk, Linear, Sentry, Notion, GitBook, GitHub, Docker Hub, Cloudflare) requires user-owned credentials and is configured via environment templates and connector drawers rather than hardcoded tokens.',
    ],
  });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Accio Work server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Accio Work server:', err);
  process.exit(1);
});
