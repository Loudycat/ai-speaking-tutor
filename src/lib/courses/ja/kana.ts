import { kanaToRomaji } from "@/lib/textNorm";

/*
 * The kana track: it runs beside the units and never blocks speaking.
 * Hiragana first, with the course's slots 1-7, then katakana with slots 8-13.
 * Each step is a group of kana; the learner meets one group per slot. A slot is a
 * place in the outline (content/outlines/ja.json) that every course shares; units
 * only Japanese has are in between, so slot 5 is Unit 6.
 * Kanji are not taught here: they appear only as whole words with their
 * reading, for recognition.
 */

export type KanaStep = { id: string; script: "hiragana" | "katakana"; title: string; /** The unit it goes with. */ unit: number; kana: string[] };

const toKata = (s: string) => s.replace(/[\u3041-\u3096]/g, (m) => String.fromCharCode(m.charCodeAt(0) + 0x60));
const g = (s: string) => s.split(" ");

const hiragana: [string, string, number][] = [
  ["vowels", "あ い う え お", 1], ["k", "か き く け こ", 2], ["s", "さ し す せ そ", 3], ["t", "た ち つ て と", 3], ["n", "な に ぬ ね の", 4],
  ["h", "は ひ ふ へ ほ", 4], ["m", "ま み む め も", 5], ["y", "や ゆ よ", 5], ["r", "ら り る れ ろ", 6], ["w", "わ を ん", 6],
  ["voiced", "が ぎ ぐ げ ご ざ じ ず ぜ ぞ だ で ど ば び ぶ べ ぼ ぱ ぴ ぷ ぺ ぽ", 7], ["combos", "きゃ きゅ きょ しゃ しゅ しょ ちゃ ちゅ ちょ にゃ にゅ にょ ひゃ ひゅ ひょ みゃ みゅ みょ りゃ りゅ りょ ぎゃ ぎゅ ぎょ じゃ じゅ じょ びゃ びゅ びょ ぴゃ ぴゅ ぴょ", 7],
];
const katakana: [string, string, number][] = [
  ["vowels", "あ い う え お か き く け こ", 8], ["s", "さ し す せ そ た ち つ て と", 9], ["n", "な に ぬ ね の は ひ ふ へ ほ ま み む め も", 10],
  ["y", "や ゆ よ ら り る れ ろ わ を ん", 11], ["voiced", "が ぎ ぐ げ ご ざ じ ず ぜ ぞ だ で ど ば び ぶ べ ぼ ぱ ぴ ぷ ぺ ぽ", 12],
  ["combos", "きゃ きゅ きょ しゃ しゅ しょ ちゃ ちゅ ちょ じゃ じゅ じょ ふぁ ふぃ ふぇ ふぉ てぃ でぃ うぃ うぇ うぉ しぇ ちぇ じぇ ー", 13],
];
const unitOfSlot = [0, 1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 13, 14, 15];
const titles: Record<string, string> = { vowels: "the vowels", k: "k-row", s: "s-row", t: "t-row", n: "n-row", h: "h-row", m: "m-row", y: "y-row", r: "r-row", w: "w-row and ん", voiced: "voiced sounds", combos: "small ゃ ゅ ょ" };

export const kanaSteps: KanaStep[] = [
  ...hiragana.map(([id, k, slot]) => ({ id: `hira-${id}`, script: "hiragana" as const, title: titles[id], unit: unitOfSlot[slot], kana: g(k) })),
  ...katakana.map(([id, k, slot]) => ({ id: `kata-${id}`, script: "katakana" as const, title: id === "vowels" ? "the vowels and the k-row" : id === "s" ? "s-row and t-row" : id === "n" ? "n-, h- and m-row" : id === "y" ? "y-, r- and w-row" : id === "combos" ? "small ャ ュ ョ" : titles[id], unit: unitOfSlot[slot], kana: g(k).map(toKata) })),
];

/** The kana to learn in a unit. A unit without its own keeps the ones before it, and after the last ones they stay. */
export function kanaFor(unit: number): KanaStep[] {
  const latest = Math.max(...kanaSteps.filter((s) => s.unit <= unit).map((s) => s.unit));
  return kanaSteps.filter((s) => s.unit === latest);
}

export type KanaChart = { title: string; /** Five to a row, a i u e o, or combinations in threes. */ row: 5 | 3; /** null: an empty place. */ cells: (string | null)[] };

/** One script as the chart every Japanese child learns: a row for each consonant, a column for each vowel. */
export function kanaChart(script: KanaStep["script"]): KanaChart[] {
  const of = (id: string) => kanaSteps.filter((s) => s.script === script && s.id.endsWith(id)).flatMap((s) => s.kana);
  const voiced = of("-voiced"), combos = of("-combos");
  const basic = kanaSteps.filter((s) => s.script === script).flatMap((s) => s.kana).filter((k) => !voiced.includes(k) && !combos.includes(k));
  const small = combos.filter((k) => /[ゃゅょャュョ]$/.test(k)), borrowed = combos.filter((k) => !small.includes(k));
  return [
    { title: "The basic ones", row: 5, cells: basic.flatMap((k) => (/[やゆヤユ]/.test(k) ? [k, null] : /[わワ]/.test(k) ? [k, null, null, null] : [k])) },
    { title: "With two dots or a circle", row: 5, cells: voiced.flatMap((k) => (/[だダ]/.test(k) ? [k, null, null] : [k])) },
    { title: script === "hiragana" ? "With a small ゃ ゅ ょ" : "With a small ャ ュ ョ", row: 3, cells: small },
    ...(borrowed.length ? [{ title: "For words from other languages", row: 3 as const, cells: borrowed }] : []),
  ];
}

/** The sound of a kana (は shows as "ha", を as "o"), for the chart. */
export const readingOf = (kana: string) => (kana === "ー" ? "(long)" : kanaToRomaji(kana));

/** What is said when a kana is tapped: its katakana, which can only be read one way (は alone may come out as the particle "wa"). The long mark is heard on an "a". */
export const soundOf = (kana: string) => (kana === "ー" ? "アー" : toKata(kana));
