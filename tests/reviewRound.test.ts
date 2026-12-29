import assert from "node:assert/strict";
import { test } from "node:test";
import { answered, type Card } from "../src/lib/progressStore";
import { after, ROUND, startRound, strength } from "../src/lib/reviewRound";

const card = (es: string, stage = 1, due = "2026-12-20"): Card => ({ es, en: es, stage, due, misses: 0 });
const names = (turns: { card: Card }[]) => turns.map((t) => t.card.es).join("");

test("a round has at most ten phrases, however many wait", () => {
  assert.equal(startRound(Array.from({ length: 80 }, (_, i) => card(String(i)))).length, ROUND);
});

test("a missed phrase comes back after three others, a known one doesn't", () => {
  const turns = startRound([..."abcdef"].map((x) => card(x)));
  assert.equal(names(after(turns, true)), "bcdef");
  assert.equal(names(after(turns, false)), "bcdaef");
  assert.equal(names(after(turns.slice(0, 2), false)), "ba");
});

test("a phrase that keeps going wrong is let go, so a round always ends", () => {
  let turns = startRound([card("a"), card("b")]), n = 0;
  while (turns.length) { turns = after(turns, false); n++; }
  assert.equal(n, 6);
});

test("a right answer before its day moves nothing, a wrong one brings the phrase back tomorrow", () => {
  const early = card("a", 2, "2026-12-30");
  assert.equal(answered(early, true, "2026-12-29"), early);
  assert.deepEqual(answered(early, false, "2026-12-29"), { ...early, stage: 0, due: "2026-12-30", misses: 1 });
  assert.equal(answered(card("a", 2, "2026-12-29"), true, "2026-12-29").stage, 3);
});

test("strength counts every phrase once", () => {
  assert.deepEqual(strength([0, 1, 2, 3, 5].map((s) => card("x", s))), { fresh: 1, growing: 2, strong: 2 });
});
