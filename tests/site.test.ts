import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import nextConfig from "../next.config";
import robots from "../src/app/robots";
import sitemap from "../src/app/sitemap";
import { COURSES } from "../src/lib/course";
import { COMPARISONS } from "../src/lib/comparisons";
import { APP_NAME, GUIDE_COURSES, guideUnits, PUBLIC_PAGES, SITE_URL, slug } from "../src/lib/site";

/** Every page's address, read from the files in src/app. Folders in brackets, like "(screens)", aren't part of it. */
const pages = readdirSync("src/app", { recursive: true, encoding: "utf8" })
  .map((file) => file.replaceAll("\\", "/"))
  .filter((file) => /(^|\/)page\.tsx$/.test(file))
  .map((file) => "/" + file.split("/").slice(0, -1).filter((part) => !part.startsWith("(")).join("/"));

test("every page is either offered to search engines or kept out of results", async () => {
  const rule = (await nextConfig.headers!()).find((r) => r.headers.some((h) => h.key === "X-Robots-Tag" && h.value === "noindex"));
  const hidden = rule!.source.match(/^\/:screen\((.+)\)\/:path\*$/)![1].split("|");
  const offered = PUBLIC_PAGES.map((p) => p.replace(/^(\/languages)\/[^/]+\/[^/]+$/, "$1/[id]/[unit]").replace(/^(\/languages)\/[^/[]+$/, "$1/[id]").replace(/^(\/compare)\/.+$/, "$1/[app]"));

  assert.ok(pages.length > 40, `found only ${pages.length} pages`);
  for (const page of pages) {
    if (page === "/languages/[id]/[unit]" && !offered.includes(page)) continue; // not read by a native speaker yet: see the test below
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

test("a guide nobody has checked stays out of search results, and every address is used once", async () => {
  const { generateMetadata } = await import("../src/app/(screens)/languages/[id]/[unit]/page");
  for (const { id, read } of GUIDE_COURSES) {
    const slugs = guideUnits(id).map((u) => slug(u.title));
    assert.ok(slugs.length > 0 && slugs.every(Boolean));
    assert.equal(new Set(slugs).size, slugs.length);
    const { robots: rule } = await generateMetadata({ params: Promise.resolve({ id, unit: slugs[0] }), searchParams: Promise.resolve({}) });
    assert.deepEqual(rule, read ? undefined : { index: false });
    assert.equal(PUBLIC_PAGES.includes(`/languages/${id}/${slugs[0]}`), read);
  }
});

test("titles and descriptions fit in a search result", async () => {
  const { generateMetadata } = await import("../src/app/(screens)/languages/[id]/page");
  for (const { meta } of COURSES) {
    const { title, description } = await generateMetadata({ params: Promise.resolve({ id: meta.id }), searchParams: Promise.resolve({}) });
    assert.ok(`${title} · ${APP_NAME}`.length <= 62, `${title} is too long`);
    assert.ok(description!.length <= 160, `${meta.id}: the description is too long`);
  }
});

test("a comparison names its sources", () => {
  for (const c of COMPARISONS) assert.ok(c.sources.length > 0 && c.sources.every((s) => s.href.startsWith("https://")), c.name);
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
