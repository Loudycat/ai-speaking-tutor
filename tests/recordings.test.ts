import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { findClip } from "../src/lib/audioKey";
import { COURSES, DEFAULT_COURSE } from "../src/lib/course";
import { kanaSteps, soundOf } from "../src/lib/courses/ja/kana";

/*
 * Everything written in a course that a learner can tap to hear has a recording.
 * One in ten may be missing: a line whose text was just changed plays in the
 * device's own voice until `npm run audio -- --course <id>` is run again. More
 * than that means a whole screen is unrecorded, because scripts/make-audio.mjs
 * doesn't know about it.
 */
for (const c of COURSES) {
  const { id, language } = c.meta;
  const { clips } = JSON.parse(readFileSync(new URL(`../src/lib/audio/clips${id === DEFAULT_COURSE ? "" : `.${id}`}.json`, import.meta.url), "utf8")) as { clips: Record<string, (string | null)[]> };
  const checkpoints = c.units.map((u) => c.checkpointFor(u.id));
  const guides = c.units.map((u) => c.guideFor(u.id));
  const spoken: Record<string, string[]> = {
    "lesson phrases": c.units.flatMap((u) => c.unitPhrases(u.id).map((p) => p.es)),
    "guide examples": guides.flatMap((g) => g?.notes.flatMap((n) => n.examples.map((x) => x.es)) ?? []),
    "guide sounds": guides.flatMap((g) => g?.sounds.map((s) => s.word) ?? []),
    "checkpoint words": checkpoints.flatMap((k) => k.words),
    "story words": c.stories.flatMap((s) => s.lines.flatMap((l) => l.es.split(" "))),
    "picture words": Object.values(c.pictureWords).flatMap((w) => w.map((x) => x.es)),
    "sound clinic": c.drills.flatMap((d) => [...d.items.flat(), ...d.sentences].map((w) => w.es)),
    phrasebook: c.phrasebook.flatMap((k) => k.phrases.map((p) => p.es)),
    "free-talk example": c.taste.filter((l) => l.who === "partner").map((l) => l.es),
    "free-talk phrases": c.scenarios.flatMap((s) => s.starters.map((p) => p.es)),
    ...(id === "ja" && { "kana chart": kanaSteps.flatMap((s) => s.kana.map(soundOf)) }),
  };
  for (const [kind, lines] of Object.entries(spoken)) {
    test(`${language}: ${kind} have recordings`, () => {
      const all = [...new Set(lines)].filter((l) => /[\p{L}\p{N}]/u.test(l));
      const missing = all.filter((l) => !findClip(clips, l));
      assert.ok(missing.length <= all.length / 10, `${missing.length} of ${all.length} have none, such as “${missing.slice(0, 5).join("”, “")}”. Run: npm run audio -- --course ${id}`);
    });
  }
}
