"use client";

import { useState, type ReactNode } from "react";
import { usePreloadCast, type CastMood } from "@/components/buddy/Cast";
import { Button } from "@/components/ui/Button";
import { cx } from "@/lib/cx";
import { useActiveCourse } from "@/lib/courseStore";
import { listenMessage, scoreSpeech, useCanListen, useListen, type Score } from "@/lib/listen";
import { useOnline } from "@/lib/online";
import { useOpenPractice } from "@/lib/practiceClock";
import { finishReview, removeCard, reviewCard, type Card } from "@/lib/progressStore";
import { after, RETRIES, startRound, type Turn } from "@/lib/reviewRound";
import { sfx } from "@/lib/sfx";
import { useSpeakingPause } from "@/lib/speakingPause";
import { ProgressBar } from "./LessonStep";
import { Foot, Frame, Go, Heard, MicButton, Tool, Top, useVoice, type VoiceControl } from "./Player";
import { Beside, Bubble } from "./Scene";
import { CantSpeakButton, SpeakingPaused } from "./ui";

const momo = (mood: CastMood | "trophy" | "ready") => ({ src: `/cast/momo-${mood}.webp`, w: 512, h: 512 });
const headline = "font-display text-4xl leading-[1.08] text-balance lg:text-5xl";
/** Heard well enough to count as said. */
const GOOD = 80;
const FROM: Record<string, string> = { fix: "From free talk", star: "A translation you starred", sound: "From the Sound clinic", story: "From a story", manual: "You added this" };

/** One round of the review with Momo: say each phrase from memory. The missed ones come back before the round ends. */
export function ReviewPlayer({ cards, waiting, onExit }: { /** The phrases of this round. They are fixed when it starts. */ cards: () => Card[]; /** How many are due right now. */ waiting: number; onExit: () => void }) {
  usePreloadCast();
  const voice = useVoice();
  const practice = useOpenPractice(true);
  const [turns, setTurns] = useState(() => startRound(cards()));
  const [size, setSize] = useState(turns.length);
  const [missed, setMissed] = useState<Card[]>([]);
  const [count, setCount] = useState(0); // answers so far: a phrase that comes straight back starts afresh

  const now = turns.at(0);
  const top = <Top leave="Leave the review" onExit={onExit}><ProgressBar title="Your review" progress={size ? 1 - new Set(turns.map((t) => t.card.es)).size / size : 1} className="bg-[color-mix(in_srgb,var(--color-ink)_14%,transparent)]" /></Top>;

  const go = (left: Turn[]) => {
    voice.stop();
    practice.log();
    setTurns(left);
    setCount(count + 1);
    if (left.length === 0) { finishReview(0); sfx.win(); }
  };
  const rate = (ok: boolean) => {
    if (!now) return;
    if (now.again === 0) {
      reviewCard(now.card.es, ok);
      if (!ok) setMissed([...missed, now.card]);
    }
    go(after(turns, ok));
  };
  const remove = () => { if (now) { removeCard(now.card.es); setMissed(missed.filter((c) => c.es !== now.card.es)); go(turns.filter((t) => t.card.es !== now.card.es)); } };
  const more = () => { const next = startRound(cards()); setTurns(next); setSize(next.length); setMissed([]); };

  if (now) return <Ask key={count} turn={now} voice={voice} top={top} onRate={rate} onRemove={remove} />;
  return <End size={size} missed={missed} waiting={waiting} voice={voice} top={top} onMore={more} onExit={onExit} />;
}

