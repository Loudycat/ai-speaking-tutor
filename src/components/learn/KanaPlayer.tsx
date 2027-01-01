"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { usePreloadCast } from "@/components/buddy/Cast";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { readingOf, soundOf, type KanaStep } from "@/lib/courses/ja/kana";
import { kanaStrokes } from "@/lib/courses/ja/kanaStrokes";
import { cx } from "@/lib/cx";
import { afterTurn, canWrite, judgeStroke, kanaRound, nextLetters, RETRIES, SQUARE, strokePoints, withoutWriting, type KanaTurn, type Point, type Verdict } from "@/lib/kanaRound";
import { readKana, recordKana, useKana } from "@/lib/kanaStore";
import { useOpenPractice } from "@/lib/practiceClock";
import { sfx } from "@/lib/sfx";
import { ProgressBar } from "./LessonStep";
import { Foot, Frame, Go, Tool, Top, useVoice, type VoiceControl } from "./Player";
import { Asks, Beside } from "./Scene";

type Script = KanaStep["script"];
const headline = "font-display text-4xl leading-[1.08] text-balance lg:text-5xl";
const question = "font-display text-2xl leading-tight text-balance sm:text-4xl";
const below = "mx-auto flex w-full max-w-[840px] flex-col items-center px-4 pt-5 sm:px-6";

/** One round with a few letters: meet and trace the new ones, tell them by ear, read them, and write them from memory. */
export function KanaPlayer({ script, now, today, onExit }: { script: Script; /** The letters that go with the learner's unit. */ now: KanaStep[]; today: string; onExit: () => void }) {
  usePreloadCast();
  const voice = useVoice();
  const practice = useOpenPractice(true);
  const [writing, setWriting] = useState(true);
  const build = () => { const letters = nextLetters(script, now, readKana(), today); return { letters, turns: kanaRound(letters, readKana(), writing) }; };
  const [{ letters, turns: planned }, setRound] = useState(build);
  const [turns, setTurns] = useState(planned);
  const [missed, setMissed] = useState<string[]>([]);
  const [count, setCount] = useState(0); // answers so far: a letter that comes straight back starts afresh

  const turn = turns.at(0);
  const top = <Top leave="Leave the practice" onExit={onExit}><ProgressBar title="Your round" progress={planned.length ? 1 - turns.length / planned.length : 1} className="bg-[color-mix(in_srgb,var(--color-ink)_14%,transparent)]" /></Top>;

  const answer = (ok: boolean) => {
    if (!turn) return;
    practice.log();
    const slipped = !ok && turn.again === 0 && !missed.includes(turn.kana) ? [...missed, turn.kana] : missed;
    setMissed(slipped);
    if (turn.last) recordKana(turn.kana, !slipped.includes(turn.kana));
  };
  const next = (ok: boolean) => {
    voice.stop();
    const left = afterTurn(turns, ok);
    setTurns(left);
    setCount(count + 1);
    if (left.length === 0) sfx.win();
  };
  const more = () => { const r = build(); setRound(r); setTurns(r.turns); setMissed([]); setCount(count + 1); };
  const noWriting = () => { voice.stop(); setWriting(false); setTurns(withoutWriting(turns)); setCount(count + 1); };

  if (!turn) return <End letters={letters} missed={missed} voice={voice} top={top} onMore={more} onExit={onExit} />;
  const ask = { turn, voice, top, onAnswer: answer, onNext: next };
  if (turn.k === "hear" || turn.k === "read") return <Choose key={count} {...ask} />;
  return <Write key={count} {...ask} script={script} pad={writing && canWrite(turn.kana)} onCantWrite={noWriting} />;
}

type Ask = { turn: KanaTurn; voice: VoiceControl; top: ReactNode; onAnswer: (ok: boolean) => void; onNext: (ok: boolean) => void };

/* ---------- which one is it? ---------- */

