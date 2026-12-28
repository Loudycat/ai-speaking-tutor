"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Cast, usePreloadCast } from "@/components/buddy/Cast";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/lib/cx";
import type { Story, Voice } from "@/lib/course";
import { useActiveCourse } from "@/lib/courseStore";
import { listenMessage, scoreSpeech, useCanListen, useListen, type Score } from "@/lib/listen";
import { useOnline } from "@/lib/online";
import { useOpenPractice } from "@/lib/practiceClock";
import { addToReview } from "@/lib/progressStore";
import { sfx } from "@/lib/sfx";
import { speakAs, stopSpeaking } from "@/lib/speak";
import { useSpeakingPause } from "@/lib/speakingPause";
import { bareWord, isName, peopleIn, stepsOf, wordsIn } from "@/lib/storySteps";
import { recordQuiz, recordReadAloud, understood, useStories } from "@/lib/storyStore";
import { ProgressBar } from "./LessonStep";
import { Asks, Scene, type Player } from "./Scene";
import { SpeakingPaused } from "./ui";

/** Enough of the words were heard: the play goes on by itself. */
const GOOD = 80;
const VOICES: Voice[] = ["maya", "pip", "sunny", "momo"];

type Phase =
  | { k: "start" }
  /** The story line by line, then the questions about it. */
  | { k: "read"; at: number }
  /** Choosing whose lines to say. */
  | { k: "cast" }
  | { k: "act"; me: string; i: number }
  | { k: "end" }
  /** The whole story on one page, to read or hear again. */
  | { k: "text"; back: "start" | "end" };

/** Says one thing at a time. Anything newer, and leaving the page, cancels what was to come after it. */
function useVoice() {
  const turn = useRef(0);
  const [talking, setTalking] = useState(false);
  const stop = useCallback(() => { turn.current++; stopSpeaking(); setTalking(false); }, []);
  /** Say a line. `then` runs once it has been heard, after a breath. */
  const say = useCallback((who: Voice, text: string, how: { slow?: boolean; faster?: number; /** A word on its own: nobody on the stage is talking. */ aside?: boolean } = {}, then?: () => void) => {
    const mine = ++turn.current, began = Date.now();
    setTalking(!how.aside);
    speakAs(who, text, how.slow, () => {
      if (turn.current !== mine) return;
      setTalking(false);
      // A device that can't play it "ends" at once: leave time to read the line.
      if (then) setTimeout(() => { if (turn.current === mine) then(); }, Math.max(350, 1500 - (Date.now() - began)));
    }, how.faster);
  }, []);
  /** Go on in a moment, unless something else happens first. */
  const soon = useCallback((ms: number, then: () => void) => { const mine = ++turn.current; setTimeout(() => { if (turn.current === mine) then(); }, ms); }, []);
  useEffect(() => stop, [stop]);
  return { say, soon, stop, talking };
}

