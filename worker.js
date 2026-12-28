const DEFAULT_ORIGIN = "https://fsmarketing-380011800748.asia-southeast1.run.app";

export default {
  async fetch(request, env) {
    const origin = env.ORIGIN_URL || DEFAULT_ORIGIN;
    const url = new URL(request.url);
    const target = new URL(url.pathname + url.search, origin);

    const headers = new Headers(request.headers);
    headers.set("Host", new URL(origin).host);
    headers.set("X-Forwarded-Host", url.host);
    headers.set("X-Forwarded-Proto", "https");

    const init = { method: request.method, headers, redirect: "manual" };
    if (request.method !== "GET" && request.method !== "HEAD") init.body = request.body;

    const resp = await fetch(target.toString(), init);
    const out = new Response(resp.body, resp);
    out.headers.set("X-Served-By", "fsmarketing-web");
    return out;
  },
};