/** Hear a sound and find its letter, or see a letter and find its sound. */
function Choose({ turn: { k, kana, options, again }, voice, top, onAnswer, onNext }: Ask) {
  const [picked, setPicked] = useState<string | null>(null);
  const ok = picked === kana, byEar = k === "hear";
  const hear = (letter: string, then?: () => void) => voice.say("maya", soundOf(letter), { slow: true, aside: true }, then);
  const first = useRef(() => { if (byEar) voice.soon(350, () => hear(kana)); });
  useEffect(() => { first.current(); }, []);

  const pick = (letter: string) => {
    if (picked) { hear(letter); return; }
    const right = letter === kana;
    setPicked(letter);
    onAnswer(right);
    if (right) { sfx.right(); if (byEar) voice.soon(1100, () => onNext(true)); else voice.soon(500, () => hear(kana, () => onNext(true))); return; }
    sfx.miss();
    // Both sounds, one after the other, so the ear can find the difference.
    voice.soon(800, () => hear(kana, () => hear(letter)));
  };

  return (
    <Frame long scene={
      <Asks voice="maya" tone="butter" mood={!picked ? (byEar ? "listen" : "talk") : ok ? "happy" : "think"} top={top}>
        {byEar ? (
          <>
            <h1 id="ask" className={question}>{again ? "Once more: which one is it?" : "Which letter did you hear?"}</h1>
            <Button size="lg" variant="secondary" onClick={() => hear(kana)} className="mt-3"><Icon name="play" size={18} /> Hear it again</Button>
          </>
        ) : (
          <>
            <h1 id="ask" className="text-lg text-ink-muted">{again ? "Once more: how does it sound?" : "How does it sound?"}</h1>
            <p lang="ja" className="text-[4.5rem] leading-[1.15] whitespace-nowrap sm:text-[6.5rem] short:sm:text-[4.5rem]">{kana}</p>
          </>
        )}
      </Asks>
    } foot={<Foot low right={<Go key={picked ? "go" : "wait"} autoFocus={!!picked} disabled={!picked} onClick={() => onNext(ok)}>Continue</Go>} />}>
      <div className={below}>
        <div role="group" aria-labelledby="ask" className="grid w-full grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-5">
          {options.map((o) => {
            const it = !!picked && o === kana, wrong = picked === o && !it;
            return (
              <button key={o} type="button" onClick={() => pick(o)} aria-label={picked ? `Hear ${readingOf(o)}` : undefined}
                className={cx("flex min-h-28 min-w-0 flex-col items-center justify-center rounded-[24px] border-2 px-2 py-3 text-center shadow-[4px_4px_0_var(--ledge)] transition-[translate,box-shadow,background-color] duration-fast active:translate-x-[3px] active:translate-y-[3px] active:shadow-none sm:min-h-36 short:min-h-24",
                  it ? "border-success bg-success-soft text-success [--ledge:color-mix(in_srgb,var(--color-success)_45%,var(--color-surface))]" : wrong ? "border-warning bg-warning-soft text-warning [--ledge:color-mix(in_srgb,var(--color-warning)_45%,var(--color-surface))]" : "border-line bg-surface [--ledge:var(--color-line)] hover:bg-surface-2")}>
                {byEar ? <span lang="ja" className="text-[3.25rem] leading-tight whitespace-nowrap sm:text-[4rem]">{o}</span> : <span className="font-display text-4xl leading-tight sm:text-5xl">{readingOf(o)}</span>}
                {/* After the answer every box shows its other half too. */}
                {picked && <span className="text-lg leading-tight">{byEar ? readingOf(o) : <span lang="ja">{o}</span>}</span>}
              </button>
            );
          })}
        </div>
        <p role="status" className={cx("min-h-14 pt-4 text-center font-bold sm:text-lg", ok ? "text-success" : "text-warning")}>
          {picked && (ok ? <>Yes, <span lang="ja">{kana}</span> is “{readingOf(kana)}”.</> : <><span lang="ja">{kana}</span> is “{readingOf(kana)}”. Tap the boxes to compare them.</>)}
        </p>
      </div>
    </Frame>
  );
}

/* ---------- meet it, or write it ---------- */

/** After this many misses on one stroke, the stroke is shown. */
const SHOW_AFTER = 2;
const hint: Record<Exclude<Verdict, "right">, string> = {
  backwards: "Right line, other direction. Start from the other end.",
  later: "That stroke comes later. Another one is first.",
  wrong: "Not quite. Try that stroke again.",
};