/** One story as a little play: meet the people, follow it line by line, answer a few questions, then play a part yourself. */
export function StoryPlayer({ story, next, onExit, onNext }: { story: Story; next?: Story; onExit: () => void; onNext: () => void }) {
  usePreloadCast();
  const { meta, glossary, storyVoices } = useActiveCourse();
  const voiceOf = (who: string): Voice => storyVoices[who] ?? "maya";
  const names = peopleIn(story);
  const steps = stepsOf(story);
  const known = understood(useStories()[story.id]);
  const voice = useVoice();
  const practice = useOpenPractice(true);

  const [phase, setPhase] = useState<Phase>({ k: "start" });
  const [english, setEnglish] = useState(false);
  const [byEar, setByEar] = useState(false); // the words stay hidden until asked for
  const [shown, setShown] = useState(false); // …this line's words were asked for
  const [word, setWord] = useState<string | null>(null);
  const [tapped, setTapped] = useState<string[]>([]);
  const [saved, setSaved] = useState<string[]>([]);
  const [picked, setPicked] = useState<Record<number, number>>({});
  const [acted, setActed] = useState<number | null>(null);

  const total = story.questions.length;
  const right = story.questions.filter((q, n) => picked[n] === q.answer).length;
  const pct = Math.round((right / total) * 100);

  const say = (i: number, slow = false, then?: () => void) => voice.say(voiceOf(story.lines[i].who), story.lines[i].es, { slow }, then);
  const save = (w: string) => { addToReview({ es: w, en: glossary[w] }); setSaved((s) => [...s, w]); };
  const tap = (w: string) => {
    setWord(w);
    setTapped((t) => (t.includes(w) || !glossary[w] || isName(glossary[w]) ? t : [...t, w]));
    voice.say("maya", w, { slow: true, aside: true });
  };
  const words = (text: string) => <Words text={text} lang={meta.htmlLang} active={word} onTap={tap} />;
  const meaning = word && <Meaning word={word} means={glossary[word]} saved={saved.includes(word)} onSave={() => save(word)} />;

  const read = (at: number) => {
    setWord(null);
    setShown(false);
    voice.stop();
    if (at >= steps.length) { recordQuiz(story.id, pct); practice.log(); setPhase({ k: "cast" }); return; }
    setPhase({ k: "read", at });
    const step = steps[at];
    if (step.k === "line") say(step.i);
  };
  const begin = (ear: boolean) => { setByEar(ear); setPicked({}); setActed(null); read(0); };
  const finish = (score: number | null) => { voice.stop(); setActed(score); setPhase({ k: "end" }); if (pct >= 67) sfx.win(); };

  const stand = (mood: Player["mood"], talker?: string): Player[] => names.map((name) => ({ name, voice: voiceOf(name), mood: name === talker ? "talk" : mood }));
  const top = (progress?: number) => <Top title={story.title} progress={progress} onExit={onExit} />;

  if (phase.k === "text") return <WholeStory story={story} onBack={() => { voice.stop(); setWord(null); setPhase({ k: phase.back }); }} voice={voice} voiceOf={voiceOf} words={words} meaning={meaning} saved={saved} onSave={save} onListen={practice.touch} />;

  if (phase.k === "act") {
    return <Act story={story} me={phase.me} i={phase.i} voice={voice} voiceOf={voiceOf} english={english} onEnglish={() => setEnglish(!english)} top={top(0.75 + 0.25 * (phase.i / story.lines.length))} onSaid={practice.log}
      onLine={(i) => setPhase({ ...phase, i })} onDone={(score) => { if (score !== null) recordReadAloud(story.id, score); finish(score); }} />;
  }

  if (phase.k === "read") {
    const step = steps[phase.at];
    const progress = 0.75 * ((phase.at + 1) / steps.length);
    if (step.k === "ask") {
      const q = story.questions[step.q], line = story.lines[q.line - 1], mine = picked[step.q];
      const done = mine !== undefined;
      // Someone from outside the story asks about it.
      const host = VOICES.find((v) => !names.some((n) => voiceOf(n) === v)) ?? "maya";
      return (
        <Frame long key={phase.at} foot={<Foot right={<Go key={done ? "go" : "wait"} autoFocus={done} disabled={!done} onClick={() => read(phase.at + 1)}>Continue</Go>} />}
          scene={<Asks voice={host} mood={!done ? "think" : mine === q.answer ? "happy" : "listen"} top={top(progress)}><h1 id="ask" className="text-xl font-bold text-balance sm:text-3xl">{q.q}</h1></Asks>}>
          <div className="mx-auto w-full max-w-[640px] px-5 pt-5">
            <p className="mb-2.5 font-bold text-ink-muted">Question {phase.at - story.lines.length + 1} of {total}</p>
            <div role="radiogroup" aria-labelledby="ask" className="grid gap-2.5">
              {q.options.map((o, k) => {
                const good = done && k === q.answer, bad = done && k === mine && !good;
                return (
                  <button key={o} type="button" role="radio" aria-checked={mine === k} disabled={done}
                    onClick={() => { setPicked({ ...picked, [step.q]: k }); practice.log(); if (k === q.answer) sfx.right(); else sfx.miss(); }}
                    className={cx("flex min-h-14 items-center justify-between gap-3 rounded-[18px] border-2 px-5 py-2.5 text-left text-lg font-bold transition-colors", good ? "border-success bg-success-soft text-success" : bad ? "border-warning bg-warning-soft text-warning" : "border-line bg-surface enabled:hover:bg-surface-2")}>
                    {o}{(good || bad) && <Icon name={good ? "check" : "close"} size={22} strokeWidth={3} className="shrink-0" />}
                  </button>
                );
              })}
            </div>
            <div role="status" className="min-h-16 pt-3">
              {done && (mine === q.answer ? <p className="font-bold text-success">That’s right.</p> : (
                <div className="flex items-center gap-3">
                  <button type="button" onClick={() => say(q.line - 1)} aria-label="Hear the line again" className="grid size-11 shrink-0 place-items-center rounded-full bg-primary-soft text-accent-ink"><Icon name="play" size={18} /></button>
                  <p><span className="block text-ink-muted">Not quite. Here’s the line again:</span><span lang={meta.htmlLang} className="font-bold">{line.es}</span></p>
                </div>
              ))}
            </div>
          </div>
        </Frame>
      );
    }
    const line = story.lines[step.i], hidden = byEar && !shown;
    const before = steps.slice(0, phase.at).findLastIndex((s) => s.k === "line");
    return (
      <Frame scene={
        <Scene people={stand("listen", line.who)} speaker={names.indexOf(line.who)} talking={voice.talking} top={top(progress)}
          bubble={<Said who={line.who}>{hidden ? <button type="button" onClick={() => setShown(true)} className="py-1 text-lg font-bold text-accent-ink underline underline-offset-4">Show the words</button> : <>{words(line.es)}{english && <span className="mt-1.5 block text-md text-ink-muted sm:text-lg">{line.en}</span>}</>}</Said>}
          under={meaning ?? (phase.at === 0 && !hidden && <p className="rounded-full bg-surface/70 px-3.5 py-1 text-sm">Tap a word to see what it means.</p>)} />
      } foot={
        <Foot
          left={<>
            <Tool icon="back" label="Previous line" bare disabled={before < 0} onClick={() => read(before)} />
            <Tool icon="play" label="Again" onClick={() => say(step.i)} />
            <Tool icon="speed" label="Slow" onClick={() => say(step.i, true)} />
            <Tool icon="translate" label={helpName(meta.id)} on={english} onClick={() => setEnglish(!english)} />
          </>}
          right={<Go autoFocus onClick={() => read(phase.at + 1)}>Continue</Go>}
        />
      } />
    );
  }

  if (phase.k === "cast") return <Casting story={story} people={stand("happy")} top={top(0.75)} onSkip={() => finish(null)} onPick={(me) => { setWord(null); setPhase({ k: "act", me, i: 0 }); }} />;

  if (phase.k === "end") {
    return (
      <Frame long scene={<Scene short people={stand(pct >= 67 ? "cheer" : "think")} top={top(1)} />}
        foot={<Foot
          left={<>
            <Tool icon="book" label="Read it all" onClick={() => setPhase({ k: "text", back: "end" })} />
            <Tool icon="mic" label={acted === null ? "Play a part" : "Play another part"} onClick={() => setPhase({ k: "cast" })} />
          </>}
          right={pct < 67 ? <Go autoFocus onClick={() => begin(false)}>Go through it again</Go> : next ? <Go autoFocus onClick={onNext}>Next story</Go> : <Go autoFocus onClick={onExit}>All stories</Go>}
        />}>
        <div className="mx-auto w-full max-w-[720px] px-5 pt-6 pb-4 text-center">
          <h1 className="font-display text-3xl leading-tight text-balance sm:text-4xl">{right === total ? "You followed the whole story" : pct >= 67 ? "You got the main points" : "Give it one more listen"}</h1>
          <p className="mt-2 text-lg">{right} of {total} questions right{acted !== null && `, and ${acted}% of your lines came through`}.</p>
          {pct >= 67 && next && <p className="mt-1 text-ink-muted">Up next: {next.title}</p>}
          {tapped.length > 0 && (
            <section aria-labelledby="tapped" className="mt-6">
              <h2 id="tapped" className="font-bold">Words you looked up</h2>
              <WordChips words={tapped} saved={saved} onSave={save} onHear={(w) => voice.say("maya", w, { slow: true, aside: true })} className="mt-2.5 justify-center" />
            </section>
          )}
        </div>
      </Frame>
    );
  }

  return (
    <Frame scene={<Scene people={stand("happy")} top={top()} />}>
      <div className="mx-auto grid w-full max-w-[1040px] gap-5 px-5 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6 lg:grid-cols-[1fr_auto] lg:items-center lg:gap-10 lg:py-8">
        <div>
          <h1 className="font-display text-4xl leading-[1.08] text-balance lg:text-5xl">{story.title}</h1>
          <p className="mt-1.5 text-lg text-pretty text-ink-muted">{story.intro} About {story.minutes} minutes.</p>
        </div>
        <div className="grid gap-3 lg:w-72">
          <Button size="xl" fullWidth autoFocus onClick={() => begin(false)}>Start</Button>
          {/* The second time round, the ear can do more of the work. */}
          {known && <Button size="lg" variant="secondary" fullWidth onClick={() => begin(true)}>Start with the words hidden</Button>}
          <Button size="lg" variant="ghost" fullWidth onClick={() => setPhase({ k: "text", back: "start" })}>Read the whole story</Button>
        </div>
      </div>
    </Frame>
  );
}

