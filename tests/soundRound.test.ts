import { test } from "node:test";
import assert from "node:assert/strict";
import { COURSES, getCourse, wordsOf } from "../src/lib/course";
import { coreSounds, findRound, judgeWord, minutesFor, PASS, resultOf, roundFor, todaySound, trickyRound, trickyWords, type Mark, type Sounds, type Step } from "../src/lib/soundRound";

const none: Sounds = { words: {}, ear: {}, passed: {} };
/** The same "random" numbers every time. */
const dice = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const es = getCourse("es").drills, drill = (id: string) => es.find((d) => d.id === id)!;
const stat = (tries: number, right: number, last = "2026-12-20") => ({ tries, right, last });

for (const { meta, drills } of COURSES) {
  test(`${meta.language}: every sound has its letters, and twin words come with what to listen for`, () => {
    for (const d of drills) {
      assert.ok(d.sign.trim() && d.sign.length <= 5, `${d.id}: “${d.sign}”`);
      const twins = d.items.some((g) => g.length > 1);
      assert.equal(!!d.listenFor, twins, `${d.id}: ${twins ? "has twin words, but nothing to listen for" : "has no twin words to tell apart"}`);
      assert.ok((d.listenFor?.length ?? 0) <= 110, `${d.id}: too long to read between two words`);
      assert.ok(d.items.every((g) => g.length <= 2), `${d.id}: more than two words side by side`);
    }
  });

  test(`${meta.language}: a round hears first, then says words, then one sentence, in about 2 to 3 minutes`, () => {
    for (const d of drills) for (let seed = 1; seed < 40; seed++) {
      const steps = roundFor(d, none, dice(seed)), hear = steps.filter((s) => s.k === "hear"), say = steps.filter((s) => s.k === "say");
      assert.deepEqual(steps.map((s) => s.k), [...hear, ...say].map((s) => s.k), d.id);
      assert.equal(hear.length > 0, d.items.some((g) => g.length > 1), d.id);
      assert.ok(hear.length === 0 || (hear.length >= 3 && hear.length <= 6), `${d.id}: ${hear.length} questions`);
      assert.ok(say.length >= 3 && say.length <= 7, `${d.id}: ${say.length} to say`);
      assert.equal(new Set(say.map((s) => s.word.es)).size, say.length, `${d.id}: the same word twice`);
      for (const s of hear) assert.ok(s.pair.includes(s.word), d.id);
      assert.ok(minutesFor(steps) >= 2 && minutesFor(steps) <= 3, `${d.id}: ${minutesFor(steps)} minutes`);
    }
  });
}

test("listening: both words of a pair come up, and never one of them three times in a row", () => {
  const one = getCourse("ja").drills.find((d) => d.items.filter((g) => g.length > 1).length === 1)!;
  for (let seed = 1; seed < 200; seed++) {
    const words = roundFor(one, none, dice(seed)).filter((s) => s.k === "hear").map((s) => s.word.es);
    assert.equal(words.length, 3);
    assert.equal(new Set(words).size, 2, words.join(", "));
  }
});

test("a round brings back what went wrong, and new words before the ones that went well", () => {
  const known = Object.fromEntries(wordsOf(drill("h")).map((w) => [w.es, stat(3, 3)]));
  delete known.ahora;
  const said = roundFor(drill("jg"), { ...none, words: { naranja: stat(4, 1) } }, dice(5)).filter((s) => s.k === "say");
  assert.equal(said[0].word.es, "naranja");
  assert.equal(roundFor(drill("h"), { ...none, words: known }, dice(5))[0].word.es, "ahora");
  const heard = roundFor(drill("r"), { ...none, ear: { coro: { tries: 2, right: 0 } } }, dice(5))[0];
  assert.ok(heard.k === "hear" && heard.pair.some((w) => w.es === "coro"));
});

