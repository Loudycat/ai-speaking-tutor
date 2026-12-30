import assert from "node:assert/strict";
import { test } from "node:test";
import { kanaFor, kanaSteps, readingOf } from "../src/lib/courses/ja/kana";
import { kanaStrokes } from "../src/lib/courses/ja/kanaStrokes";
import { afterTurn, canWrite, judgeStroke, kanaRound, LETTERS, levelAfter, lettersOf, nextLetters, optionsFor, strokePoints, withoutWriting, type KanaStats, type Point } from "../src/lib/kanaRound";

/** The same "random" numbers every time. */
const dice = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const letters = [...lettersOf("hiragana"), ...lettersOf("katakana")];
const strokesOf = Object.fromEntries(Object.entries(kanaStrokes).map(([k, s]) => [k, s.map(strokePoints)]));

const lengthOf = (s: Point[]) => s.slice(1).reduce((n, p, i) => n + Math.hypot(p.x - s[i].x, p.y - s[i].y), 0);
const isDot = (s: Point[]) => lengthOf(s) < 20;

/** Drawn by an unsteady hand: moved, a little bigger or smaller, tilted, wobbling. */
function byHand(line: Point[], random: () => number, much = 1): Point[] {
  const between = (n: number) => (random() * 2 - 1) * n * much;
  const dx = between(6), dy = between(6), size = 1 + between(0.1), turn = between(0.1), cx = line.reduce((n, p) => n + p.x, 0) / line.length, cy = line.reduce((n, p) => n + p.y, 0) / line.length;
  return line.map((p) => {
    const x = (p.x - cx) * size, y = (p.y - cy) * size;
    return { x: cx + x * Math.cos(turn) - y * Math.sin(turn) + dx + between(1.2), y: cy + x * Math.sin(turn) + y * Math.cos(turn) + dy + between(1.2) };
  });
}

test("every single letter of the course can be written", () => {
  for (const k of letters.filter((x) => x.length === 1)) assert.ok(canWrite(k), k);
  assert.equal(canWrite("きゃ"), false);
});

test("a stroke drawn by an unsteady hand counts, for every letter", () => {
  const random = dice(7), wrong: string[] = [];
  let tries = 0;
  for (const [k, strokes] of Object.entries(strokesOf)) strokes.forEach((s, i) => {
    for (let n = 0; n < 40; n++) { tries++; if (judgeStroke(byHand(s, random), strokes, i) !== "right") wrong.push(`${k}${i + 1}`); }
  });
  assert.ok(wrong.length < tries * 0.01, `${wrong.length} of ${tries}: ${[...new Set(wrong)].join(" ")}`);
});

test("a stroke out of turn, or from the wrong end, does not count", () => {
  const passed: string[] = [];
  for (const [k, strokes] of Object.entries(strokesOf)) strokes.forEach((s, i) => {
    // The two dots of が are so close that either may be meant.
    strokes.forEach((other, j) => { if (j !== i && !(isDot(s) && isDot(other)) && judgeStroke(other, strokes, i) === "right") passed.push(`${k}: ${j + 1} for ${i + 1}`); });
    const long = lengthOf(s), ends = Math.hypot(s[0].x - s.at(-1)!.x, s[0].y - s.at(-1)!.y);
    if (long > 35 && ends > 20 && judgeStroke([...s].reverse(), strokes, i) === "right") passed.push(`${k}: ${i + 1} backwards`);
  });
  assert.deepEqual(passed, []);
});

test("a scribble or a tap is no stroke", () => {
  const at = strokesOf["あ"];
  assert.equal(judgeStroke([{ x: 50, y: 50 }], at, 0), "wrong");
  assert.equal(judgeStroke(Array.from({ length: 40 }, (_, i) => ({ x: i % 2 ? 90 : 15, y: 15 + i * 2 })), at, 0), "wrong");
  assert.equal(judgeStroke([...at[1]].reverse(), at, 1), "backwards");
  assert.equal(judgeStroke(at[2], at, 0), "later");
});

