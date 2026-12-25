import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import nextConfig from "../next.config";
import robots from "../src/app/robots";
import sitemap from "../src/app/sitemap";
import { COURSES } from "../src/lib/course";
import { PUBLIC_PAGES, SITE_URL } from "../src/lib/site";

/** Every page's address, read from the files in src/app. Folders in brackets, like "(screens)", aren't part of it. */
const pages = readdirSync("src/app", { recursive: true, encoding: "utf8" })
  .map((file) => file.replaceAll("\\", "/"))
  .filter((file) => /(^|\/)page\.tsx$/.test(file))
  .map((file) => "/" + file.split("/").slice(0, -1).filter((part) => !part.startsWith("(")).join("/"));

test("every page is either offered to search engines or kept out of results", async () => {
  const rule = (await nextConfig.headers!()).find((r) => r.headers.some((h) => h.key === "X-Robots-Tag" && h.value === "noindex"));
  const hidden = rule!.source.match(/^\/:screen\((.+)\)\/:path\*$/)![1].split("|");
  const offered = PUBLIC_PAGES.map((p) => (/^\/languages\/./.test(p) ? "/languages/[id]" : p));

  assert.ok(pages.length > 40, `found only ${pages.length} pages`);
  for (const page of pages) {
    const isHidden = hidden.includes(page.split("/")[1]);
    assert.notEqual(offered.includes(page), isHidden, `${page} must be in src/lib/site.ts (offered) or next.config.ts (kept out), and not in both`);
  }
  for (const page of offered) assert.ok(pages.includes(page), `${page} is offered but doesn't exist`);
  for (const name of hidden) assert.ok(name === "api" || pages.some((p) => p.split("/")[1] === name), `${name} is kept out but doesn't exist`);
});

test("the sitemap lists each public page once, with its full address", () => {
  const urls = sitemap().map((entry) => entry.url);
  assert.equal(new Set(urls).size, urls.length);
  for (const url of urls) assert.equal(new URL(url).origin, SITE_URL);
  for (const course of COURSES) assert.ok(urls.includes(`${SITE_URL}/languages/${course.meta.id}`), `${course.meta.id} is missing`);
});

test("robots.txt blocks nothing, so the noindex header can be read, and points to the sitemap", () => {
  const { rules, sitemap: address } = robots();
  assert.deepEqual(rules, { userAgent: "*", allow: "/" });
  assert.equal(address, `${SITE_URL}/sitemap.xml`);
});

test("the old Spanish address leads to the one Spanish page", async () => {
  const redirects = await nextConfig.redirects!();
  assert.ok(Array.isArray(redirects) && redirects.some((r) => r.source === "/spanish" && r.destination === "/languages/es" && "permanent" in r && r.permanent));
  assert.ok(!pages.includes("/spanish"));
});
