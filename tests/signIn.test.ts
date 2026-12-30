import { test } from "node:test";
import assert from "node:assert/strict";
import { safeNext } from "../src/lib/nextPath";
import { hasProgress, initialSaved } from "../src/lib/progressStore";

const at = (next: string | null) => safeNext(next, "https://app.test");

test("after signing in, pages of the app open as asked", () => {
  for (const p of ["/review", "/settings/account", "/lesson?unit=2#top", "/"]) assert.equal(at(p), p);
});

test("after signing in, nobody is sent to another website", () => {
  for (const p of [null, "", "review", "https://evil.test", "//evil.test", "/\\evil.test", "/\\/evil.test", "/\t/evil.test", "/\n/evil.test", "/.//evil.test", "/x/..//evil.test", "javascript:alert(1)"]) assert.equal(at(p), "/course", JSON.stringify(p));
});

test("an account counts as empty until something was learned, whatever its settings", () => {
  assert.equal(hasProgress(null), false);
  assert.equal(hasProgress(initialSaved), false);
  assert.equal(hasProgress({ ...initialSaved, onboarded: true, dailyGoal: 20, lessonsDone: { 1: 0 }, updatedAt: 5 }), false);
  assert.equal(hasProgress({ autoAdded: { day: "", n: 0 }, cards: {} }), false); // another course's blank part
  assert.equal(hasProgress({ ...initialSaved, lessonsDone: { 1: 1 } }), true);
  assert.equal(hasProgress({ ...initialSaved, days: { "2026-12-30": 2 } }), true);
  assert.equal(hasProgress({ cards: { hola: { es: "hola", en: "hello", stage: 1, due: "2027-01-02", misses: 0 } } }), true);
});
