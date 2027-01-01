/*
 * Practising the Japanese letters: which ones come next, what is asked in one round, and whether a stroke drawn with a
 * finger is the right one. Plain functions; the results are kept in kanaStore.ts.
 */
import { kanaSteps, readingOf, type KanaStep } from "@/lib/courses/ja/kana";
import { kanaStrokes } from "@/lib/courses/ja/kanaStrokes";

type Script = KanaStep["script"];
/** 0 never practised, 1 met, 2 going well, 3 known. */
export type KanaStat = { level: 1 | 2 | 3; /** The day it was last practised: "2026-12-30". */ last: string };
export type KanaStats = Record<string, KanaStat>;

/** Letters in one round. Each is asked twice. */
export const LETTERS = 5;
/** Other questions in between before a missed one comes back. */
const GAP = 2;
export const RETRIES = 2;
/** A known letter is asked again after this many days. */
const STALE = 14;

export const isKnown = (s?: KanaStat) => s?.level === 3;
export const lettersOf = (script: Script) => kanaSteps.filter((s) => s.script === script).flatMap((s) => s.kana);
export const canWrite = (kana: string) => kana in kanaStrokes;

const daysBetween = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86400000;

/** What the next round is about: letters that were started, then new ones, the unit's own first. With nothing left to learn, the ones seen longest ago. */
export function nextLetters(script: Script, now: KanaStep[], stats: KanaStats, today: string): string[] {
  const mine = now.filter((s) => s.script === script), steps = kanaSteps.filter((s) => s.script === script);
  // Letters of later units wait, unless the learner looks ahead at a script they haven't reached.
  const open = mine.length ? [...mine.flatMap((s) => s.kana), ...steps.filter((s) => s.unit < mine[0].unit).flatMap((s) => s.kana)] : steps.flatMap((s) => s.kana);
  const turn = (k: string) => {
    const s = stats[k];
    if (!s) return 1;
    if (s.level === 3) return daysBetween(s.last, today) >= STALE ? 0 : 3;
    // Going well today already: it can only be known on another day.
    return s.level === 2 && s.last === today ? 2 : 0;
  };
  const last = (k: string) => stats[k]?.last ?? "";
  return [...open].sort((a, b) => turn(a) - turn(b) || (turn(a) >= 2 ? last(a).localeCompare(last(b)) : 0)).slice(0, LETTERS);
}

export type KanaTurn = {
  /** Meet it and trace it, hear it and find it, read it, or write it from memory. */
  k: "meet" | "hear" | "read" | "write";
  kana: string;
  /** Letters to choose from, for "hear" and "read". */
  options: string[];
  /** The last question about this letter in the round. */
  last: boolean;
  /** How often it has come back. */
  again: number;
};