/* ---------- playing a part ---------- */

function Casting({ story, people, top, onPick, onSkip }: { story: Story; people: Player[]; top: ReactNode; onPick: (who: string) => void; onSkip: () => void }) {
  const can = useCanListen();
  const { paused } = useSpeakingPause();
  const online = useOnline();
  const ready = can && !paused && online;
  const lines = (who: string) => story.lines.filter((l) => l.who === who).length;
  return (
    <Frame foot={<Foot right={ready ? <Button variant="ghost" size="xl" onClick={onSkip} className="w-full sm:w-auto">Skip this</Button> : <Go autoFocus onClick={onSkip}>Finish</Go>} />}
      scene={<Scene top={top} people={people.map((p) => ({ ...p, plate: <Button size="lg" disabled={!ready} onClick={() => onPick(p.name)} className="max-sm:px-3.5"><span>Be {p.name}</span><span className="font-medium opacity-85 max-sm:hidden">{lines(p.name)} {lines(p.name) === 1 ? "line" : "lines"}</span></Button> }))}
        bubble={<div className="text-center"><h1 className="font-display text-3xl leading-tight sm:text-4xl">Now you play a part</h1><p className="mt-1 sm:text-lg">Say one person’s lines out loud. {people.length > 2 ? "The others answer." : "The other one answers."}</p></div>} />}>
      {!ready && <div className="mx-auto w-full max-w-[640px] px-5 pt-5">{can ? <SpeakingPaused note="You can finish the story now and play a part another time." /> : <p className="rounded-2xl bg-surface-2 px-4 py-3">{listenMessage.unsupported} You can finish the story without this part.</p>}</div>}
    </Frame>
  );
}

