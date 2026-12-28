import type { Story, StoryLine } from "@/lib/course";

/* A story as the player goes through it. Plain functions, so tests can check every story. */

/** One screen of a story: a line someone says, or a question. Both count from 0. */
export type StoryStep = { k: "line"; i: number } | { k: "ask"; q: number };

/** The story in order: each line, then the questions that line settles. */
export const stepsOf = (story: Story): StoryStep[] =>
  story.lines.flatMap((_, i): StoryStep[] => [
    { k: "line", i },
    ...story.questions.flatMap((q, n): StoryStep[] => (q.line === i + 1 ? [{ k: "ask", q: n }] : [])),
  ]);

/** Who speaks in a story, in the order they first speak. */
export const peopleIn = (story: Story): string[] => [...new Set(story.lines.map((l) => l.who))];

/** A story word the way the glossary writes it: without ¿ ? ¡ ! , . and in lower case. */
export const bareWord = (w: string) => w.replace(/[¿?¡!,.]/g, "").toLowerCase();

/** The words of some lines that have a meaning worth keeping (names don't), each once. */
export const wordsIn = (lines: StoryLine[], glossary: Record<string, string>): string[] =>
  [...new Set(lines.flatMap((l) => l.es.split(/\s+/).map(bareWord)))].filter((w) => glossary[w] && !isName(glossary[w]));

export const isName = (meaning: string) => meaning.includes("(a name)");