/** A letter on a square. "meet": a new one, traced over its lines. "write": from memory, with the lines only as help. */
function Write({ turn: { k, kana, again }, script, voice, top, pad, onAnswer, onNext, onCantWrite }: Ask & { script: Script; /** Draw it. Otherwise it is only shown and heard. */ pad: boolean; onCantWrite: () => void }) {
  const meet = k === "meet";
  const paths = kanaStrokes[kana] ?? [], strokes = useMemo(() => (kanaStrokes[kana] ?? []).map(strokePoints), [kana]);
  const [at, setAt] = useState(0); // the stroke whose turn it is
  const [misses, setMisses] = useState(0); // on this stroke
  const [helped, setHelped] = useState(false);
  const [told, setTold] = useState<Exclude<Verdict, "right"> | null>(null);
  const done = !pad || at >= strokes.length, ok = meet || !helped;
  const hear = (then?: () => void) => voice.say("maya", soundOf(kana), { slow: true }, then);
  const first = useRef(() => voice.soon(350, () => hear()));
  useEffect(() => { first.current(); }, []);

  const draw = (line: Point[]) => {
    const verdict = judgeStroke(line, strokes, at);
    if (verdict !== "right") {
      setTold(verdict);
      setMisses(misses + 1);
      if (misses + 1 >= SHOW_AFTER) setHelped(true);
      return;
    }
    setTold(null);
    setMisses(0);
    setAt(at + 1);
    if (at + 1 < strokes.length) return;
    onAnswer(ok);
    if (ok) sfx.right();
    voice.soon(500, () => hear(ok ? () => onNext(true) : undefined));
  };
  const show = () => { setHelped(true); setMisses(SHOW_AFTER); };
  const on = () => { if (!pad) onAnswer(true); onNext(ok); };

  const said = readingOf(kana), line = meet || misses >= SHOW_AFTER;
  const status = done ? (!pad ? null : ok ? "That’s it." : again < RETRIES ? "There it is. It comes back once more." : "There it is.")
    : told && !(line && told === "wrong") ? hint[told]
    : line && !meet ? "Start at the dot and follow the line."
    : at === 0 ? (meet ? "Start at the dot and follow the line." : `${strokes.length} stroke${strokes.length === 1 ? "" : "s"}.`)
    : `Good. Now stroke ${at + 1} of ${strokes.length}.`;

  return (
    <Frame long scene={
      <Asks voice="maya" tone="butter" mood={done && pad ? "happy" : "talk"} top={top}>
        <h1 className={question}>{meet ? <>This is “{said}”</> : <>{again ? "Once more: write" : "Write"} “{said}”</>}</h1>
        <p className="mt-1 text-lg text-ink-muted max-sm:text-base">{meet ? (pad ? "Trace it, stroke by stroke." : kana.length > 1 ? <span>The big <span lang="ja">{kana[0]}</span> and the small <span lang="ja">{kana[1]}</span> are said in one beat.</span> : "Look at it and listen.") : `In ${script}, from memory.`}</p>
      </Asks>
    } foot={<Foot low left={<><Tool icon="play" label="Hear it" onClick={() => hear()} />{!meet && !done && <Tool icon="hint" label="Show me" disabled={line} onClick={show} />}</>}
      right={<Go key={done ? "go" : "wait"} autoFocus={done} disabled={!done} onClick={on}>Continue</Go>} />}>
      <div className={below}>
        {pad
          ? <Pad paths={paths} at={at} guide={meet} line={line} label={`Draw ${said} here`} onDraw={draw} />
          : <p lang="ja" className="grid aspect-square w-[min(100%,38dvh)] min-w-52 place-items-center rounded-[26px] border-2 border-line bg-surface text-[min(8rem,18dvh)] leading-none whitespace-nowrap">{kana}</p>}
        <p role="status" className={cx("min-h-8 pt-3 text-center font-bold text-balance sm:text-lg", done && pad ? (ok ? "text-success" : "text-warning") : told && "text-warning")}>{status}</p>
        {pad && !done && <button type="button" onClick={onCantWrite} className="min-h-11 text-ink-muted underline underline-offset-4">I can’t write now</button>}
      </div>
    </Frame>
  );
}

