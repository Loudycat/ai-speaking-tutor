/*
 * The Sound clinic's rounds: which sound to work on today, and what the learner hears and says in one go. Plain
 * functions; the results are kept in soundStore.ts.
 */
import type { Drill, Voice, Word } from "@/lib/course";
import { wordsOf } from "@/lib/course";
import { spellOut } from "@/lib/numberWords";
import { compactJa, findJa, hasKana, norm } from "@/lib/textNorm";

/** A sound is done from this score on. */
export const PASS = 80;

type Tally = { tries: number; right: number };
export type Sounds = { words: Record<string, Tally & { last: string }>; ear: Record<string, Tally>; passed: Record<string, number> };

export type Step =
  /** Hear a word, pick it out of its pair. */
  | { k: "hear"; drill: Drill; word: Word; pair: Word[]; voice: Voice; /** Missed the first time: it came back. */ again?: boolean }
  | { k: "say"; drill: Drill; word: Word; /** The word it is easily mixed up with. */ twin?: Word; check: Drill["check"] };
/** How a step went. `clean`: right the first time. An "unsure" one doesn't count either way. */
export type Mark = { ok: boolean | "unsure"; clean: boolean };

const isPair = (group: Word[]) => group.length > 1;
/** The sounds a learner goes through one by one. The tongue twisters are for whoever wants more. */
export const coreSounds = (drills: Drill[]) => drills.filter((d) => d.level !== "Challenge");
export const isPassed = (d: Drill, s: Sounds) => (s.passed[d.id] ?? 0) >= PASS;
/** The first word to show for a sound: "perro" for R and RR. */
export const wordFor = (d: Drill) => d.items[0].at(-1)!;

const missed = (t?: Tally) => (t && t.tries > 0 ? 1 - t.right / t.tries : 0);
/** Missed often enough to need more work. A miss long ago stops counting as the word goes well. */
const isTricky = (t?: Tally) => missed(t) > 0.3;

/**
 * The sound to work on today: one that is going badly, then one from an earlier day that isn't done, then a new one.
 * With every sound done, the one practised longest ago.
 */
export function todaySound(drills: Drill[], s: Sounds, today: string): Drill {
  const state = (d: Drill) => {
    const said = wordsOf(d).flatMap((w) => s.words[w.es] ?? []), heard = wordsOf(d).flatMap((w) => s.ear[w.es] ?? []);
    const all = [...said, ...heard], tries = all.reduce((n, x) => n + x.tries, 0);
    const last = said.map((x) => x.last).sort().at(-1) ?? "";
    const share = tries ? 1 - all.reduce((n, x) => n + x.right, 0) / tries : 0;
    const need = isPassed(d, s) ? 5 : d.level === "Challenge" ? 4 : !tries ? 2 : share >= 0.5 ? 0 : last && last < today ? 1 : 3;
    return { d, need, share, last };
  };
  return drills.map(state).sort((a, b) => a.need - b.need || (a.need === 5 ? a.last.localeCompare(b.last) : b.share - a.share))[0].d;
}

type Random = () => number;
function shuffled<T>(list: T[], random: Random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}
/** Shuffled, but the ones with the highest need first. */
const byNeed = <T,>(list: T[], need: (x: T) => number, random: Random) => shuffled(list, random).sort((a, b) => need(b) - need(a));

const VOICES: Voice[] = ["pip", "maya", "sunny", "momo"];
const HEAR = 6;

/** Listening questions: every pair in turn, now one word of it, now the other, each time in another voice. */
function hearSteps(drill: Drill, s: Sounds, random: Random): Step[] {
  const pairs = byNeed(drill.items.filter(isPair), (p) => Math.max(...p.map((w) => missed(s.ear[w.es]))), random);
  if (!pairs.length) return [];
  const voices = shuffled(VOICES, random), asked = pairs.map(() => [] as number[]);
  return Array.from({ length: Math.min(HEAR, Math.max(3, pairs.length * 2)) }, (_, i) => {
    const k = i % pairs.length, pair = pairs[k];
    let side = Math.floor(random() * pair.length);
    // The same word again and again would leave the other one unheard.
    if (asked[k].length > 1 && asked[k].slice(-2).every((x) => x === side)) side = 1 - side;
    asked[k].push(side);
    return { k: "hear", drill, word: pair[side], pair, voice: voices[i % voices.length] };
  });
}

const sayStep = (drill: Drill, group: Word[], word: Word): Step => ({ k: "say", drill, word, twin: group.find((w) => w.es !== word.es), check: drill.check });

/** Words to say, then one of them in a sentence. Fewer words when the listening came first. */
function saySteps(drill: Drill, s: Sounds, random: Random): Step[] {
  // Weak words first, then new ones, then the ones that went well.
  const need = (w: Word) => { const t = s.words[w.es]; return !t ? 0.2 : missed(t); };
  const groups = byNeed(drill.items, (g) => Math.max(...g.map(need)), random);
  const pairs = groups.filter(isPair), singles = groups.filter((g) => !isPair(g));
  const picked = !pairs.length ? singles.slice(0, 6) : !singles.length ? pairs.slice(0, 2) : [...pairs.slice(0, singles.length > 1 ? 1 : 2), ...singles.slice(0, 3)];
  const sentence = byNeed(drill.sentences, need, random)[0];
  const words = picked.flatMap((g) => g.map((w) => sayStep(drill, g, w)));
  return [
    ...words.filter((x, i) => words.findIndex((y) => y.word.es === x.word.es) === i), // "bon" has two twins: say it once
    ...(sentence ? [{ k: "say" as const, drill, word: sentence, check: "phrase" as const }] : []),
  ];
}