function Act({ story, me, i, voice, voiceOf, english, onEnglish, top, onSaid, onLine, onDone }: {
  story: Story; me: string; i: number; voice: ReturnType<typeof useVoice>; voiceOf: (who: string) => Voice; english: boolean; onEnglish: () => void; top: ReactNode;
  onSaid: () => void; onLine: (i: number) => void; onDone: (score: number | null) => void;
}) {
  const { id: course, htmlLang: lang } = useActiveCourse().meta;
  const { listen, stop: stopListening, listening, checking } = useListen();
  const [result, setResult] = useState<Score | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const best = useRef<Record<number, number>>({});
  const names = peopleIn(story);
  const line = story.lines[i], mine = line.who === me;
  const good = !!result && result.score >= GOOD;

  const go = (to: number) => {
    setResult(null);
    setProblem(null);
    if (to >= story.lines.length) {
      const own = story.lines.flatMap((l, n) => (l.who === me ? [best.current[n]] : []));
      // A skipped line counts as nothing said, but skipping them all isn't a score.
      onDone(own.some((s) => s !== undefined) ? Math.round(own.reduce((a, s) => a + (s ?? 0), 0) / own.length) : null);
      return;
    }
    onLine(to);
    const l = story.lines[to];
    if (l.who === me) voice.stop();
    else voice.say(voiceOf(l.who), l.es, {}, () => go(to + 1));
  };
  const start = useRef(go);
  // The other person may speak first.
  useEffect(() => { start.current(0); }, []);

  const record = async () => {
    voice.stop();
    setProblem(null);
    const r = await listen();
    if (!r.ok) { setProblem(listenMessage[r.reason]); return; }
    const s = scoreSpeech(line.es, r.alternatives);
    best.current[i] = Math.max(best.current[i] ?? 0, s.score);
    setResult(s);
    onSaid();
    if (s.score >= GOOD) { sfx.right(); voice.soon(1300, () => go(i + 1)); } else sfx.miss();
  };

  const status = listening ? "Listening…" : checking ? "Checking…" : problem ?? (!result ? null : good ? "Great, that came through." : result.score > 0 ? "Try the underlined words once more." : "I didn’t catch that. Listen, then try again.");
  const busy = listening || checking;
  return (
    <Frame scene={
      <Scene top={top} mine={mine} speaker={names.indexOf(line.who)} talking={voice.talking}
        people={names.map((name) => ({ name, voice: voiceOf(name), mood: name === line.who ? (mine && good ? "happy" : "talk") : "listen", plate: name === me ? <span className="rounded-full bg-[#6a3fd8] px-3.5 py-0.5 font-bold text-[#ffffff]">You are {name}</span> : undefined }))}
        bubble={<Said who={mine ? "You" : line.who}>
          <span lang={lang}>{result && mine ? result.words.map((w, k) => <span key={k}><span className={cx(!w.heard && "underline decoration-[#ffd257] decoration-wavy decoration-2 underline-offset-4")}>{w.word}</span> </span>) : line.es}</span>
          {english && <span className={cx("mt-1.5 block text-md sm:text-lg", mine ? "opacity-90" : "text-ink-muted")}>{line.en}</span>}
        </Said>}
        under={<p role="status" className={cx("rounded-2xl px-3.5 py-1.5 font-bold", !status ? "sr-only" : good ? "bg-success text-surface" : "bg-surface")}>{status}</p>} />
    } foot={
      <Foot
        left={<>
          <Tool icon="play" label={mine ? "Hear it" : "Again"} disabled={busy} onClick={() => voice.say(voiceOf(line.who), line.es, {}, mine ? undefined : () => go(i + 1))} />
          <Tool icon="translate" label={helpName(course)} on={english} onClick={onEnglish} />
        </>}
        mid={mine && (
          <button type="button" autoFocus key={i} onClick={busy ? stopListening : () => void record()} disabled={checking} aria-label={listening ? "Stop listening" : "Say your line"}
            className={cx("grid size-20 place-items-center rounded-full bg-primary text-on-primary shadow-[4px_4px_0_#4a24a6] transition-[translate,box-shadow] duration-fast active:translate-x-[3px] active:translate-y-[3px] active:shadow-none disabled:opacity-60 sm:size-24", busy && "animate-pulse")}>
            <Icon name={listening ? "stop" : "mic"} size={42} />
          </button>
        )}
        right={mine && !result ? <Button variant="ghost" size="xl" disabled={busy} onClick={() => go(i + 1)} className="max-sm:px-3">Skip</Button> : <Button variant={mine ? "primary" : "secondary"} size="xl" disabled={busy} onClick={() => go(i + 1)} className="max-sm:px-4">Continue</Button>}
      />
    } />
  );
}

