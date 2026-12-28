import type { Story, StoryLine } from "@/lib/course";

/* A story as the player goes through it. Plain functions, so tests can check every story. */

/** One screen of a story: a line someone says, or a question. Both count from 0. */
export type StoryStep = { k: "line"; i: number } | { k: "ask"; q: number };

/** The whole story first, without stopping, then its questions in the order the story answers them. */
export const stepsOf = (story: Story): StoryStep[] => [
  ...story.lines.map((_, i): StoryStep => ({ k: "line", i })),
  ...story.questions.map((_, q) => q).sort((a, b) => story.questions[a].line - story.questions[b].line).map((q): StoryStep => ({ k: "ask", q })),
];

/** Who speaks in a story, in the order they first speak. */
export const peopleIn = (story: Story): string[] => [...new Set(story.lines.map((l) => l.who))];

/** A story word the way the glossary writes it: without ¿ ? ¡ ! , . and in lower case. */
export const bareWord = (w: string) => w.replace(/[¿?¡!,.]/g, "").toLowerCase();

/** The words of some lines that have a meaning worth keeping (names don't), each once. */
export const wordsIn = (lines: StoryLine[], glossary: Record<string, string>): string[] =>
  [...new Set(lines.flatMap((l) => l.es.split(/\s+/).map(bareWord)))].filter((w) => glossary[w] && !isName(glossary[w]));

export const isName = (meaning: string) => meaning.includes("(a name)");
