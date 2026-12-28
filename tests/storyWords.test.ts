import { test } from "node:test";
import assert from "node:assert/strict";
import { COURSES } from "../src/lib/course";
import { bareWord as bare, stepsOf } from "../src/lib/storySteps";

for (const { meta, stories, glossary } of COURSES) {
  test(`${meta.language}: every word in a story has a meaning to show when it is tapped`, () => {
    const missing = new Set<string>();
    for (const s of stories) for (const l of s.lines) for (const w of l.es.split(" ").map(bare)) if (!glossary[w]) missing.add(`${w} (story ${s.id})`);
    assert.deepEqual([...missing], [], "add these to the glossary in stories.ts");
  });

  test(`${meta.language}: a story's lines are single-spaced and use only the marks the player expects`, () => {
    for (const s of stories) {
      for (const l of s.lines) {
        assert.ok(!/\s{2}|^\s|\s$/.test(l.es), `story ${s.id}: stray spaces in “${l.es}”`);
        assert.ok(!/[:;…"“”«»]/.test(l.es), `story ${s.id}: a mark the player does not handle in “${l.es}”`);
      }
    }
  });

  test(`${meta.language}: each story's questions point at real options and have three of them`, () => {
    for (const s of stories) {
      for (const q of s.questions) {
        assert.equal(q.options.length, 3, `story ${s.id}: “${q.q}” needs 3 options`);
        assert.ok(q.answer >= 0 && q.answer < q.options.length, `story ${s.id}: “${q.q}” points at a missing option`);
      }
    }
  });

  test(`${meta.language}: the player shows every line once and asks every question once, after the line that settles it`, () => {
    for (const s of stories) {
      const steps = stepsOf(s);
      assert.deepEqual(steps.flatMap((x) => (x.k === "line" ? [x.i] : [])), s.lines.map((_, i) => i), `story ${s.id}: lines`);
      assert.deepEqual(steps.flatMap((x) => (x.k === "ask" ? [x.q] : [])).sort(), s.questions.map((_, i) => i), `story ${s.id}: a question has a line number that isn't in the story`);
      steps.forEach((x, n) => { if (x.k === "ask") assert.ok(steps.slice(0, n).some((y) => y.k === "line" && y.i === s.questions[x.q].line - 1), `story ${s.id}: “${s.questions[x.q].q}” comes too early`); });
    }
  });
}