test("today's sound: a bad one, then one from another day, then a new one, and at the end the oldest", () => {
  const day = "2026-12-28";
  assert.equal(todaySound(es, none, day).id, "vowels");
  assert.equal(todaySound(es, { ...none, passed: { vowels: 90 } }, day).id, "r");
  // Tried today and going all right: on to a new one. Tomorrow it comes back.
  const soso: Sounds = { ...none, words: { mesa: stat(3, 2, day) }, passed: { vowels: 60 } };
  assert.equal(todaySound(es, soso, day).id, "r");
  assert.equal(todaySound(es, soso, "2026-12-29").id, "vowels");
  // Going badly: once more, today too.
  assert.equal(todaySound(es, { ...none, words: { gente: stat(2, 0, day) } }, day).id, "jg");
  // Only listened, without a microphone: that sound doesn't stay in front for ever.
  assert.notEqual(todaySound(es, { ...none, passed: { vowels: 90 }, ear: { pero: { tries: 6, right: 5 } } }, day).id, "r");
  const all = Object.fromEntries(coreSounds(es).map((d) => [d.id, 90]));
  assert.equal(todaySound(es, { ...none, passed: all }, day).id, "twisters");
  const words = Object.fromEntries(es.flatMap(wordsOf).map((w) => [w.es, stat(1, 1, w.es === "hola" || drill("h").items.flat().includes(w) ? "2026-11-01" : "2026-12-01")]));
  assert.equal(todaySound(es, { ...none, words, passed: { ...all, twisters: 100 } }, day).id, "h");
});

test("tricky words: the worst first, gone once they go well, and practised the way they went wrong", () => {
  const s: Sounds = { ...none, words: { perro: stat(4, 1), hola: stat(2, 1), rojo: stat(10, 9) }, ear: { caro: { tries: 2, right: 0 } } };
  assert.deepEqual(trickyWords(es, s).map((w) => w.es), ["caro", "perro", "hola"]);
  const steps = trickyRound(es, s, dice(3));
  assert.deepEqual(steps.map((x) => `${x.k} ${x.word.es}`), ["hear caro", "say perro", "say hola"]);
  assert.deepEqual(trickyRound(es, none), []);
  assert.equal(findRound(es, dice(3)).length, coreSounds(es).length);
});

test("the result: first answers count, a word that came back doesn't count twice, no speaking gives no score", () => {
  const steps = roundFor(drill("r"), none, dice(7)), at = (k: Step["k"]) => steps.findIndex((s) => s.k === k);
  assert.equal(steps.length, 11);
  const fine: Mark = { ok: true, clean: true }, all: Record<number, Mark> = Object.fromEntries(steps.map((_, i) => [i, fine]));
  assert.equal(resultOf(steps, all).score, 100);
  const missed = { ...all, [at("hear")]: { ok: false, clean: false }, [at("say")]: { ok: true, clean: false } };
  const r = resultOf(steps, missed);
  assert.deepEqual([r.heard, r.said, r.score], [{ right: 5, of: 6 }, { right: 5, of: 5 }, 91]);
  assert.equal(r.tricky.length, new Set([steps[at("hear")].word.es, steps[at("say")].word.es]).size);
  const longer = [...steps.slice(0, 6), { ...(steps[0] as Extract<Step, { k: "hear" }>), again: true }, ...steps.slice(6)];
  assert.equal(resultOf(longer, { 0: { ok: false, clean: false }, 6: fine }).heard.of, 6);
  const quiet = resultOf(steps, Object.fromEntries(steps.flatMap((s, i) => (s.k === "hear" ? [[i, fine]] : []))));
  assert.deepEqual([quiet.score, quiet.spoke], [null, false]);
  // One accent the microphone can't judge: the other ten decide.
  assert.equal(resultOf(steps, { ...all, [at("say")]: { ok: "unsure", clean: true } }).score, 100);
  assert.ok(PASS < 91);
});

test("saying a word: the word, its twin, something else, or an accent the microphone can't tell", () => {
  const find = (course: "es" | "de" | "ja", id: string, word: string): [Extract<Step, { k: "say" }>, Record<string, string[]>] => {
    const c = getCourse(course), d = c.drills.find((x) => x.id === id)!, g = d.items.find((x) => x.some((w) => w.es === word))!;
    return [{ k: "say", drill: d, word: g.find((w) => w.es === word)!, twin: g.find((w) => w.es !== word), check: d.check }, c.heardAs];
  };
  const [perro, heardAs] = find("es", "r", "perro");
  assert.equal(judgeWord(["Perro."], perro, heardAs), "right");
  assert.equal(judgeWord(["pero"], perro, heardAs), "twin");
  assert.equal(judgeWord(["queso"], perro, heardAs), "miss");
  assert.equal(judgeWord(["está"], ...find("es", "stress", "está")), "right");
  assert.equal(judgeWord(["esta"], ...find("es", "stress", "está")), "unsure");
  assert.equal(judgeWord(["mesa"], ...find("es", "stress", "está")), "miss");
  assert.equal(judgeWord(["schon"], ...find("de", "umlauts", "schön")), "twin");
  assert.equal(judgeWord(["schön"], ...find("de", "umlauts", "schön")), "right");
  assert.equal(judgeWord(["きって"], ...find("ja", "double", "kitte")), "right");
});