type Random = () => number;
function shuffled<T>(list: T[], random: Random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

/** Letters that are easy to mix up. */
const LOOKALIKES = ["あお", "いり", "うつ", "きさち", "けはほ", "ぬめ", "ねれわ", "るろ", "まほ", "こに", "くへ", "たな", "らちろ", "のめ", "しつ", "シツ", "ソンリ", "クケタワ", "フワウヲラ", "コユヨロ", "ナメチ", "チテ", "スヌマ", "ルレ", "アマ", "セヤ", "ニミ", "ホオ", "カヤ"];
const split = (kana: string) => { const [base, mark = ""] = kana.normalize("NFD"); return { base, mark }; };

/** Is it easy to take one for the other? The same letter with other dots, a letter that looks alike, or a pair that shares half. */
function near(a: string, b: string) {
  if (a.length > 1 || b.length > 1) return a.length === b.length && (a[0] === b[0] || a[1] === b[1]);
  const x = split(a), y = split(b);
  return x.base === y.base || (x.mark === y.mark && LOOKALIKES.some((g) => g.includes(x.base) && g.includes(y.base)));
}

/** The letter and three others: ones that look like it, then its own group, then whatever came before. */
export function optionsFor(kana: string, random: Random = Math.random): string[] {
  const step = kanaSteps.find((s) => s.kana.includes(kana))!, all = lettersOf(step.script);
  const seen = all.slice(0, all.indexOf(step.kana.at(-1)!) + 1);
  const said = new Set([readingOf(kana)]);
  const picked: string[] = [];
  const need = (k: string) => (near(kana, k) ? 0 : step.kana.includes(k) ? 1 : 2);
  for (const k of shuffled(seen, random).sort((a, b) => need(a) - need(b))) {
    // を sounds just like お: only one of them can be the answer.
    if (picked.length === 3 || k === kana || k === "ー" || said.has(readingOf(k))) continue;
    said.add(readingOf(k));
    picked.push(k);
  }
  return shuffled([kana, ...picked], random);
}

export function kanaRound(letters: string[], stats: KanaStats, writing: boolean, random: Random = Math.random): KanaTurn[] {
  const ask = (kana: string, k: KanaTurn["k"], last: boolean): KanaTurn => ({ k, kana, options: k === "hear" || k === "read" ? optionsFor(kana, random) : [], last, again: 0 });
  const kinds = (kana: string): [KanaTurn["k"], KanaTurn["k"]] => {
    const level: number = stats[kana]?.level ?? 0, write = writing && canWrite(kana);
    // The long mark has no sound of its own to listen for.
    if (kana === "ー") return level === 0 ? ["meet", "read"] : ["read", write ? "write" : "read"];
    if (level === 0) return ["meet", "hear"];
    return level === 1 ? ["read", write ? "write" : "hear"] : ["hear", write ? "write" : "read"];
  };
  // Three letters, then the same three in another order, then the other two: never long between meeting one and being asked.
  const parts = [letters.slice(0, 3), letters.slice(3)].filter((p) => p.length);
  return parts.flatMap((part) => {
    let second = shuffled(part, random);
    if (part.length > 1 && second[0] === part.at(-1)) second = [...second.slice(1), second[0]];
    return [...part.map((k) => ask(k, kinds(k)[0], false)), ...second.map((k) => ask(k, kinds(k)[1], true))];
  });
}

/** The turns left after the first one was answered. A missed one comes back in the same round. */
export function afterTurn([now, ...rest]: KanaTurn[], ok: boolean, random: Random = Math.random): KanaTurn[] {
  if (ok || now.again >= RETRIES) return rest;
  const back = { ...now, last: false, again: now.again + 1, options: shuffled(now.options, random) };
  return [...rest.slice(0, GAP), back, ...rest.slice(GAP)];
}

/** The learner can't draw now: what is left to write is asked another way. */
export const withoutWriting = (turns: KanaTurn[], random: Random = Math.random): KanaTurn[] => turns.map((t) => (t.k === "write" ? { ...t, k: "read", options: optionsFor(t.kana, random) } : t));

/** Where a letter stands after a round. Being known takes two days, so that it was remembered overnight. */
export function levelAfter(before: KanaStat | undefined, ok: boolean, today: string): KanaStat {
  const level = before?.level ?? 0;
  if (!ok) return { level: level === 3 ? 2 : 1, last: today };
  return { level: level >= 2 ? (level === 3 || before!.last < today ? 3 : 2) : level === 1 ? 2 : 1, last: today };
}

/* ---------- strokes ---------- */

export type Point = { x: number; y: number };
/** The square the strokes are drawn on. */
export const SQUARE = 109;

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** The line of a stroke as points. The lines only hold "M" and curves ("c", from the point before). */
export function strokePoints(d: string): Point[] {
  const n = (d.match(/-?\d*\.?\d+/g) ?? []).map(Number);
  let at = { x: n[0], y: n[1] };
  const out = [at];
  for (let i = 2; i + 5 < n.length; i += 6) {
    const [x1, y1, x2, y2, x3, y3] = n.slice(i, i + 6), from = at;
    for (let s = 1; s <= 12; s++) {
      const t = s / 12, u = 1 - t, a = 3 * u * u * t, b = 3 * u * t * t, c = t * t * t;
      out.push({ x: from.x + a * x1 + b * x2 + c * x3, y: from.y + a * y1 + b * y2 + c * y3 });
    }
    at = { x: from.x + x3, y: from.y + y3 };
  }
  return out;
}

const lengthOf = (p: Point[]) => p.slice(1).reduce((n, q, i) => n + dist(p[i], q), 0);

/** The same line as `count` points, equally far apart. */
function evenly(p: Point[], count = 24): Point[] {
  const total = lengthOf(p), out: Point[] = [];
  let k = 0, gone = 0;
  for (let i = 0; i < count; i++) {
    const goal = (total * i) / (count - 1);
    while (k < p.length - 2 && gone + dist(p[k], p[k + 1]) < goal) { gone += dist(p[k], p[k + 1]); k++; }
    const a = p[k], b = p[k + 1] ?? a, t = Math.min(1, (goal - gone) / (dist(a, b) || 1));
    out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  }
  return out;
}
const middle = (p: Point[]): Point => ({ x: p.reduce((n, q) => n + q.x, 0) / p.length, y: p.reduce((n, q) => n + q.y, 0) / p.length });

/** How far off a drawn line is (0 = exactly on it), or null when it is another line. A finger is not a pen: the place may be a little off, the shape less so. */
function off(drawn: Point[], goal: Point[]): number | null {
  const long = lengthOf(goal), mine = lengthOf(drawn);
  const a = evenly(drawn), b = evenly(goal), ca = middle(a), cb = middle(b), shift = dist(ca, cb);
  // A little circle can start anywhere and go round either way.
  if (long > 15 && dist(b[0], b.at(-1)!) < long * 0.15) return dist(a[0], a.at(-1)!) < mine * 0.5 && mine > long * 0.4 && mine < long * 2.2 && shift < 14 ? shift : null;
  if (mine < long * 0.5 - 4 || mine > long * 1.7 + 10) return null;
  const shape = a.reduce((n, p, i) => n + Math.hypot(p.x - ca.x - b[i].x + cb.x, p.y - ca.y - b[i].y + cb.y), 0) / a.length;
  return shift <= 18 && shape <= Math.min(10, 3 + long * 0.13) ? shift + shape : null;
}

/** `backwards`: the right line, from the wrong end. `later`: a stroke of this letter whose turn hasn't come. */
export type Verdict = "right" | "backwards" | "later" | "wrong";

/** Is this drawn line stroke number `at` (from 0) of the letter? */
export function judgeStroke(drawn: Point[], strokes: Point[][], at: number): Verdict {
  if (drawn.length < 2 || lengthOf(drawn) < 2) return "wrong";
  const here = off(drawn, strokes[at]);
  const later = strokes.slice(at + 1).map((s) => off(drawn, s)).filter((n) => n !== null);
  // Two strokes can be alike, side by side: the nearer one was meant.
  if (here !== null && later.every((n) => n > here - 8)) return "right";
  if (later.length) return "later";
  return off([...drawn].reverse(), strokes[at]) !== null ? "backwards" : "wrong";
}