/** One phrase: Momo asks for it in English, the learner says it, then sees and hears it. */
function Ask({ turn: { card, again }, voice, top, onRate, onRemove }: { turn: Turn; voice: VoiceControl; top: ReactNode; onRate: (ok: boolean) => void; onRemove: () => void }) {
  const { meta: { htmlLang: lang, language } } = useActiveCourse();
  const { listen, stop, listening, checking } = useListen();
  const canListen = useCanListen(), { paused } = useSpeakingPause(), online = useOnline();
  const canSpeak = canListen && !paused && online;
  const [shown, setShown] = useState(false);
  const [first, setFirst] = useState<Score | null>(null); // said from memory
  const [last, setLast] = useState<Score | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const busy = listening || checking, knew = !!first && first.score >= GOOD, came = !!last && last.score >= GOOD;

  const hear = (slow?: boolean) => voice.say("maya", card.es, { slow, aside: true });
  const show = () => { setShown(true); setProblem(null); hear(); };
  const record = async () => {
    voice.stop();
    setProblem(null);
    const r = await listen();
    if (!r.ok) { setProblem(listenMessage[r.reason]); return; }
    const s = scoreSpeech(card.es, r.alternatives, lang);
    setLast(s);
    if (!shown) { setFirst(s); setShown(true); }
    if (s.score >= GOOD) sfx.right(); else sfx.miss();
    if (!shown) voice.soon(900, () => hear());
  };

  const status = listening ? "Listening…" : checking ? "Checking…" : problem
    ?? (!shown ? (canSpeak ? `Say it in ${language}.` : null)
      : knew ? "You remembered it."
      : came ? (again < RETRIES ? "There it is. It comes back once more, to make it stick." : "There it is.")
      : last ? "Not quite. Listen, then say it once more."
      : "Did you have it?");
  const about = again > 0 ? "Once more" : card.stage === 0 && card.misses > 0 ? "Missed last time" : card.source ? FROM[card.source] : undefined;
  const long = card.en.length > 34 || card.es.length > 34;

  return (
    <Frame long="stage" scene={
      <Beside tone="butter" picture={momo(listening ? "listen" : knew || came ? "cheer" : last ? "think" : "talk")} top={top}>
        {about && <p className="mb-2.5 max-lg:text-center"><span className="inline-block rounded-full bg-surface px-3.5 py-0.5 font-bold">{about}</span></p>}
        <Bubble short>
          <p className={cx(shown ? "text-lg" : "sr-only", "text-ink-muted")}>{shown ? card.en : "How do you say"}</p>
          <p className={cx("font-display leading-tight text-balance", long ? "text-2xl sm:text-4xl" : "text-3xl sm:text-5xl")}>
            {!shown ? card.en : <span lang={lang}>{last && !came ? <Heard words={last.words} className="decoration-warning" /> : card.es}</span>}
          </p>
        </Bubble>
      </Beside>
    } foot={!shown ? (
      <Foot mid={canSpeak && <MicButton label={`Say it in ${language}`} listening={listening} checking={checking} onStart={() => void record()} onStop={stop} />}
        right={canSpeak ? <Button variant="ghost" size="xl" disabled={busy} onClick={show} className="max-sm:px-2">Show me</Button> : <Go autoFocus onClick={show}>Show me</Go>} />
    ) : first ? (
      <Foot left={<Hearing busy={busy} hear={hear} />}
        mid={!knew && canSpeak && <MicButton label={`Say ${card.es}`} listening={listening} checking={checking} onStart={() => void record()} onStop={stop} />}
        right={<Button size="xl" autoFocus={knew} disabled={busy} onClick={() => onRate(knew)} className={cx("max-sm:px-4", knew && "w-full sm:w-auto sm:min-w-52")}>Continue</Button>} />
    ) : (
      <Foot left={<Hearing busy={busy} hear={hear} />}
        right={<div className="flex gap-2.5"><Button variant="secondary" size="xl" onClick={() => onRate(false)} className="flex-1 sm:min-w-36">Not yet</Button><Button size="xl" autoFocus onClick={() => onRate(true)} className="flex-1 sm:min-w-36">I knew it</Button></div>} />
    )}>
      <div className="mx-auto flex min-h-28 w-full max-w-[680px] flex-col items-center gap-1.5 px-5 pt-5 text-center">
        <p role="status" className={cx("font-bold text-balance sm:text-lg", knew || came ? "text-success" : last && !busy && "text-warning")}>{status}</p>
        {!shown && !canSpeak && (canListen ? <SpeakingPaused note="Say it in your head, then look." className="w-full" /> : <p className="text-ink-muted">Say it out loud on your own, then look.</p>)}
        {!shown && canSpeak && !busy && <CantSpeakButton />}
        {shown && first && !knew && !busy && <button type="button" onClick={() => onRate(true)} className="min-h-11 font-bold text-accent-ink underline underline-offset-4">I did say it right</button>}
        {shown && card.why && <p className="text-ink-muted text-balance">{card.why}</p>}
        {shown && card.source && card.source !== "lesson" && !busy && <button type="button" onClick={onRemove} className="min-h-11 text-sm text-ink-muted underline underline-offset-4">Take it out of my review</button>}
      </div>
    </Frame>
  );
}

const Hearing = ({ busy, hear }: { busy: boolean; hear: (slow?: boolean) => void }) => <><Tool icon="play" label="Hear it" disabled={busy} onClick={() => hear()} /><Tool icon="speed" label="Slow" disabled={busy} onClick={() => hear(true)} /></>;

function End({ size, missed, waiting, voice, top, onMore, onExit }: { size: number; missed: Card[]; waiting: number; voice: VoiceControl; top: ReactNode; onMore: () => void; onExit: () => void }) {
  const lang = useActiveCourse().meta.htmlLang;
  const knew = size - missed.length;
  return (
    <Frame long="stage" scene={
      <Beside tone="butter" picture={momo(size > 0 ? "trophy" : "ready")} top={top}>
        <h1 className={headline}>{size === 0 ? "Nothing to review" : missed.length === 0 ? "You remembered them all" : `You remembered ${knew} of ${size}`}</h1>
        <p className="mt-2 text-lg text-pretty lg:text-xl">{size === 0 ? "Come back tomorrow, or after your next lesson." : missed.length === 0 ? "They come back later, just before you would forget them." : "The others come back tomorrow."}{waiting > 0 && ` ${waiting} more ${waiting === 1 ? "is" : "are"} waiting, now or another day.`}</p>
      </Beside>
    } foot={<Foot left={waiting > 0 && <Tool icon="replay" label="Another round" onClick={onMore} />} right={<Go autoFocus onClick={onExit}>Done</Go>} />}>
      {missed.length > 0 && (
        <section aria-labelledby="missed" className="mx-auto w-full max-w-[1040px] px-5 pt-6 pb-2 sm:px-6">
          <h2 id="missed" className="font-bold">Back tomorrow</h2>
          <ul className="mt-2.5 flex flex-wrap gap-2">
            {missed.map((c) => <li key={c.es}><button type="button" onClick={() => voice.say("maya", c.es, { aside: true })} className="flex min-h-11 flex-wrap items-center gap-x-2 rounded-[22px] bg-surface-2 px-4 py-1.5 text-left"><b lang={lang}>{c.es}</b><span className="text-ink-muted">{c.en}</span></button></li>)}
          </ul>
        </section>
      )}
    </Frame>
  );
}
