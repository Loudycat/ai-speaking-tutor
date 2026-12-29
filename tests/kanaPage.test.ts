import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { kanaChart, soundOf } from "../src/lib/courses/ja/kana";
import { recordingsOf } from "../src/lib/recordings";

test("every letter on the public kana chart has a recording", async () => {
  const recording = await recordingsOf("ja");
  for (const script of ["hiragana", "katakana"] as const) {
    for (const k of kanaChart(script).flatMap((p) => p.cells)) {
      if (k === null) continue;
      const src = recording(soundOf(k), true);
      assert.ok(src && existsSync(`public${src}`), `${k} has no recording`);
    }
  }
});
