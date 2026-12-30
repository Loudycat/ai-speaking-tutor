"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/lib/cx";
import type { Voice, Word } from "@/lib/course";
import { activeCourseId, useActiveCourse } from "@/lib/courseStore";
import { listenMessage, scoreSpeech, useListen, type Score } from "@/lib/listen";
import { sfx } from "@/lib/sfx";
import { speakAs, stopSpeaking } from "@/lib/speak";

/* The parts the full-window players (a story, a talk) are made of. The stage itself is in Scene.tsx. */

/** Enough of the words were heard: it goes on by itself. */
const GOOD = 80;

/** Says one thing at a time. Anything newer, and leaving the page, cancels what was to come after it. */
export function useVoice() {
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
export type VoiceControl = ReturnType<typeof useVoice>;

/** Saying a given line out loud: how much of it came through, and what to tell the learner. `onGood` runs a moment after it did. */
export function useSayLine(voice: VoiceControl, { onSaid, onGood }: { onSaid: (score: Score) => void; onGood: () => void }) {
  const { listen, stop, listening, checking } = useListen();
  const [result, setResult] = useState<Score | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const good = !!result && result.score >= GOOD;
  const record = async (line: string) => {
    voice.stop();
    setProblem(null);
    const r = await listen();
    if (!r.ok) { setProblem(listenMessage[r.reason]); return; }
    const s = scoreSpeech(line, r.alternatives, activeCourseId());
    setResult(s);
    onSaid(s);
    if (s.score >= GOOD) { sfx.right(); voice.soon(1300, onGood); } else sfx.miss();
  };
  const clear = () => { setResult(null); setProblem(null); };
  const status = listening ? "Listening…" : checking ? "Checking…" : problem ?? (!result ? null : good ? "Great, that came through." : result.score > 0 ? "Try the underlined words once more." : "I didn’t catch that. Listen, then try again.");
  return { record, stop, clear, listening, checking, busy: listening || checking, result, good, status };
}

/** What the button for a line's meaning is called. The English course says it in simpler English. */
export const helpName = (course: string) => (course === "en" ? "Meaning" : "English");

/**
 * One screen of the player: the stage, then what goes with it, then the buttons, which stay in reach. It fills the
 * window, and the people on the stage shrink to fit. `long`: what goes with the stage may need scrolling. With "stage" the stage still
 * takes all the room that is left over, otherwise they share it.
 */
export function Frame({ scene, children, foot, long }: { scene: ReactNode; children?: ReactNode; foot?: ReactNode; long?: boolean | "stage" }) {
  return <main className={cx("flex flex-col", long ? "min-h-dvh" : "h-dvh")}>{scene}{children && <div className={cx("shrink-0", long === true && "flex-1")}>{children}</div>}{foot}</main>;
}

/** Across the top of the stage: the way out, then what the learner is working towards. */
export function Top({ leave, onExit, children }: { /** What the way out does, read out loud. */ leave: string; onExit: () => void; children?: ReactNode }) {
  return (
    <header className="relative z-10 shrink-0 pt-[var(--safe-top)]">
      <div className="mx-auto flex h-16 w-full max-w-[1040px] items-center gap-3 px-4 sm:h-20 sm:gap-5 sm:px-6">
        <button type="button" onClick={onExit} aria-label={leave} className="grid size-11 shrink-0 place-items-center rounded-full bg-surface text-accent-ink"><Icon name="close" size={22} /></button>
        {children}
      </div>
    </header>
  );
}

export function Foot({ left, mid, right, low }: { left?: ReactNode; /** One big button in the middle: the microphone. */ mid?: ReactNode; right: ReactNode; /** No higher than its buttons in a short window, for a screen that needs the room. */ low?: boolean }) {
  return (
    <footer className="sticky bottom-0 z-10 shrink-0 bg-bg pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      {mid ? (
        <div className="mx-auto grid min-h-28 w-full max-w-[1040px] grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 sm:px-6">
          <div className="flex flex-wrap gap-2.5">{left}</div>{mid}<div className="flex justify-end">{right}</div>
        </div>
      ) : (
        <div className={cx("mx-auto flex w-full max-w-[1040px] flex-col gap-3.5 px-4 sm:min-h-28 sm:flex-row sm:items-center sm:justify-between sm:px-6", low && "short:sm:min-h-0")}>
          <div className="flex flex-wrap gap-2 sm:gap-2.5">{left}</div>{right}
        </div>
      )}
    </footer>
  );
}

