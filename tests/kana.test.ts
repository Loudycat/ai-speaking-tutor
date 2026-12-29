import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { kanaChart, kanaFor, kanaSteps, readingOf } from "../src/lib/courses/ja/kana";

const scripts = ["hiragana", "katakana"] as const;

test("the chart shows every kana of its script exactly once", () => {
  for (const s of scripts) {
    const shown = kanaChart(s).flatMap((p) => p.cells).filter((k) => k !== null);
    assert.deepEqual([...shown].sort(), kanaSteps.filter((x) => x.script === s).flatMap((x) => x.kana).sort());
    assert.equal(new Set(shown).size, shown.length);
  }
});

test("in the rows of five, each column is one vowel", () => {
  for (const s of scripts) for (const part of kanaChart(s).filter((p) => p.row === 5)) {
    part.cells.forEach((k, i) => { if (k && !"んン".includes(k)) assert.equal(readingOf(k).at(-1), "aiueo"[i % 5], `${k} is in the wrong column`); });
  }
});

test("a group's unit is the one that has its slot in the outline", () => {
  const { units } = JSON.parse(readFileSync("content/outlines/ja.json", "utf8")) as { units: { slot: number | null }[] };
  const slots = [1, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 9, 10, 11, 12, 13];
  assert.deepEqual(kanaSteps.map((s) => units[s.unit - 1].slot), slots);
});

test("every unit has kana to learn", () => {
  assert.deepEqual(kanaFor(1).map((s) => s.id), ["hira-vowels"]);
  assert.deepEqual(kanaFor(5), kanaFor(4));
  assert.deepEqual(kanaFor(20).map((s) => s.id), ["kata-combos"]);
});
