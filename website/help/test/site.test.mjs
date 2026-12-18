// Checks the built knowledge base in ../public/help: every page in the sidebar exists, and every local link and
// image on every page points at a file that was built.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const OUT = new URL("../../public/help/", import.meta.url).pathname;
const pages = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (name.endsWith(".html")) pages.push(p);
  }
};
walk(OUT);

test("every article in the sidebar is built", () => {
  const config = readFileSync(new URL("../astro.config.mjs", import.meta.url), "utf8");
  const slugs = [...config.matchAll(/"([a-z-]+)"/g)].map((m) => m[1]).filter((s) => existsSync(new URL(`../src/content/docs/${s}.md`, import.meta.url)));
  const docs = readdirSync(new URL("../src/content/docs/", import.meta.url)).filter((f) => f.endsWith(".md")).map((f) => f.slice(0, -3));
  assert.deepEqual([...slugs].sort(), [...docs].sort(), "each article is in the sidebar exactly once");
  for (const slug of docs) assert.ok(existsSync(join(OUT, slug, "index.html")), slug);
});

test("local links and images resolve", () => {
  for (const page of pages) {
    const html = readFileSync(page, "utf8");
    for (const [, url] of html.matchAll(/(?:href|src)="(\/help\/[^"#?]*)/g)) {
      const file = join(OUT, url.slice("/help/".length), url.endsWith("/") ? "index.html" : "");
      assert.ok(existsSync(file), `${page.slice(OUT.length)} -> ${url}`);
    }
  }
});