/** The one main button of a screen. */
export const Go = (props: Parameters<typeof Button>[0]) => <Button size="xl" {...props} className="w-full shrink-0 sm:w-auto sm:min-w-52" />;

export function Tool({ icon, label, on, bare, disabled, onClick }: { icon: Parameters<typeof Icon>[0]["name"]; label: string; /** A switch: on or off. */ on?: boolean; /** Only the picture. */ bare?: boolean; disabled?: boolean; onClick: () => void }) {
  return <Button variant={on ? "soft" : "secondary"} size="lg" disabled={disabled} aria-pressed={on} aria-label={bare ? label : undefined} onClick={onClick} className={cx("max-sm:gap-1.5 max-sm:px-2", bare ? "max-sm:w-11" : "max-sm:flex-1")}><Icon name={icon} size={20} />{!bare && label}</Button>;
}

/** The big microphone. It listens, and a second tap ends the answer early. */
export function MicButton({ label, listening, checking, disabled, onStart, onStop }: { /** What it's for, read out loud. */ label: string; listening: boolean; checking: boolean; disabled?: boolean; onStart: () => void; onStop: () => void }) {
  const busy = listening || checking;
  return (
    <button type="button" autoFocus onClick={busy ? onStop : onStart} disabled={checking || disabled} aria-label={listening ? "Stop listening" : label}
      className={cx("grid size-20 place-items-center rounded-full bg-primary text-on-primary shadow-[4px_4px_0_#4a24a6] transition-[translate,box-shadow] duration-fast active:translate-x-[3px] active:translate-y-[3px] active:shadow-none disabled:opacity-60 sm:size-24", busy && "animate-pulse")}>
      <Icon name={listening ? "stop" : "mic"} size={42} />
    </button>
  );
}

/** What someone says, in big letters: smaller ones for a long line. Who says it can be seen on the stage, so here that is only read out. */
export function Said({ who, long, children }: { who: string; long?: boolean; children: ReactNode }) {
  return <p aria-live="polite" className={cx("font-bold text-balance", long ? "text-xl leading-snug sm:text-[1.7rem] sm:leading-[1.3]" : "text-2xl leading-snug sm:text-[2.35rem] sm:leading-[1.25]")}><span className="sr-only">{who}: </span>{children}</p>;
}

/** What the learner should have said, with the words that didn't come through underlined. */
export function Heard({ words, className }: { words: { word: string; heard: boolean }[]; className: string }) {
  return words.map((w, k) => <span key={k}><span className={cx(!w.heard && `underline decoration-wavy decoration-2 underline-offset-4 ${className}`)}>{w.word}</span> </span>);
}

/** Words with their meaning: tap one to hear it, or put it in the review. */
export function WordChips({ words, saved, onSave, onHear, className }: { words: Word[]; saved: string[]; onSave: (w: Word) => void; onHear: (w: Word) => void; className?: string }) {
  const lang = useActiveCourse().meta.htmlLang;
  return (
    <ul className={cx("flex flex-wrap gap-2", className)}>
      {words.map((w) => (
        <li key={w.es} className="flex items-center gap-1 rounded-full bg-surface-2 py-0.5 pr-1 pl-4">
          <button type="button" onClick={() => onHear(w)} className="flex min-h-10 items-center gap-2 text-left"><b lang={lang}>{w.es}</b><span className="text-ink-muted">{w.en}</span></button>
          {saved.includes(w.es)
            ? <span className="grid size-10 place-items-center text-success"><Icon name="check" size={18} strokeWidth={3} label="Saved" /></span>
            : <button type="button" aria-label={`Save ${w.es} to review`} onClick={() => onSave(w)} className="grid size-10 place-items-center rounded-full text-accent-ink hover:bg-primary-soft"><Icon name="plus" size={18} /></button>}
        </li>
      ))}
    </ul>
  );
}
