/*
 * The browser's recogniser, kept listening until the learner says they're done.
 * Left alone it ends at the first pause (and Chrome gives up after a few quiet
 * seconds even when told to go on), so it is started again until stop().
 */

type Results = ArrayLike<ArrayLike<{ transcript: string }>>;
export type ContinuousRecognizer = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((e: { results: Results }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

/** What was heard, best guess first (empty: nothing), or the browser's error code. */
export type Outcome = { heard: string[] } | { error: string };

const LAST_WORDS_MS = 1500; // how long the last words may take to arrive after stop()
const MAX_FALSE_STARTS = 3; // give up if it keeps ending as soon as it starts

/**
 * Join the stretches of speech between pauses into whole answers, best guess first.
 * Chrome on Android repeats what it had ("quiero", "quiero un café"): the longer one replaces the shorter.
 */
export function joinHeard(stretches: string[][]): string[] {
  const kept: string[][] = [];
  for (const s of stretches) {
    const guesses = s.map((x) => x.trim()).filter(Boolean);
    if (!guesses.length) continue;
    const before = kept.at(-1)?.[0].toLowerCase();
    const now = guesses[0].toLowerCase();
    if (before !== undefined && (now === before || now.startsWith(`${before} `))) kept.pop();
    kept.push(guesses);
  }
  const most = Math.max(0, ...kept.map((g) => g.length));
  return [...new Set(Array.from({ length: most }, (_, i) => kept.map((g) => g[i] ?? g[0]).join(" ")))];
}

/** Start now. Ends at stop(), at abort() (as an "aborted" error), on a real error, or after `maxMs`. */
export function listenUntilStopped(r: ContinuousRecognizer, lang: string, maxMs: number) {
  r.lang = lang;
  r.continuous = true;
  r.interimResults = true; // so words not yet settled when the learner taps aren't lost
  r.maxAlternatives = 5;

  let earlier: string[][] = []; // from before the recogniser was last restarted
  let current: string[][] = [];
  let stopping = false;
  let settled = false;
  let startedAt = 0;
  let falseStarts = 0;
  let lastWords: ReturnType<typeof setTimeout> | undefined;
  let settle: (o: Outcome) => void = () => {};
  const done = new Promise<Outcome>((resolve) => { settle = resolve; });

  const finish = (error?: string) => {
    if (settled) return;
    settled = true;
    clearTimeout(longest);
    clearTimeout(lastWords);
    const heard = joinHeard([...earlier, ...current]);
    settle(error && (error === "aborted" || !heard.length) ? { error } : { heard });
  };
  const start = () => {
    startedAt = Date.now();
    try { r.start(); } catch { finish("start-failed"); }
  };
  const stop = () => {
    if (stopping || settled) return;
    stopping = true;
    lastWords = setTimeout(() => { finish(); r.abort(); }, LAST_WORDS_MS);
    r.stop();
  };
  const longest = setTimeout(stop, maxMs);

  r.onresult = (e) => {
    current = Array.from(e.results, (guesses) => Array.from(guesses, (g) => g.transcript));
  };
  r.onerror = (e) => { if (e.error !== "no-speech") finish(e.error); }; // quiet so far: onend starts it again
  r.onend = () => {
    if (settled) return;
    if (stopping) { finish(); return; }
    falseStarts = !current.length && Date.now() - startedAt < 500 ? falseStarts + 1 : 0;
    if (falseStarts >= MAX_FALSE_STARTS) { finish("start-failed"); return; }
    earlier = [...earlier, ...current];
    current = [];
    start();
  };
  start();
  return { done, stop, abort: () => { finish("aborted"); r.abort(); } };
}
