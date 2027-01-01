import { test } from "node:test";
import assert from "node:assert/strict";
import { isSource, sourceName, sourceOf } from "../src/lib/source";

const at = (query = "") => `https://example.com/${query}`;

test("the page a link was on says where someone came from", () => {
  for (const [referrer, source] of [
    ["https://www.google.com/", "google"], ["https://www.google.co.uk/", "google"], ["https://google.com.br/", "google"], ["android-app://com.google.android.googlequicksearchbox/", "google"],
    ["https://www.bing.com/search?q=x", "search"], ["https://duckduckgo.com/", "search"], ["https://chatgpt.com/", "ai"], ["https://gemini.google.com/", "ai"],
    ["https://www.tiktok.com/@someone", "tiktok"], ["https://l.instagram.com/", "instagram"], ["https://m.youtube.com/", "youtube"], ["https://t.co/abc", "x"], ["https://lm.facebook.com/", "facebook"],
    ["https://notgoogle.com/", "site"], ["https://netflix.com/", "site"], ["https://someblog.org/post", "site"], ["", "direct"], ["https://example.com/pricing", "direct"], ["https://accounts.google.com/", "direct"],
  ]) assert.equal(sourceOf(at(), referrer), source, referrer);
});

test("our own links win over the page they were on", () => {
  assert.equal(sourceOf(at("?from=friend"), "https://www.google.com/"), "friend");
  assert.equal(sourceOf(at("?from=Ana"), "https://www.tiktok.com/"), "link:ana");
  assert.equal(sourceOf(at("?utm_source=chatgpt.com"), ""), "ai");
  assert.equal(sourceOf(at("?utm_source=ig"), ""), "instagram");
  assert.equal(sourceOf(at("?ttclid=1"), ""), "tiktok");
});

test("whatever is in an address, only a short word is kept", () => {
  for (const from of ["<script>alert(1)</script>", "a".repeat(500), "me@mail.com", "日本", "--", "..", " "]) {
    const source = sourceOf(at(`?from=${encodeURIComponent(from)}`), "");
    assert.ok(isSource(source) && source.length <= 35, `${from} became ${source}`);
  }
  for (const bad of [null, 5, "", "sent", "toString", "link:", "link:A b", "https://x.com"]) assert.ok(!isSource(bad), String(bad));
});

test("each word has a name for the console", () => {
  assert.equal(sourceName("tiktok"), "TikTok");
  assert.equal(sourceName("link:ana"), "Link: ana");
  assert.equal(sourceName(null), "Not known");
});