/* ---------- the whole story on one page ---------- */

/** Slow plays the slow recordings, Normal the normal ones, Fast the normal ones a fifth quicker. */
const SPEEDS = [{ slow: true, faster: 1, l: "Slow" }, { slow: false, faster: 1, l: "Normal" }, { slow: false, faster: 1.2, l: "Fast" }] as const;

function WholeStory({ story, onBack, voice, voiceOf, words, meaning, saved, onSave, onListen }: {
  story: Story; onBack: () => void; voice: ReturnType<typeof useVoice>; voiceOf: (who: string) => Voice; words: (text: string) => ReactNode; meaning: ReactNode; saved: string[]; onSave: (w: string) => void; /** The story is playing: the learner is busy without touching the screen. */ onListen: () => void;
}) {
  const { glossary, meta } = useActiveCourse();
  const [now, setNow] = useState<number | null>(null);
  const [speed, setSpeed] = useState(1);
  const [english, setEnglish] = useState(false);
  const [hidden, setHidden] = useState(false);
  const used = wordsIn(story.lines, glossary);

  const play = (i: number, on: boolean) => {
    if (i >= story.lines.length) { setNow(null); return; }
    onListen();
    setNow(i);
    voice.say(voiceOf(story.lines[i].who), story.lines[i].es, SPEEDS[speed], () => (on ? play(i + 1, true) : setNow(null)));
  };
  const stop = () => { voice.stop(); setNow(null); };
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-10 bg-bg pt-[var(--safe-top)]">
        <div className="mx-auto flex h-16 w-full max-w-[760px] items-center gap-3 px-5">
          <Tool icon="back" label="Back" bare onClick={onBack} />
          <h1 className="min-w-0 truncate font-display text-2xl">{story.title}</h1>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[760px] flex-1 px-5 pt-2 pb-10">
        <div className="flex flex-wrap items-center gap-2.5">
          {now !== null ? <Button variant="secondary" size="lg" onClick={stop}><Icon name="stop" size={18} /> Stop</Button> : <Button size="lg" onClick={() => play(0, true)}><Icon name="play" size={18} /> Play</Button>}
          <div role="radiogroup" aria-label="Speed" className="flex rounded-[16px] border-2 border-line p-0.5">
            {SPEEDS.map((x, k) => <button key={x.l} type="button" role="radio" aria-checked={speed === k} onClick={() => { stop(); setSpeed(k); }} className={cx("h-10 rounded-[12px] px-3.5 font-bold", speed === k ? "bg-primary-soft text-accent-ink" : "text-ink-muted")}>{x.l}</button>)}
          </div>
          <Tool icon="translate" label={helpName(meta.id)} on={english} onClick={() => setEnglish(!english)} />
          <Tool icon="book" label={hidden ? "Show words" : "Hide words"} on={hidden} onClick={() => setHidden(!hidden)} />
        </div>
        <ol className="mt-6 grid gap-2">
          {story.lines.map((l, i) => (
            <li key={i} className={cx("flex items-start gap-3 rounded-[20px] px-2 py-2.5 transition-colors sm:gap-4 sm:px-3", now === i && "bg-[var(--color-pastel-mint)]")}>
              <button type="button" onClick={() => play(i, false)} aria-label={`Hear ${l.who}’s line`} className="relative w-14 shrink-0 sm:w-16"><Cast kind={voiceOf(l.who)} mood={now === i ? "talk" : "listen"} className="w-full" /></button>
              <div className="min-w-0 flex-1 text-xl leading-relaxed">
                <p className="text-sm font-bold text-ink-muted">{l.who}</p>
                {hidden ? <p aria-label="Words hidden" className="tracking-widest text-ink-muted">• • •</p> : words(l.es)}
                {english && <p className="text-md text-ink-muted">{l.en}</p>}
              </div>
            </li>
          ))}
        </ol>
        <section aria-labelledby="w-title" className="mt-8 border-t-2 border-line pt-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="w-title" className="font-display text-2xl">Words in this story</h2>
            <Button variant="secondary" disabled={used.every((w) => saved.includes(w))} onClick={() => used.filter((w) => !saved.includes(w)).forEach(onSave)}>Save all to review</Button>
          </div>
          <WordChips words={used} saved={saved} onSave={onSave} onHear={(w) => { setNow(null); voice.say("maya", w, { slow: true, aside: true }); }} className="mt-3" />
        </section>
      </main>
      {meaning && <div className="pointer-events-none sticky bottom-0 z-10 flex justify-center px-5 pb-[max(1rem,env(safe-area-inset-bottom))] *:pointer-events-auto">{meaning}</div>}
    </div>
  );
}

