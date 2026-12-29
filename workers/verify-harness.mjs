// Verifies the gateway's Clerk token checks against a locally generated RSA key.
import { verifyClerkToken } from "./mcp-gateway/index.mjs";
import crypto from "node:crypto";

const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: "jwk" }), kid: "kid_test_1", use: "sig", alg: "RS256" };
const iss = "https://clerk.fsmarketing.pro";
const resource = "https://mcp.fsmarketing.pro/mcp";
const env = { CLERK_ISSUER: iss, MCP_RESOURCE_URL: resource, JWKS_FETCH: async () => new Response(JSON.stringify({ keys: [jwk] }), { headers: { "content-type": "application/json" } }) };

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
function sign(claims, header = { alg: "RS256", typ: "JWT", kid: "kid_test_1" }) {
  const h = b64(header), p = b64(claims);
  const sig = crypto.sign("RSA-SHA256", Buffer.from(`${h}.${p}`), privateKey).toString("base64url");
  return `${h}.${p}.${sig}`;
}
const now = Math.floor(Date.now() / 1000);
const base = { iss, aud: resource, sub: "user_test", sid: "sess_test", iat: now, nbf: now, exp: now + 600 };

const results = {};
const signed = sign(base);
results.jwks_down = await verifyClerkToken(signed, { ...env, JWKS_FETCH: async () => new Response("down", { status: 503 }) }).then(() => "UNEXPECTED_ACCEPT").catch((e) => "rejected:" + e.message);
results.jwks_invalid = await verifyClerkToken(signed, { ...env, JWKS_FETCH: async () => new Response(JSON.stringify({ keys: [] }), { headers: { "content-type": "application/json" } }) }).then(() => "UNEXPECTED_ACCEPT").catch((e) => "rejected:" + e.message);
results.valid = await verifyClerkToken(signed, env).then((c) => c.sub);
const cases = {
  wrong_audience: { ...base, aud: "https://app.fsmarketing.pro" },
  expired: { ...base, exp: now - 1 },
  not_yet_valid: { ...base, nbf: now + 600 },
  wrong_issuer: { ...base, iss: "https://other.example" },
  missing_subject: { iss, aud: resource, exp: now + 600 },
  array_audience: { ...base, aud: [resource, "other"] },
};
for (const [name, claims] of Object.entries(cases)) {
  try {
    const c = await verifyClerkToken(sign(claims), env);
    results[name] = name === "array_audience" ? "accepted:" + c.sub : "UNEXPECTED_ACCEPT";
  } catch (e) {
    results[name] = "rejected:" + e.message;
  }
}
// tampered payload / signature / alg
const good = sign(base);
const [h, p, s] = good.split(".");
results.tampered_payload = await verifyClerkToken(`${h}.${b64({ ...base, sub: "attacker" })}.${s}`, env).then(() => "UNEXPECTED_ACCEPT").catch((e) => "rejected:" + e.message);
results.tampered_signature = await verifyClerkToken(`${h}.${p}.${s.slice(0, -4)}AAAA`, env).then(() => "UNEXPECTED_ACCEPT").catch((e) => "rejected:" + e.message);
results.hs256_alg = await verifyClerkToken(sign(base, { alg: "HS256", kid: "kid_test_1" }), env).then(() => "UNEXPECTED_ACCEPT").catch((e) => "rejected:" + e.message);
results.unknown_kid = await verifyClerkToken(sign({ ...base }, { alg: "RS256", kid: "kid_other" }), env).then(() => "UNEXPECTED_ACCEPT").catch((e) => "rejected:" + e.message);
results.not_a_jwt = await verifyClerkToken("not-a-jwt", env).then(() => "UNEXPECTED_ACCEPT").catch((e) => "rejected:" + e.message);

console.log(JSON.stringify(results, null, 1));
