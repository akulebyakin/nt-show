// ntshow.app: serves website/public from the main branch of this repo.
// Pages and media are cached at Cloudflare's edge; a push to main shows up within CACHE_TTL.
const ORIGIN = "https://raw.githubusercontent.com/akulebyakin/nt-show/main/website/public";
const CACHE_TTL = 300;
const TYPES = {
  html: "text/html; charset=utf-8",
  css: "text/css; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  json: "application/json",
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  svg: "image/svg+xml",
  ico: "image/x-icon",
  woff2: "font/woff2",
  mp4: "video/mp4",
  txt: "text/plain; charset=utf-8",
  xml: "application/xml",
  // Search index of the knowledge base (Pagefind): already compressed binary files.
  pagefind: "application/octet-stream",
  pf_meta: "application/octet-stream",
  pf_index: "application/octet-stream",
  pf_fragment: "application/octet-stream",
};

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (url.hostname === "www.ntshow.app") return Response.redirect("https://ntshow.app" + url.pathname + url.search, 301);
    if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method not allowed", { status: 405 });
    let path = url.pathname;
    if (path.includes("..")) return new Response("Not found", { status: 404 });
    // The knowledge base (ntshow.app/help) has a folder per page: /help/cloud -> /help/cloud/
    const last = path.split("/").pop();
    if (last && !last.includes(".")) return Response.redirect(url.origin + path + "/" + url.search, 301);
    if (path.endsWith("/")) path += "index.html";
    const ext = path.split(".").pop().toLowerCase();
    const type = TYPES[ext];
    const isHelp = path.startsWith("/help/");
    if (!type) return notFound(isHelp);
    const headers = {};
    const range = request.headers.get("range");
    if (range) headers.range = range;
    const res = await fetch(ORIGIN + path, { headers, cf: { cacheEverything: true, cacheTtl: CACHE_TTL } });
    if (res.status !== 200 && res.status !== 206) return notFound(isHelp && ext === "html");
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

// A missing knowledge base page gets its own 404 page; anything else a plain one.
async function notFound(helpPage) {
  if (helpPage) {
    const res = await fetch(ORIGIN + "/help/404.html", { cf: { cacheEverything: true, cacheTtl: CACHE_TTL } });
    if (res.ok) return new Response(res.body, { status: 404, headers: { "content-type": TYPES.html, "cache-control": "public, max-age=60" } });
  }
  return new Response("Not found", { status: 404, headers: { "content-type": "text/plain" } });
}
