import { test } from "node:test";
import assert from "node:assert/strict";
import { freshStart, initialSaved, type Saved } from "../src/lib/progressStore";

test("starting the course again clears the progress and keeps every choice made in Settings", () => {
  const s: Saved = {
    ...initialSaved, streak: 9, minutesSpoken: 40, unitsDone: [1], lessonsOn: { "2027-01-01": 2 }, earned: { first: "2027-01-01" },
    onboarded: true, goal: "work", dailyGoal: 15, restDay: 0, showStreak: false, sounds: false, voiceSpeed: "slower", speakingOff: true, remember: false,
  };
  const f = freshStart(s);
  for (const k of ["onboarded", "goal", "dailyGoal", "restDay", "showStreak", "sounds", "voiceSpeed", "speakingOff", "remember", "earned"] as const) assert.deepEqual(f[k], s[k], k);
  assert.equal(f.streak, 0);
  assert.equal(f.minutesSpoken, 0);
  assert.deepEqual(f.unitsDone, []);
  assert.deepEqual(f.lessonsOn, {});
});
