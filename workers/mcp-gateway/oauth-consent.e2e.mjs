/**
 * End-to-end MCP authorization test: Clerk sign-in -> OAuth consent -> PKCE
 * code exchange -> authenticated JSON-RPC `tools/list` on
 * https://mcp.fsmarketing.pro/mcp.
 *
 * Inputs (environment):
 *   CLERK_OAUTH_CLIENT_ID      OAuth application client id
 *   CLERK_OAUTH_CLIENT_SECRET  OAuth application client secret
 *   CLERK_SIGNIN_TOKEN         one-time sign-in ticket for a test user
 *   MCP_URL                    default https://mcp.fsmarketing.pro/mcp
 *   REDIRECT_URI               default https://mcp.fsmarketing.pro/oauth/callback
 *   CHROME_PATH                Playwright Chromium binary (full build, not headless shell)
 *
 * Run headful so the managed challenge on accounts.fsmarketing.pro clears:
 *   xvfb-run -a -s "-screen 0 1440x1000x24" node oauth-consent.e2e.mjs
 */
import { chromium } from 'playwright-core';
import crypto from 'node:crypto';

const {
  CLERK_OAUTH_CLIENT_ID: clientId,
  CLERK_OAUTH_CLIENT_SECRET: clientSecret,
  CLERK_SIGNIN_TOKEN: ticket,
  MCP_URL = 'https://mcp.fsmarketing.pro/mcp',
  REDIRECT_URI = 'https://mcp.fsmarketing.pro/oauth/callback',
  CHROME_PATH,
} = process.env;

if (!clientId || !clientSecret || !ticket || !CHROME_PATH) {
  console.error('Missing env: CLERK_OAUTH_CLIENT_ID, CLERK_OAUTH_CLIENT_SECRET, CLERK_SIGNIN_TOKEN, CHROME_PATH');
  process.exit(2);
}

const verifier = crypto.randomBytes(48).toString('base64url');
const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
const state = `st_${crypto.randomBytes(6).toString('hex')}`;
const report = { steps: [], ok: false };

const browser = await chromium.launch({
  executablePath: CHROME_PATH,
  headless: false,
  args: ['--no-sandbox', '--disable-blink-features=AutomationControlled', '--disable-gpu-sandbox'],
});
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();

  await page.goto(`https://accounts.fsmarketing.pro/sign-in?__clerk_ticket=${encodeURIComponent(ticket)}`, {
    waitUntil: 'domcontentloaded',
    timeout: 60000,
  });
  await page.waitForTimeout(6000);
  report.steps.push({ signed_in: page.url().startsWith('https://fsmarketing.pro') || page.url().includes('app.fsmarketing.pro') });

  const authorize = new URL('https://clerk.fsmarketing.pro/oauth/authorize');
  for (const [key, value] of Object.entries({
    client_id: clientId,
    redirect_uri: REDIRECT_URI,
    response_type: 'code',
    scope: 'openid profile email offline_access',
    resource: MCP_URL,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    state,
  })) {
    authorize.searchParams.set(key, value);
  }
  await page.goto(authorize.toString(), { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(3500);

  // Clerk redirects to the consent screen through an app handshake hop.
  for (let hop = 0; hop < 4; hop += 1) {
    const next = new URL(page.url()).searchParams.get('redirect_url');
    if (!next) break;
    await page.goto(decodeURIComponent(next), { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForTimeout(3500);
  }

  // The consent screen sits behind a managed challenge; allow reloads.
  let cleared = false;
  for (let attempt = 0; attempt < 6 && !cleared; attempt += 1) {
    for (let poll = 0; poll < 6; poll += 1) {
      const text = await page.evaluate(() => document.body.innerText).catch(() => '(nav)');
      if (!/Performing security verification|not a bot|\(nav\)/i.test(text)) {
        cleared = true;
        break;
      }
      await page.waitForTimeout(2000);
    }
    if (!cleared) {
      await page.reload({ waitUntil: 'domcontentloaded', timeout: 40000 }).catch(() => {});
      await page.waitForTimeout(3000);
    }
  }
  report.steps.push({ consent_screen: cleared });

  const allow = page.locator('button', { hasText: /^(Allow|Authorize|Approve)$/i }).first();
  if (cleared && (await allow.count())) {
    await allow.click({ timeout: 8000 });
    await page.waitForTimeout(5000);
  }

  const code = new URL(page.url()).searchParams.get('code');
  report.steps.push({ authorization_code: Boolean(code) });
  if (!code) throw new Error(`no authorization code at ${page.url().slice(0, 160)}`);

  const tokenResponse = await fetch('https://clerk.fsmarketing.pro/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: REDIRECT_URI,
      client_id: clientId,
      client_secret: clientSecret,
      code_verifier: verifier,
    }),
  });
  const token = await tokenResponse.json();
  report.steps.push({ token_status: tokenResponse.status });
  if (!token.access_token) throw new Error(`token exchange failed: ${JSON.stringify(token).slice(0, 200)}`);

  const claims = JSON.parse(Buffer.from(token.access_token.split('.')[1], 'base64url').toString());
  report.audience = claims.aud;
  report.scope = claims.scp || claims.scope;

  const rpc = await fetch(MCP_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      Authorization: `Bearer ${token.access_token}`,
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
  });
  const payload = await rpc.json();
  const tools = payload.result?.tools || [];
  report.mcp_status = rpc.status;
  report.tools = tools.map((tool) => tool.name);

  // Refresh-token grant: proves the client secret authenticates the renewal
  // path and that the rotated refresh token can mint a working access token.
  let refreshOk = false;
  if (token.refresh_token) {
    const refreshResponse = await fetch('https://clerk.fsmarketing.pro/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: token.refresh_token,
        client_id: clientId,
        client_secret: clientSecret,
      }),
    });
    const refreshed = await refreshResponse.json();
    report.refresh_status = refreshResponse.status;
    report.refresh_rotated = Boolean(refreshed.refresh_token && refreshed.refresh_token !== token.refresh_token);
    report.refresh_expires_in = refreshed.expires_in ?? null;
    if (refreshed.access_token) {
      const after = await fetch(MCP_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          Authorization: `Bearer ${refreshed.access_token}`,
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' }),
      });
      const afterPayload = await after.json();
      report.refresh_mcp_status = after.status;
      report.refresh_tools = (afterPayload.result?.tools || []).length;
      refreshOk = after.status === 200 && (afterPayload.result?.tools || []).length > 0;
      if (refreshOk) {
        token.access_token = refreshed.access_token;
        token.refresh_token = refreshed.refresh_token || token.refresh_token;
        token.expires_in = refreshed.expires_in ?? token.expires_in;
        token.scope = refreshed.scope || token.scope;
      }
    }
  }
  report.refresh_ok = refreshOk;

  // Optional: hand the token set to the caller (never printed to stdout).
  if (process.env.MCP_TOKEN_OUT) {
    const fs = await import('node:fs');
    fs.writeFileSync(
      process.env.MCP_TOKEN_OUT,
      JSON.stringify(
        {
          access_token: token.access_token,
          refresh_token: token.refresh_token,
          token_type: token.token_type,
          scope: token.scope,
          expires_in: token.expires_in,
          obtained_at: new Date().toISOString(),
        },
        null,
        1,
      ),
    );
  }

  report.ok = rpc.status === 200 && tools.length > 0 && (!token.refresh_token || refreshOk);
} catch (error) {
  report.error = String(error).slice(0, 300);
} finally {
  await browser.close();
}

console.log(JSON.stringify(report, null, 1));
process.exit(report.ok ? 0 : 1);