test("シ and ツ, ソ and ン are told apart by their strokes", () => {
  for (const [a, b] of [["シ", "ツ"], ["ツ", "シ"], ["ソ", "ン"], ["ン", "ソ"]]) {
    const all = strokesOf[b].every((s, i) => judgeStroke(s, strokesOf[a], i) === "right");
    assert.equal(all, false, `${b} written for ${a}`);
  }
});

test("a question has four letters that sound different, the right one among them", () => {
  for (const k of letters) for (let n = 1; n < 6; n++) {
    const o = optionsFor(k, dice(n * 99));
    assert.equal(o.length, 4, k);
    assert.ok(o.includes(k), k);
    assert.equal(new Set(o.map(readingOf)).size, 4, `${k}: ${o.join(" ")}`);
  }
});

test("a round asks about each letter twice, first by showing the new ones", () => {
  const round = kanaRound(["あ", "い", "う", "え", "お"], {}, true, dice(3));
  assert.equal(round.length, 10);
  for (const k of "あいうえお") {
    const mine = round.filter((t) => t.kana === k);
    assert.deepEqual(mine.map((t) => [t.k, t.last]), [["meet", false], ["hear", true]]);
  }
  round.slice(1).forEach((t, i) => assert.notEqual(t.kana, round[i].kana));
});

test("letters met before are read and written; pairs, and anyone who can't draw, are never asked to write", () => {
  const met: KanaStats = { か: { level: 1, last: "2026-12-29" }, きゃ: { level: 1, last: "2026-12-29" } };
  assert.deepEqual(kanaRound(["か"], met, true).map((t) => t.k), ["read", "write"]);
  assert.deepEqual(kanaRound(["か"], met, false).map((t) => t.k), ["read", "hear"]);
  assert.deepEqual(kanaRound(["きゃ"], met, true).map((t) => t.k), ["read", "hear"]);
  const left = withoutWriting(kanaRound(["か"], met, true));
  assert.ok(left.every((t) => t.k !== "write" && t.options.length === 4));
});

test("a missed letter comes back twice at most", () => {
  let turns = kanaRound(["あ", "い", "う"], {}, true, dice(5)), n = 0;
  while (turns.length) { turns = afterTurn(turns, false); n++; }
  assert.equal(n, 6 * 3);
});

test("a letter is known after three good rounds, on two days at least", () => {
  let s = levelAfter(undefined, true, "2026-12-29");
  s = levelAfter(s, true, "2026-12-29");
  s = levelAfter(s, true, "2026-12-29");
  assert.equal(s.level, 2);
  s = levelAfter(s, true, "2026-12-30");
  assert.equal(s.level, 3);
  assert.equal(levelAfter(s, false, "2026-12-31").level, 2);
});

test("the unit's letters come first, then what is left from before, and every letter gets its turn", () => {
  const day = "2026-12-30", vowels = kanaFor(1);
  assert.deepEqual(nextLetters("hiragana", vowels, {}, day), ["あ", "い", "う", "え", "お"]);
  assert.deepEqual(nextLetters("hiragana", kanaFor(2), {}, day), ["か", "き", "く", "け", "こ"]);
  assert.deepEqual(nextLetters("katakana", vowels, {}, day).slice(0, 2), ["ア", "イ"]);
  const stats: KanaStats = {};
  const end = kanaFor(20);
  for (let i = 1; i <= 60; i++) for (const k of nextLetters("hiragana", end, stats, `2027-01-${String(1 + Math.floor(i / 5)).padStart(2, "0")}`)) stats[k] = levelAfter(stats[k], true, `2027-01-${String(1 + Math.floor(i / 5)).padStart(2, "0")}`);
  assert.ok(lettersOf("hiragana").every((k) => stats[k]), "some letters never came");
  for (const step of kanaSteps) assert.ok(nextLetters(step.script, [step], {}, day).length <= LETTERS);
});