/** The square to write on. A stroke that was right turns into the clean one. */
function Pad({ paths, at, guide, line, label, onDraw }: { paths: string[]; at: number; /** The whole letter shows through. */ guide: boolean; /** The stroke whose turn it is shows itself. */ line: boolean; label: string; onDraw: (line: Point[]) => void }) {
  const [mine, setMine] = useState<Point[]>([]);
  const drawing = useRef<Point[] | null>(null);
  const point = (e: PointerEvent<SVGSVGElement>): Point => { const b = e.currentTarget.getBoundingClientRect(); return { x: ((e.clientX - b.left) / b.width) * SQUARE, y: ((e.clientY - b.top) / b.height) * SQUARE }; };
  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (at >= paths.length || drawing.current || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current = [point(e)];
    setMine(drawing.current);
  };
  const move = (e: PointerEvent<SVGSVGElement>) => { if (drawing.current) { drawing.current = [...drawing.current, point(e)]; setMine(drawing.current); } };
  const up = () => { const drawn = drawing.current; drawing.current = null; setMine([]); if (drawn) onDraw(drawn); };
  const start = paths[at] && strokePoints(paths[at])[0];
  return (
    <svg viewBox={`0 0 ${SQUARE} ${SQUARE}`} role="img" aria-label={label} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drawing.current = null; setMine([]); }}
      className="aspect-square w-[min(100%,calc(100dvh-31.5rem))] min-w-60 sm:w-[min(100%,calc(100dvh-34.5rem))] cursor-crosshair touch-none rounded-[26px] border-2 border-line bg-surface select-none">
      <path d={`M${SQUARE / 2} 6V${SQUARE - 6}M6 ${SQUARE / 2}H${SQUARE - 6}`} className="stroke-line" strokeWidth={0.7} strokeDasharray="2.5 2.5" fill="none" />
      <g fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth={6}>
        {guide && paths.slice(at).map((d, i) => <path key={i + at} d={d} className="stroke-line" />)}
        {paths.slice(0, at).map((d, i) => <path key={i} d={d} className="stroke-ink" />)}
        {line && paths[at] && <path key={`line-${at}`} d={paths[at]} pathLength={1} className="animate-stroke stroke-[color-mix(in_srgb,var(--color-primary)_45%,var(--color-surface))]" />}
        {mine.length > 1 && <polyline points={mine.map((p) => `${p.x},${p.y}`).join(" ")} className="stroke-primary" />}
      </g>
      {line && start && mine.length === 0 && <circle cx={start.x} cy={start.y} r={3.6} className="fill-primary" />}
    </svg>
  );
}

/* ---------- the end of a round ---------- */

const STAND = ["", "Met", "Going well", "You know it"];

function End({ letters, missed, voice, top, onMore, onExit }: { letters: string[]; missed: string[]; voice: VoiceControl; top: ReactNode; onMore: () => void; onExit: () => void }) {
  const stats = useKana(), right = letters.length - missed.length;
  return (
    <Frame long="stage" scene={
      <Beside tone="butter" picture={{ src: `/cast/maya-${missed.length ? "happy" : "cheer"}.webp`, w: 512, h: 512 }} top={top}>
        <h1 className={headline}>{missed.length === 0 ? `All ${letters.length} letters right` : `${right} of ${letters.length} right the first time`}</h1>
        <p className="mt-2 text-lg text-pretty lg:text-xl">{missed.length === 0 ? "You know a letter once you still remember it on another day." : "The others come first in your next round."}</p>
      </Beside>
    } foot={<Foot left={<Tool icon="replay" label="Another round" onClick={onMore} />} right={<Go autoFocus onClick={onExit}>Done</Go>} />}>
      <ul aria-label="The letters of this round" className="mx-auto grid w-full max-w-[840px] grid-cols-3 gap-2.5 px-4 pt-6 pb-2 sm:grid-cols-5 sm:px-6">
        {letters.map((k) => (
          <li key={k}>
            <button type="button" onClick={() => voice.say("maya", soundOf(k), { slow: true, aside: true })} className={cx("flex w-full flex-col items-center rounded-[20px] px-2 py-2.5", missed.includes(k) ? "bg-warning-soft" : "bg-success-soft")}>
              <span lang="ja" className="text-4xl leading-tight whitespace-nowrap">{k}</span>
              <b>{readingOf(k)}</b>
              <span className="text-[0.9375rem] leading-tight text-ink-muted">{STAND[stats[k]?.level ?? 0]}</span>
            </button>
          </li>
        ))}
      </ul>
    </Frame>
  );
}