/** One round of a sound: hear the difference (for sounds with twin words), then say it. */
export const roundFor = (drill: Drill, s: Sounds, random: Random = Math.random): Step[] => [...hearSteps(drill, s, random), ...saySteps(drill, s, random)];

/** One word from every sound, to find out which ones need work. */
export const findRound = (drills: Drill[], random: Random = Math.random): Step[] =>
  coreSounds(drills).map((d) => { const g = d.items[Math.floor(random() * d.items.length)]; return sayStep(d, g, g[Math.floor(random() * g.length)]); });

/** The words of this course that keep going wrong, in listening or in speaking, the worst first. */
export function trickyWords(drills: Drill[], s: Sounds): Word[] {
  const seen = new Set<string>();
  return drills.flatMap(wordsOf)
    .filter((w) => !seen.has(w.es) && seen.add(w.es) && (isTricky(s.words[w.es]) || isTricky(s.ear[w.es])))
    .sort((a, b) => Math.max(missed(s.words[b.es]), missed(s.ear[b.es])) - Math.max(missed(s.words[a.es]), missed(s.ear[a.es])));
}

const TRICKY = 5;
/** A short round of only those words: hear the ones that were misheard, then say the ones that didn't come through. */
export function trickyRound(drills: Drill[], s: Sounds, random: Random = Math.random): Step[] {
  const hear: Step[] = [], say: Step[] = [];
  for (const [i, word] of trickyWords(drills, s).slice(0, TRICKY).entries()) {
    const has = (g: Word[]) => g.some((w) => w.es === word.es);
    const homes = drills.flatMap((drill) => drill.items.filter(has).map((group) => ({ drill, group })));
    const { drill, group } = homes.find((h) => isPair(h.group)) ?? homes[0];
    if (isPair(group) && isTricky(s.ear[word.es])) hear.push({ k: "hear", drill, word, pair: group, voice: VOICES[(i + Math.floor(random() * 4)) % 4] });
    if (isTricky(s.words[word.es]) || !isPair(group)) say.push(sayStep(drill, group, word));
  }
  return [...hear, ...say];
}

/** Whole minutes a round takes: about 8 seconds to hear a word and pick it, about 16 to say one and compare. */
export const minutesFor = (steps: Pick<Step, "k">[]) => Math.max(1, Math.round((30 + steps.reduce((n, x) => n + (x.k === "hear" ? 8 : 16), 0)) / 60));

/** How a round went. A word that came back doesn't count twice, and a round without any speaking has no score. */
export function resultOf(steps: Step[], marks: Record<number, Mark>) {
  const done = steps.map((step, i) => ({ step, mark: marks[i] as Mark | undefined })).filter(({ step }) => !(step.k === "hear" && step.again));
  const count = (k: Step["k"]) => {
    const list = done.filter(({ step, mark }) => step.k === k && mark?.ok !== "unsure");
    return { right: list.filter(({ mark }) => mark?.ok).length, of: list.length };
  };
  const heard = count("hear"), said = count("say");
  const spoke = done.some(({ step, mark }) => step.k === "say" && mark);
  const total = heard.of + said.of;
  const tricky = done.filter(({ mark }) => mark && !mark.clean).map(({ step }) => step);
  return {
    heard, said, spoke,
    /** 0–100, or null when nothing was said. */
    score: spoke && total ? Math.round(((heard.right + said.right) / total) * 100) : null,
    /** Every word that didn't go right the first time, once. */
    tricky: tricky.filter((x, i) => tricky.findIndex((y) => y.word.es === x.word.es) === i),
  };
}

/* ---------- what the microphone heard ---------- */

/** What was heard, as words: lowercase, without punctuation. Accents stay when `accent` is true. */
const tokens = (s: string, accent: boolean) => (accent ? s.toLowerCase().normalize("NFC").replace(/[^\p{L}0-9 ]/gu, "") : norm(s)).split(" ").filter(Boolean);

/** Keeps the break after ん, which norm() makes a space: "kin'en" isn't "kinen". */
const apart = (normed: string) => normed.replace(/n (?=[aiueoy])/g, "n-");

/** Whether `word` was heard. Without accents, a spelling of the same sound counts too (`heardAs`: "vue" for "vu", "2" for "deux"). */
export function heardWord(heard: string[], word: string, accent: boolean, heardAs: Record<string, string[]>, lang?: string) {
  // "7" for "sette". Not where the accent is what counts: digits don't show it.
  const alternatives = accent ? heard : heard.flatMap((a) => [a, spellOut(a, word, lang)]);
  const want = accent ? [word.toLowerCase().normalize("NFC")] : [norm(word), ...(heardAs[norm(word)] ?? [])];
  // Japanese kana comes as one run with no spaces: look for the word inside it.
  return alternatives.some((a) => (hasKana(a) && !accent ? want.some((w) => findJa(compactJa(apart(norm(a))), apart(w))) : tokens(a, accent).some((t) => want.includes(t))));
}

const UMLAUT = /[äöü]/i;
/**
 * How saying one word went: it came through, its twin came through instead, something else did, or the right word came
 * through but the microphone can't tell which accent it had ("esta" for "está").
 */
export function judgeWord(alternatives: string[], step: Extract<Step, { k: "say" }>, heardAs: Record<string, string[]>, lang?: string): "right" | "twin" | "miss" | "unsure" {
  const { word, twin, check } = step, accent = check === "accent";
  if (heardWord(alternatives, word.es, accent, heardAs, lang)) return "right";
  // The dots of ü and ö make another letter, not an accent: a German "schon" really isn't "schön".
  if (accent && !UMLAUT.test(word.es + (twin?.es ?? "")) && heardWord(alternatives, word.es, false, heardAs, lang)) return "unsure";
  return twin && heardWord(alternatives, twin.es, accent, heardAs, lang) ? "twin" : "miss";
}
