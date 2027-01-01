/*
 * The same words written another way. A speech engine writes "weekend" for our "week-end", "fatigué" for "fatiguée",
 * "tá" for "está" and "ana@gmail.com" for "ana arroba gmail punto com". None of that is the learner's doing, so what
 * was heard is brought to the spelling of the line it is held against. Only for what sounds the same or is the same word
 * in its everyday short form: "ein" for "einen" stays a mistake.
 */
import { norm } from "@/lib/textNorm";

/** Letters a listener can't tell apart, for each language that has some, in text norm() went over. Only sure ones: when in doubt, two spellings sound different. */
const SAME_SOUND: Record<string, [RegExp, string][]> = {
  es: [[/(?<!c)h/g, ""], [/v/g, "b"], [/ll/g, "y"]],
  fr: [
    [/(?<![cp])h/g, ""], [/eau|au/g, "o"],
    // Endings nobody hears: fatigué(e)(s), ami(e)(s), perdu(e)(s), serviette(s), allais / allait / allaient, tournez / tourner, quel(le)(s), peu / peux / peut.
    [/(?<=[a-z]{2}[iu])e+s?(?= |$)|(?<=[a-z]{2}e)es?(?= |$)/g, ""], [/\bsure(?= |$)/g, "sur"], [/(?<=[a-z]{3})s(?= |$)/g, ""], [/(?<=[a-z]a)i(?:t|ent)(?= |$)|(?<=[a-z]{2})ai(?:t|ent)(?= |$)/g, "ai"], [/(?<=[a-z]{2})ez(?= |$)/g, "er"], [/elle(?= |$)/g, "el"], [/(?<=\bpeu)[tx](?= |$)/g, ""],
  ],
  it: [[/(?<![cg])h/g, ""]],
  pt: [[/(?<![cln])h/g, ""]],
};
/** One spelling for everything that sounds like it. `normed`: from norm(). `lang`: a course id or a language tag. */
export const soundKey = (normed: string, lang: string) => (SAME_SOUND[lang.slice(0, 2)] ?? []).reduce((t, [from, to]) => t.replace(from, to), normed);

/** Words and short phrases that stand for each other, as norm() writes them: "|" between them. */
const GROUPS: Record<string, string[]> = Object.fromEntries(Object.entries({
  es: "he|eh, a ver|haber, ana|anna, ok|okay",
  fr: "a|as, es|est, on|ont, son|sont, ca|sa, ce|se, mer|mere|maire, vin|vingt|vain, ana|anna, ok|okay",
  it: "quant e|quanto e, ok|okay",
  de: "s|es, das|dass, ist|isst, seid|seit, man|mann, ana|anna, ok|okay",
  pt: "esta|ta, estou|to|tou, estava|tava, para|pra, avo|vo, ana|anna, ok|okay",
  en: "ok|okay, s|is, m|am, re|are, ll|will, ve|have, d|would, it s|its, use to|used to, they re|their|there, to|too, here|hear, no|know, buy|by|bye, right|write, meet|meat, see|sea, son|sun, our|hour, where|wear, week|weak, red|read, new|knew, whole|hole, wood|would, ana|anna",
}).map(([id, list]) => [id, list.split(", ")]));

/** How "@" and "." are said in an address. */
const ADDRESS: Record<string, [at: string, dot: string]> = { es: ["arroba", "punto"], fr: ["arobase", "point"], it: ["chiocciola", "punto"], de: ["at", "Punkt"], pt: ["arroba", "ponto"], en: ["at", "dot"] };

/** "ana@gmail.com" as it is said. */
export function spellAddress(text: string, lang?: string): string {
  const say = lang && ADDRESS[lang.slice(0, 2)];
  if (!say || !text.includes("@")) return text;
  return text.replace(/[\w.+-]+\s?@\s?[\w-]+(?:\s?\.\s?[a-z]{2,})+/gi, (all) => all.replace(/\s?@\s?/g, ` ${say[0]} `).replace(/\s?\.\s?/g, ` ${say[1]} `));
}

/** Pieces that may be one word: "wi fi", "a donde", "l una". Not "dov e" (dov'è isn't "dove") and not English "s he" ("what's he" isn't "what she"). */
const glued = (pieces: string[], lang?: string) => (pieces.at(-1)!.length > 1 && (pieces[0].length > 1 || !/^(?:en|de)/.test(lang ?? "")) ? pieces.join("") : "");
const wordsOf = (s: string) => s.split(" ").filter(Boolean);

/** What was heard (after norm()) in the spelling of `expected`, wherever the two are the same out loud. The rest stays. */
export function inWordsOf(heard: string, expected: string, lang?: string): string {
  const line = wordsOf(norm(expected));
  if (!heard || !line.length || heard === line.join(" ")) return heard;
  const has = new Set(line), whole = ` ${line.join(" ")} `;
  let text = ` ${heard} `;
  for (const group of (lang && GROUPS[lang.slice(0, 2)]) || []) {
    const all = group.split("|"), ours = all.filter((v) => whole.includes(` ${v} `));
    // Both in the line ("They're over there"): then which one was said does matter.
    if (ours.length === 1) for (const v of all) if (v !== ours[0]) text = text.replaceAll(` ${v} `, ` ${ours[0]} `);
  }
  const out: string[] = [], said = wordsOf(text), keys = lang ? new Map(line.map((w) => [soundKey(w, lang), w])) : null;
  for (let i = 0; i < said.length;) {
    // "buona notte" for "buonanotte", and the other way round.
    const joined = [3, 2].find((n) => i + n <= said.length && has.has(glued(said.slice(i, i + n), lang)) && !said.slice(i, i + n).every((w) => has.has(w)));
    if (joined) { out.push(said.slice(i, i + joined).join("")); i += joined; continue; }
    const w = said[i++];
    if (has.has(w)) { out.push(w); continue; }
    const at = w.length > 1 ? line.findIndex((_, k) => [2, 3].some((n) => k + n <= line.length && glued(line.slice(k, k + n), lang) === w)) : -1;
    out.push(at >= 0 ? line.slice(at, at + (line[at] + line[at + 1] === w ? 2 : 3)).join(" ") : keys?.get(soundKey(w, lang!)) ?? w);
  }
  return out.join(" ");
}
