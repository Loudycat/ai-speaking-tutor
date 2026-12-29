"use client";

import { useSearchParams } from "next/navigation";
import { addTransitionType, startTransition, Suspense, useRef, useState } from "react";
import { usePreloadCast } from "@/components/buddy/Cast";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import type { PictureWord, Story } from "@/lib/course";
import { useActiveCourse, useCourseId } from "@/lib/courseStore";
import { usePlan } from "@/lib/premium";
import { useOpenPractice } from "@/lib/practiceClock";
import { addToReview, useCourse } from "@/lib/progressStore";
import { listenMessage, useCanListen, useListen } from "@/lib/listen";
import { useOnline } from "@/lib/online";
import { saidWord, typedWord } from "@/lib/pictureRecall";
import { speak } from "@/lib/speak";
import { useSpeakingPause } from "@/lib/speakingPause";
import { resetStories, understood, useStories } from "@/lib/storyStore";
import { PremiumWall } from "./gates";
import { Mic } from "./Mic";
import { StoryPlayer } from "./StoryPlayer";
import { CantSpeakButton, PictureButton, roundButton, spans, SpeakingPaused, Stage, StagePage, StageTitle, Turn } from "./ui";

function BackButton({ onClick }: { onClick: () => void }) {
  return <Button variant="secondary" onClick={onClick}><Icon name="back" size={18} /> All stories</Button>;
}

/** Single words are easy to mishear, so a spoken answer gets a second try. */
const SAY_TRIES = 2;

/**
 * See a picture, say the word. Missed ones come back, and the session ends with what was hard.
 * Typing is the backup: when the learner can't speak now, is offline, or the microphone or speech check isn't working.
 */
