/* Matching what was heard against what was expected. Plain functions, usable on the server and in the browser. */
import { openUp, spellOut } from "@/lib/numberWords";
import { inWordsOf, soundKey, spellAddress } from "@/lib/sameWords";
import { compactJa, findJa, hasKana, norm, SYLLABLE_START } from "@/lib/textNorm";

export type WordMark = { word: string; heard: boolean };
export type Score = { score: number; heard: string; words: WordMark[] };

/**
 * How many of the target's words were heard, in order (longest common
 * subsequence). A written word can be several spoken ones ("c'est" is heard as
 * "c est"): it counts when all of them were heard. Loose marks ("?" after a
 * French space, "/") aren't words, so they don't count either way. Numbers count
 * however they are written ("4:45" is "four forty-five"),
 * and so does a word that is only spelled another way (sameWords.ts).
 */
function compare(target: string, raw: string, lang?: string): Score {
  const heard = spellOut(spellAddress(raw, lang), target, lang);
  const shown = target.split(/\s+/).filter(Boolean);
  // Japanese kana arrives as one run with no spaces: find each of our words inside it, in order.
  if (hasKana(heard)) {
    const t = shown.map(norm);
    const run = compactJa(norm(heard)), marks: WordMark[] = shown.map((w) => ({ word: w, heard: false }));
    let at = 0;
    t.forEach((w, i) => { const found = findJa(run, w, at); if (found) { marks[i].heard = true; at = found[1]; } });
    const counted = marks.filter((_, i) => t[i]), n = counted.filter((x) => x.heard).length;
    return { score: counted.length ? Math.round((n / counted.length) * 100) : 0, heard: raw, words: marks };
  }
  const split = (s: string) => norm(s).split(" ").filter(Boolean);
  const parts = shown.map((word) => split(spellOut(word, heard, lang)));
  const t = parts.flatMap((p, word) => p.map((part) => ({ part, word })));
  const h = split(inWordsOf(norm(heard), t.map((x) => x.part).join(" "), lang));
  const L = Array.from({ length: t.length + 1 }, () => new Array<number>(h.length + 1).fill(0));
  for (let i = t.length - 1; i >= 0; i--) for (let j = h.length - 1; j >= 0; j--) L[i][j] = t[i].part === h[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const missing = parts.map((p) => p.length);
  for (let i = 0, j = 0; i < t.length && j < h.length;) {
    if (t[i].part === h[j]) { missing[t[i].word]--; i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++;
  }
  const marks: WordMark[] = shown.map((word, i) => ({ word, heard: missing[i] === 0 }));
  // "Je suis fatigué / fatiguée": the learner says the one that fits them.
  const oneWord = (a: string, b: string) => (a.length > 4 && a.slice(0, 4) === b.slice(0, 4)) || (!!lang && soundKey(a, lang) === soundKey(b, lang));
  shown.forEach((w, i) => { const a = marks[i - 1], b = marks[i + 1]; if (w === "/" && a && b && oneWord(norm(a.word), norm(b.word))) a.heard = b.heard = a.heard || b.heard; });
  const counted = marks.filter((_, i) => parts[i].length);
  const n = counted.filter((m) => m.heard).length;
  return { score: counted.length ? Math.round((n / counted.length) * 100) : 0, heard: raw, words: marks };
}

/** Score the best of the recogniser's guesses against the target phrase. `lang`, here and below: a course id or a language tag, to read numbers in. */
export function scoreSpeech(target: string, alternatives: string[], lang?: string): Score {
  return alternatives.map((a) => compare(target, a, lang)).sort((a, b) => b.score - a.score)[0] ?? compare(target, "");
}

/**
 * True when two spellings are the same out loud ("otel" and "hotel" in Spanish), so a difference between them
 * comes from the speech recognition and not from the learner. `lang` is a course id or a language tag.
 */
export function soundsSame(a: string, b: string, lang: string) {
  const key = (s: string) => soundKey(norm(s), lang).replace(/ /g, "");
  return key(a) === key(b) || key(spellOut(a, b, lang)) === key(b) || key(a) === key(spellOut(b, a, lang));
}

/** What was heard, as it would stand in the line: its numbers, and words that only look different. */
function asIn(line: string, heard: string, lang?: string) {
  const text = spellOut(spellAddress(heard, lang), line, lang);
  return hasKana(text) ? text : inWordsOf(norm(text), line.replace(/_/g, " "), lang);
}

/**
 * True when what was heard fits any of the answer patterns: whole words,
 * accents and case ignored, where "_" stands for any one word the learner
 * chooses. "soy de _" fits "Hola, soy de Etiopía" but not "soy de".
 */
export function fitsPattern(heard: string[], patterns: string[], lang?: string) {
  return fits(heard, patterns) || fits(heard.flatMap((a) => openUp(a, lang)), patterns) || patterns.some((p) => fits(heard.map((a) => asIn(p, a, lang)), [p]));
}

function fits(alternatives: string[], patterns: string[]) {
  // Kana heard with no spaces: the pattern's words must follow each other as one run (whole-word matching is not possible there).
  const run = (p: string) => new RegExp(SYLLABLE_START + p.split(/\s+/).map((w) => (w === "_" ? "[a-z]+" : compactJa(norm(w)))).join(""));
  const kana = alternatives.filter(hasKana);
  if (kana.length && kana.some((a) => patterns.some((p) => run(p).test(compactJa(norm(a)))))) return true;
  return fitsLatin(alternatives.filter((a) => !hasKana(a)), patterns);
}

function fitsLatin(alternatives: string[], patterns: string[]) {
  const res = patterns.map((p) => new RegExp(`(^| )${p.split(/\s+/).map((w) => (w === "_" ? "[a-z0-9]+" : norm(w))).join(" ")}( |$)`));
  return alternatives.some((a) => { const s = norm(a); return res.some((re) => re.test(s)); });
}

/** True when what was heard contains any of the keys as whole words (accents and case ignored). */
export function heardAny(alternatives: string[], keys: string[], lang?: string) {
  return holds(alternatives, keys) || holds(alternatives.flatMap((a) => openUp(a, lang)), keys) || keys.some((k) => holds(alternatives.map((a) => asIn(k, a, lang)), [k]));
}

function holds(alternatives: string[], keys: string[]) {
  return alternatives.some((a) => {
    if (hasKana(a)) { const run = compactJa(norm(a)); return keys.some((k) => findJa(run, norm(k))); }
    const s = ` ${norm(a)} `;
    return keys.some((k) => s.includes(` ${norm(k)} `));
  });
}
