/*
 * The comparison pages (/compare/duolingo). Only what the other company says itself, with the page it says it on, and
 * where they are better than us comes first. Look the facts up again now and then, and change `checked`.
 */

export type Comparison = {
  id: string;
  name: string;
  /** When to pick them, then when to pick us. */
  them: string[];
  us: string[];
  /** Theirs in each row of the table. Ours is the same on every page (see ComparePage.tsx). */
  facts: { languages: string; level: string; ai: string; free: string };
  sources: { text: string; href: string }[];
};

export const checked = "29 December 2026";

export const COMPARISONS: Comparison[] = [
  {
    id: "duolingo",
    name: "Duolingo",
    them: [
      "You want a language we don’t teach. They have more than 40, and we have 8.",
      "You want to go past A2. In nine languages their courses go up to B2.",
      "You like to read, listen and write as much as you speak.",
    ],
    us: [
      "You understand more than you dare to say, and want to open your mouth from the first lesson.",
      "You’re learning the Portuguese of Portugal. We have a full course for it, apart from the Brazilian one.",
      "You want to train the sounds you find hard, one at a time.",
    ],
    facts: { languages: "More than 40", level: "Up to B2 in nine languages", ai: "Video Call, in the paid plans", free: "The courses" },
    sources: [
      { text: "Duolingo: courses up to B2", href: "https://blog.duolingo.com/courses-teach-advanced-content/" },
      { text: "Duolingo: Video Call", href: "https://blog.duolingo.com/video-call/" },
      { text: "Duolingo: letter to shareholders, third quarter of 2026", href: "https://investors.duolingo.com/static-files/e1ee336e-b024-486f-875c-afd722653067" },
    ],
  },
  {
    id: "babbel",
    name: "Babbel",
    them: [
      "You want lessons written by a team of language teachers and voiced by native speakers. Ours are made with the help of AI.",
      "You want Dutch, Swedish, Danish, Norwegian, Polish, Turkish, Indonesian or Russian. We don’t teach those.",
      "You like grammar explained step by step.",
    ],
    us: [
      "You want to speak in every lesson and finish each unit with a spoken role-play.",
      "You’re learning Japanese, or the Portuguese of Portugal. Neither is on Babbel’s list.",
      "You want to do a whole course without paying.",
    ],
    facts: { languages: "14", level: "Depends on the language", ai: "Babbel Speak, in the phone app", free: "The first lesson of every course" },
    sources: [
      { text: "Babbel: how it works", href: "https://www.babbel.com/how-babbel-works" },
      { text: "Babbel: languages and free lessons", href: "https://www.babbel.com/foreign-languages" },
    ],
  },
];