function PictureRecall({ words }: { words: PictureWord[] }) {
  const course = useActiveCourse();
  const { meta } = course;
  const canListen = useCanListen();
  const { listen, stop, listening, checking } = useListen();
  const { paused } = useSpeakingPause();
  const online = useOnline();
  const [micFailed, setMicFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const typing = !canListen || paused || !online || micFailed;
  const busy = listening || checking;
  const mic = useRef<HTMLButtonElement>(null);
  const [queue, setQueue] = useState<PictureWord[]>(() => [...words]);
  const [i, setI] = useState(0);
  const [guess, setGuess] = useState("");
  const [state, setState] = useState<"ask" | "right" | "wrong">("ask");
  const [hard, setHard] = useState<PictureWord[]>([]);
  const [done, setDone] = useState(false);
  const practice = useOpenPractice(!done);
  const cur = queue[i];

  const settle = (ok: boolean) => {
    practice.log();
    setNote(null);
    setState(ok ? "right" : "wrong");
    if (ok) return;
    speak(cur.es);
    setHard((h) => (h.some((w) => w.es === cur.es) ? h : [...h, cur]));
    setQueue((q) => [...q, cur]); // comes back at the end
  };
  const sayIt = async () => {
    setNote(null);
    const r = await listen();
    if (!r.ok) {
      // Silence or a hiccup: just tap again. Anything that won't fix itself: type instead.
      if (["blocked", "unsupported", "unavailable", "limit"].includes(r.reason)) setMicFailed(true);
      setNote(r.reason === "limit" ? "You’ve used today’s speaking checks, so type your answers for now." : listenMessage[r.reason]);
      return;
    }
    const ok = saidWord(r.alternatives, cur.es, course);
    if (ok || tries + 1 >= SAY_TRIES) { settle(ok); return; }
    setTries(tries + 1);
    setNote(`I heard “${r.alternatives[0]}”. Try once more.`);
  };
  const next = () => {
    setGuess(""); setState("ask"); setTries(0); setNote(null);
    if (i + 1 >= queue.length) setDone(true); else setI(i + 1);
  };
  const again = () => { setQueue([...words]); setI(0); setHard([]); setDone(false); setGuess(""); setState("ask"); setTries(0); setNote(null); };

  if (done) {
    return (
      <section className="text-center" aria-labelledby="pr-done">
        <h2 id="pr-done" className="font-display text-3xl">{hard.length === 0 ? "You knew every word" : "Words to remember"}</h2>
        {hard.length > 0 && (
          <ul className="mx-auto mt-4 grid max-w-md gap-2 text-left">
            {hard.map((w) => (
              <li key={w.es} className="flex items-center gap-3 rounded-xl bg-surface-2 px-4 py-3">
                <span className="text-3xl" aria-hidden="true">{w.picture}</span>
                <span className="flex-1"><span lang={meta.htmlLang} className="block text-lg text-accent-ink">{w.es}</span><span className="block text-sm text-ink-muted">{w.en}</span></span>
                <Button variant="soft" size="md" onClick={() => addToReview({ es: w.es, en: w.en })}><Icon name="plus" size={16} /> Review</Button>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-6"><Button size="xl" onClick={again}>Go again</Button></div>
      </section>
    );
  }

  return (
    <section className="text-center" aria-labelledby="pr-title">
      <h2 id="pr-title" className="font-display text-2xl">What is it in {meta.language}?</h2>
      <p className="text-sm text-ink-muted">{Math.min(i + 1, queue.length)} of {queue.length}</p>
      <div className="mx-auto mt-4 grid size-40 place-items-center rounded-[28px] bg-surface-2 text-8xl" aria-label={`Picture of ${cur.en}`} role="img">{cur.picture}</div>
      <form onSubmit={(e) => { e.preventDefault(); if (typing && state === "ask" && guess.trim()) settle(typedWord(guess, cur.es, course)); }} className="mx-auto mt-4 max-w-sm">
        {typing ? (
          <>
            {(paused || !online) && <SpeakingPaused className="mb-4" note="Type the word instead." />}
            <input
              value={guess}
              onChange={(e) => setGuess(e.target.value)}
              disabled={state !== "ask"}
              lang={meta.htmlLang}
              autoComplete="off"
              aria-label={`The word in ${meta.language}`}
              placeholder={`Type it in ${meta.language}`}
              className="h-14 w-full rounded-2xl border-2 border-control bg-surface px-4 text-center text-xl outline-none focus:border-primary disabled:opacity-70"
            />
          </>
        ) : state === "ask" && (
          <Mic ref={mic} label={`Say the word in ${meta.language}`} listening={listening} checking={checking} onStart={() => void sayIt()} onStop={stop} />
        )}
        <div aria-live="polite" className="mt-3 min-h-8 text-lg">
          {state === "ask" && (note && !busy ? <p className="text-warning">{note}</p> : !typing && <p className="text-ink-muted">{listening ? "Listening… say the word" : checking ? "Checking what you said…" : "Tap the mic and say the word"}</p>)}
          {state === "right" && <p className="text-success"><Icon name="check" size={18} strokeWidth={2.75} className="mr-1 inline" />Yes: <span lang={meta.htmlLang}>{cur.es}</span></p>}
          {state === "wrong" && <p className="text-warning">It is <strong lang={meta.htmlLang}>{cur.es}</strong>. It will come back.</p>}
        </div>
        <div className="mt-2 flex flex-wrap justify-center gap-3">
          {state === "ask" ? (
            <>
              {typing && <Button type="submit" size="xl" disabled={!guess.trim()}>Check</Button>}
              <Button variant={typing ? "ghost" : "secondary"} size={typing ? "xl" : "lg"} disabled={busy} onClick={() => settle(false)}>I don’t know</Button>
              {!typing && <CantSpeakButton disabled={busy} onPaused={() => setNote(null)} />}
            </>
          ) : <Button size="xl" onClick={next} className="min-w-44">Continue</Button>}
        </div>
      </form>
    </section>
  );
}


/**
 * The story library, one unit at a time, with your progress on each story. /story?story=1a opens a story and
 * /story?pictures=1 a unit's picture recall, so the browser's back button closes them. Starts afresh when the
 * learner switches course: what was open may not exist in the other one.
 */
export function StoryScreen() {
  const course = useCourseId();
  const { premium, ready } = usePlan();
  if (!premium) {
    return (
      <StagePage current="stories" fixed stage={
        <Stage art="sunny-read"><StageTitle title="Stories" note="Little plays made from the phrases you’ve learned." /></Stage>
      }>
        {ready ? <PremiumWall title="Stories are part of Premium" next="/story" /> : <p className="text-center text-ink-muted" aria-live="polite">Loading your stories…</p>}
      </StagePage>
    );
  }
  return (
    <Suspense fallback={<Library key={course} />}>
      <FromAddress key={course} />
    </Suspense>
  );
}

function FromAddress() {
  const params = useSearchParams();
  return <Library story={params.get("story")} pictures={Number(params.get("pictures"))} />;
}

function Library({ story: storyId, pictures }: { story?: string | null; pictures?: number }) {
  usePreloadCast(); // so the people are there when a story opens
  const { stories, pictureWords, storyVoices } = useActiveCourse();
  const { units } = useCourse();
  const all = useStories();
  const open = units.filter((u) => u.status !== "locked");
  const [asked, setAsked] = useState<number | null>(null);
  const [confirm, setConfirm] = useState(false);
  const unlocked = (unit: number) => open.some((u) => u.id === unit);

  const readable = stories.filter((s) => unlocked(s.unit));
  const done = readable.filter((s) => understood(all[s.id])).length;
  const tried = stories.filter((s) => (all[s.id]?.best ?? -1) >= 0);
  const avg = tried.length ? Math.round(tried.reduce((n, s) => n + all[s.id].best, 0) / tried.length) : 0;
  const nextUp = readable.find((s) => !understood(all[s.id]));
  const idx = (id: string) => stories.findIndex((s) => s.id === id);
  const pushed = useRef(false); // what is open was opened from the library, so going back leads there
  const openAt = (query: string, unit: number) => { setAsked(unit); pushed.current = true; window.history.pushState(null, "", `/story?${query}`); window.scrollTo({ top: 0 }); };
  const back = () => { if (pushed.current) window.history.back(); else window.history.replaceState(null, "", "/story"); };

  const story = readable.find((s) => s.id === storyId);
  if (story) {
    const nextOne = readable.find((s) => s.id !== story.id && !understood(all[s.id]) && idx(s.id) > idx(story.id)) ?? readable.find((s) => s.id !== story.id && !understood(all[s.id]));
    return <StoryPlayer key={story.id} story={story} next={nextOne} onExit={back} onNext={() => { if (nextOne) { setAsked(nextOne.unit); window.history.replaceState(null, "", `/story?story=${nextOne.id}`); window.scrollTo({ top: 0 }); } }} />;
  }
  const words = pictures && unlocked(pictures) ? pictureWords[pictures] : undefined;
  if (words) {
    return (
      <StagePage current="stories" fixed stage={
        <Stage art="sunny-talk" top={<BackButton onClick={back} />}>
          <StageTitle title="Picture recall" note="See a picture, say the word. Missed words come back." />
        </Stage>
      }>
        <PictureRecall key={pictures} words={words} />
      </StagePage>
    );
  }

  // One unit at a time, starting at the next story to read.
  const shelf = units.filter((u) => pictureWords[u.id] || stories.some((s) => s.unit === u.id));
  const at = Math.max(0, shelf.findIndex((u) => u.id === (asked ?? nextUp?.unit ?? open.at(-1)?.id)));
  const unit = shelf[at];
  const list = stories.filter((s) => s.unit === unit.id);
  const locked = !unlocked(unit.id);
  const step = (by: 1 | -1) => startTransition(() => { addTransitionType(by > 0 ? "turn-next" : "turn-prev"); setAsked(shelf[at + by].id); });
  const boxes = list.length + (pictureWords[unit.id] ? 1 : 0);
  // Four boxes go two to a row; with fewer, the first ones get a row of their own.
  const span = (k: number) => (boxes === 4 ? spans[k] : boxes === 3 && k > 0 ? spans[k - 1] : "col-span-5");
  /** The people in the story: the hero and whoever they talk to in a box as wide as the row, otherwise just the other one. */
  const pictureFor = (s: Story, k: number): string | [string, string] => {
    const face = (who: string, mood: string) => `/cast/${storyVoices[who] ?? "maya"}-${mood}.webp`;
    const other = s.lines.find((l) => l.who !== s.hero)?.who ?? s.hero;
    return span(k) === "col-span-5" ? [face(s.hero, "talk"), face(other, "happy")] : face(other, k === 1 ? "talk" : "happy");
  };

  return (
    <StagePage current="stories" fill fixed stage={
      <Stage art="sunny-read">
        <StageTitle title="Stories" note="Little plays made from the phrases you’ve learned. Follow the story, then play a part in it." />
        <p className="mt-3 font-bold lg:mt-5 lg:text-lg">{done} of {readable.length} understood{tried.length > 0 && ` · ${avg}% average`}</p>
      </Stage>
    }>
      <section aria-labelledby="unit" className="flex flex-1 flex-col">
        <div className="flex items-center gap-2.5">
          <div className="min-w-0 flex-1" aria-live="polite">
            <p className="font-bold text-ink-muted">Unit {unit.id}</p>
            <h2 id="unit" className="font-display text-3xl leading-tight text-balance">{unit.title}</h2>
          </div>
          <button type="button" aria-label="Previous unit" disabled={at === 0} onClick={() => step(-1)} className={roundButton}><Icon name="back" size={22} /></button>
          <button type="button" aria-label="Next unit" disabled={at === shelf.length - 1} onClick={() => step(1)} className={roundButton}><Icon name="back" size={22} className="rotate-180" /></button>
        </div>
        <p className="mt-1 text-ink-muted">{locked ? <><Icon name="lock" size={14} className="mr-1 inline" />Finish the earlier units to open these.</> : nextUp ? "Pick a story." : "You’ve understood every story so far. Finish a checkpoint to open more."}</p>
        <Turn id={unit.id}>
          <div className="mt-4 grid grid-cols-5 gap-3 sm:gap-4 lg:flex-1 lg:auto-rows-fr">
            {list.map((s, k) => {
              const x = all[s.id];
              const tag = understood(x) ? `✓ ${x.best}%` : s.id === nextUp?.id ? "Up next" : x && x.best >= 0 ? `Best ${x.best}%` : undefined;
              return <PictureButton key={s.id} span={span(k)} picture={pictureFor(s, k)} title={s.title} blurb={s.intro} tag={tag} disabled={locked} onClick={() => openAt(`story=${s.id}`, s.unit)} />;
            })}
            {pictureWords[unit.id] && <PictureButton span={span(boxes - 1)} picture="/cast/sunny-think.webp" title="Picture recall" blurb={`See it, say it. ${pictureWords[unit.id].length} words.`} disabled={locked} onClick={() => openAt(`pictures=${unit.id}`, unit.id)} />}
          </div>
        </Turn>
        <div className="mt-4 flex min-h-10 items-center lg:mt-3">
          {confirm ? <span className="flex items-center gap-2"><Button variant="ghost" size="md" onClick={() => setConfirm(false)}>Cancel</Button><Button variant="danger" size="md" onClick={() => { resetStories(); setConfirm(false); }}>Yes, clear reading progress</Button></span>
            : <button type="button" onClick={() => setConfirm(true)} className="text-sm font-bold text-ink-muted underline">Reset reading progress</button>}
        </div>
      </section>
    </StagePage>
  );
}