/* ---------- small parts ---------- */

/** What the button for a line's meaning is called. The English course says it in simpler English. */
const helpName = (course: string) => (course === "en" ? "Meaning" : "English");

/**
 * One screen of the player: the stage, then what goes with it, then the buttons, which stay in reach. It fills the
 * window, and the people on the stage shrink to fit. `long`: what goes with the stage may need scrolling.
 */
function Frame({ scene, children, foot, long }: { scene: ReactNode; children?: ReactNode; foot?: ReactNode; long?: boolean }) {
  return <main className={cx("flex flex-col", long ? "min-h-dvh" : "h-dvh")}>{scene}{children && <div className={cx("shrink-0", long && "flex-1")}>{children}</div>}{foot}</main>;
}

function Top({ title, progress, onExit }: { title: string; progress?: number; onExit: () => void }) {
  return (
    <header className="relative z-10 shrink-0 pt-[var(--safe-top)]">
      <div className="mx-auto flex h-16 w-full max-w-[1040px] items-center gap-4 px-4 sm:h-20 sm:gap-5 sm:px-6">
        <button type="button" onClick={onExit} aria-label="Leave and go back to all stories" className="grid size-11 shrink-0 place-items-center rounded-full bg-surface text-accent-ink"><Icon name="close" size={22} /></button>
        {progress !== undefined && <ProgressBar title={title} progress={progress} className="bg-[rgb(35_25_63/0.14)]" />}
      </div>
    </header>
  );
}

