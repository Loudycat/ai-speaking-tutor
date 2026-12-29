/* Free learners must never cost anything: every route that reaches a paid provider has to go through aiGate. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const API = join(import.meta.dirname, "../src/app/api");
const routes = readdirSync(API, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith("route.ts"));
/** What the code of a route that spends money mentions. */
const PAID = /@\/lib\/ai"|@\/lib\/geminiVoice"|@\/lib\/aiLog"|generativelanguage\.googleapis|speech\.microsoft|api\.anthropic/;

test("every paid route asks aiGate first", () => {
  const paid = routes.filter((f) => PAID.test(readFileSync(join(API, f), "utf8")));
  assert.deepEqual(paid.map((f) => f.split(/[\\/]/)[0]).sort(), ["checkpoint", "pronounce", "speak", "speak-check", "talk", "transcribe", "translate"]);
  for (const f of paid) assert.match(readFileSync(join(API, f), "utf8"), /await aiGate\(/, f);
});

test("only Free talk can be opened to everyone, by the admin's switch", () => {
  for (const f of routes) for (const [, args] of readFileSync(join(API, f), "utf8").matchAll(/aiGate\(([^)]*)\)/g)) {
    if (args.includes(",")) assert.match(f, /^talk/, f);
  }
});
