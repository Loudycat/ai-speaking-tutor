/* A learner's saved things move from the app's old name to the new one, and none are lost. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { moveOldStorage } from "@/lib/oldName";

/** Runs the script on a pretend browser storage. `full`: nothing new fits in it. */
function run(saved: Record<string, string>, full = false) {
  const box: Record<string, string> = { ...saved };
  const methods = {
    getItem: (k: string) => (k in box ? box[k] : null),
    setItem: (k: string, v: string) => { if (full && !k.startsWith("talkly")) throw new Error("full"); box[k] = v; },
    removeItem: (k: string) => { delete box[k]; },
  };
  const localStorage = new Proxy(box, { get: (_, k) => methods[k as keyof typeof methods] });
  new Function("localStorage", moveOldStorage)(localStorage);
  return box;
}

test("everything moves, in every course, and other things stay", () => {
  assert.deepEqual(run({ "talkly-progress-v2": "a", "talkly-progress-v2:fr": "b", "talkly:welcome-dismissed": "1", "st-locale": "es" }),
    { "loudycat-progress-v2": "a", "loudycat-progress-v2:fr": "b", "loudycat:welcome-dismissed": "1", "st-locale": "es" });
});
test("what is already under the new name wins, and a second run changes nothing", () => {
  const once = run({ "talkly-course": "fr", "loudycat-course": "ja" });
  assert.deepEqual(once, { "loudycat-course": "ja" });
  assert.deepEqual(run(once), once);
});
test("a full browser keeps the old one", () => {
  assert.deepEqual(run({ "talkly-memory-v1": "[1]" }, true), { "talkly-memory-v1": "[1]" });
});
