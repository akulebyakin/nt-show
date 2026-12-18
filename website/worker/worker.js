// ntshow.app: serves website/public from the main branch of this repo.
// Pages and media are cached at Cloudflare's edge; a push to main shows up within CACHE_TTL.
const ORIGIN = "https://raw.githubusercontent.com/akulebyakin/nt-show/main/website/public";
const CACHE_TTL = 300;
const TYPES = { html: "text/html; charset=utf-8", jpg: "image/jpeg", png: "image/png", mp4: "video/mp4", svg: "image/svg+xml", txt: "text/plain; charset=utf-8", xml: "application/xml" };

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (url.hostname === "www.ntshow.app") return Response.redirect("https://ntshow.app" + url.pathname + url.search, 301);
    if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method not allowed", { status: 405 });
    let path = url.pathname;
    if (path.endsWith("/")) path += "index.html";
    if (path.includes("..")) return new Response("Not found", { status: 404 });
    const ext = path.split(".").pop().toLowerCase();
    const type = TYPES[ext];
    if (!type) return new Response("Not found", { status: 404 });
    const headers = {};
    const range = request.headers.get("range");
    if (range) headers.range = range;
    const res = await fetch(ORIGIN + path, { headers, cf: { cacheEverything: true, cacheTtl: CACHE_TTL } });
    if (res.status !== 200 && res.status !== 206) return new Response("Not found", { status: 404, headers: { "content-type": "text/plain" } });
    const out = new Headers();
    out.set("content-type", type);
    for (const h of ["content-length", "content-range", "etag"]) if (res.headers.get(h)) out.set(h, res.headers.get(h));
    out.set("accept-ranges", "bytes");
    out.set("cache-control", ext === "html" ? "public, max-age=60" : "public, max-age=86400");
    out.set("x-content-type-options", "nosniff");
    out.set("referrer-policy", "strict-origin-when-cross-origin");
    return new Response(request.method === "HEAD" ? null : res.body, { status: res.status, headers: out });
  },
};