function Foot({ left, mid, right }: { left?: ReactNode; /** One big button in the middle: the microphone. */ mid?: ReactNode; right: ReactNode }) {
  return (
    <footer className="sticky bottom-0 z-10 shrink-0 bg-bg pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      {mid ? (
        <div className="mx-auto grid min-h-28 w-full max-w-[1040px] grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 sm:px-6">
          <div className="flex flex-wrap gap-2.5">{left}</div>{mid}<div className="flex justify-end">{right}</div>
        </div>
      ) : (
        <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-3.5 px-4 sm:min-h-28 sm:flex-row sm:items-center sm:justify-between sm:px-6">

          <div className="flex flex-wrap gap-2 sm:gap-2.5">{left}</div>{right}
        </div>
      )}
    </footer>
  );
}

/** The one main button of a screen. */
const Go = (props: Parameters<typeof Button>[0]) => <Button size="xl" {...props} className="w-full shrink-0 sm:w-auto sm:min-w-52" />;

function Tool({ icon, label, on, bare, disabled, onClick }: { icon: Parameters<typeof Icon>[0]["name"]; label: string; /** A switch: on or off. */ on?: boolean; /** Only the picture. */ bare?: boolean; disabled?: boolean; onClick: () => void }) {
  return <Button variant={on ? "soft" : "secondary"} size="lg" disabled={disabled} aria-pressed={on} aria-label={bare ? label : undefined} onClick={onClick} className={cx("max-sm:gap-1.5 max-sm:px-2", bare ? "max-sm:w-11" : "max-sm:flex-1")}><Icon name={icon} size={20} />{!bare && label}</Button>;
}

/** What someone says, in big letters. Their name is on the stage, so here it's only read out. */
function Said({ who, children }: { who: string; children: ReactNode }) {
  return <p aria-live="polite" className="text-2xl leading-snug font-bold text-balance sm:text-[2.35rem] sm:leading-[1.25]"><span className="sr-only">{who}: </span>{children}</p>;
}

function Words({ text, lang, active, onTap }: { text: string; lang: string; active: string | null; onTap: (w: string) => void }) {
  return <span lang={lang}>{text.split(" ").map((w, k) => <span key={k}><button type="button" onClick={() => onTap(bareWord(w))} className={cx("rounded-md text-left decoration-[#ffc93d] decoration-4 underline-offset-[5px] hover:underline", active === bareWord(w) && "underline")}>{w}</button> </span>)}</span>;
}

function Meaning({ word, means, saved, onSave }: { word: string; means?: string; saved: boolean; onSave: () => void }) {
  const lang = useActiveCourse().meta.htmlLang;
  return (
    <p role="status" className="flex max-w-full items-center gap-3 rounded-[18px] bg-[#23193f] py-1.5 pr-1.5 pl-4 text-[#ffffff]">
      <span className="py-1.5"><b lang={lang}>{word}</b>: {means ?? "no meaning saved yet"}</span>
      {means && !isName(means) && (saved
        ? <span className="flex items-center gap-1.5 px-3 font-bold"><Icon name="check" size={16} strokeWidth={3} /> Saved</span>
        : <button type="button" onClick={onSave} className="flex h-10 shrink-0 items-center gap-1.5 rounded-[12px] bg-[#7c4dff] px-3.5 font-bold hover:bg-[#8f66ff]"><Icon name="plus" size={16} /> Save</button>)}
    </p>
  );
}

function WordChips({ words, saved, onSave, onHear, className }: { words: string[]; saved: string[]; onSave: (w: string) => void; onHear: (w: string) => void; className?: string }) {
  const { meta, glossary } = useActiveCourse();
  return (
    <ul className={cx("flex flex-wrap gap-2", className)}>
      {words.map((w) => (
        <li key={w} className="flex items-center gap-1 rounded-full bg-surface-2 py-0.5 pr-1 pl-4">
          <button type="button" onClick={() => onHear(w)} className="flex min-h-10 items-center gap-2 text-left"><b lang={meta.htmlLang}>{w}</b><span className="text-ink-muted">{glossary[w]}</span></button>
          {saved.includes(w)
            ? <span className="grid size-10 place-items-center text-success"><Icon name="check" size={18} strokeWidth={3} label="Saved" /></span>
            : <button type="button" aria-label={`Save ${w} to review`} onClick={() => onSave(w)} className="grid size-10 place-items-center rounded-full text-accent-ink hover:bg-primary-soft"><Icon name="plus" size={18} /></button>}
        </li>
      ))}
    </ul>
  );
}
