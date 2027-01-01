import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

/* The service worker keeps copies of pages for offline use. Admin pages have learners' names and emails in them,
   so it must leave them alone: a copy could be shown to the next person on the same browser. */

const ORIGIN = "https://app.example";

function worker() {
  const on: Record<string, (e: unknown) => void> = {};
  const self = { location: { href: `${ORIGIN}/sw.js`, origin: ORIGIN }, addEventListener: (type: string, run: (e: unknown) => void) => { on[type] = run; } };
  const never = () => new Promise(() => {});
  vm.runInNewContext(readFileSync("public/sw.js", "utf8"), { self, URL, Promise, setTimeout: () => 0, caches: { open: never }, fetch: never });
  return (path: string) => {
    let handled = false;
    on.fetch({ request: { method: "GET", mode: "navigate", url: ORIGIN + path, headers: new Headers() }, respondWith: () => { handled = true; } });
    return handled;
  };
}

test("admin pages are never saved on the device", () => {
  const handles = worker();
  for (const p of ["/admin", "/admin/learners", "/admin/learners/abc?range=7", "/admin/export/learners", "/confirm-admin"]) assert.equal(handles(p), false, p);
});

test("learner pages still are", () => {
  const handles = worker();
  for (const p of ["/course", "/review", "/settings", "/administration"]) assert.equal(handles(p), true, p);
});
