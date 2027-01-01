"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePreloadCast, type CastMood } from "@/components/buddy/Cast";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/lib/cx";
import type { Drill, Word } from "@/lib/course";
import { useActiveCourse } from "@/lib/courseStore";
import { listenMessage, scoreSpeech, speechEngine, useCanListen, useListen, type Score } from "@/lib/listen";
import { useOnline } from "@/lib/online";
import { isPremium } from "@/lib/plan";
import { useOpenPractice } from "@/lib/practiceClock";
import { addToReview } from "@/lib/progressStore";
import { useOwnVoice } from "@/lib/recorder";
import { sfx } from "@/lib/sfx";
import { findRound, judgeWord, PASS, resultOf, roundFor, trickyRound, type Mark, type Step } from "@/lib/soundRound";
import { markDiagnosed, recordCheck, recordEar, recordSession, recordWord, useSounds } from "@/lib/soundStore";
import { useSpeakingPause } from "@/lib/speakingPause";
import { toWav16k } from "@/lib/wav";
import { ProgressBar } from "./LessonStep";
import { Foot, Frame, Go, Heard, MicButton, Said, Tool, Top, useVoice, WordChips, type VoiceControl } from "./Player";
import { Beside, Bubble } from "./Scene";
import { CantSpeakButton, SpeakingPaused } from "./ui";

/** One sound, the words that keep going wrong, or one word from every sound to find the hard ones. */
export type Round = { k: "sound"; drill: Drill } | { k: "tricky" } | { k: "find" };
type Result = ReturnType<typeof resultOf>;
type Phase =
  /** What the sound is and how to make it. */
  | { k: "meet" }
  | { k: "go"; at: number }
  | { k: "end"; result: Result };

const pip = (mood: CastMood) => ({ src: `/cast/pip-${mood}.webp`, w: 512, h: 512 });
const headline = "font-display text-4xl leading-[1.08] text-balance lg:text-5xl";
/** A missed word comes back once, but a round doesn't get much longer. */
const COME_BACK = 2;

/** One round of the Sound clinic with Pip: meet the sound, hear the difference, say it and compare, see what was tricky. */
export function SoundPlayer({ round, next, onExit, onOpen }: { round: Round; /** The sound to go on with after "find". */ next: Drill; onExit: () => void; onOpen: (drill: string) => void }) {
  usePreloadCast();
  const { drills } = useActiveCourse();
  const sounds = useSounds();
  const voice = useVoice();
  const practice = useOpenPractice(true);
  const canListen = useCanListen(), { paused } = useSpeakingPause(), online = useOnline();
  const canSpeak = canListen && !paused && online;

  const build = () => (round.k === "sound" ? roundFor(round.drill, sounds) : round.k === "tricky" ? trickyRound(drills, sounds) : findRound(drills));
  const [steps, setSteps] = useState(build);
  const [phase, setPhase] = useState<Phase>(round.k === "sound" ? { k: "meet" } : { k: "go", at: 0 });
  const marks = useRef<Record<number, Mark>>({});

  const play = (step: Step) => voice.say(step.k === "hear" ? step.voice : "pip", step.word.es, { aside: step.k === "hear" });
  const go = (list: Step[], at: number) => {
    voice.stop();
    if (at < list.length) {
      setPhase({ k: "go", at });
      voice.soon(350, () => play(list[at]));
      return;
    }
    const result = resultOf(list, marks.current);
    recordSession();
    if (round.k === "find" && result.spoke) markDiagnosed();
    if (round.k === "sound" && result.score !== null) recordCheck(round.drill.id, result.score);
    if (result.score !== null && result.score >= PASS) sfx.win();
    setPhase({ k: "end", result });
  };
  const again = () => { const list = build(); marks.current = {}; setSteps(list); go(list, 0); };
  // A round that starts with a word instead of the sound's own page says that word right away.
  const first = useRef(() => { if (round.k !== "sound" && steps[0]) play(steps[0]); });
  useEffect(() => { first.current(); }, []);

  const top = (progress?: number) => <Top leave="Leave and go back to all sounds" onExit={onExit}>{progress !== undefined && <ProgressBar title={round.k === "sound" ? round.drill.title : "Your round"} progress={progress} className="bg-[color-mix(in_srgb,var(--color-ink)_14%,transparent)]" />}</Top>;

  if (phase.k === "meet" && round.k === "sound") return <Meet drill={round.drill} voice={voice} top={top()} onStart={() => go(steps, 0)} />;
  if (phase.k === "end") return <End round={round} result={phase.result} next={next} voice={voice} top={top(1)} canSpeak={canSpeak} onAgain={again} onExit={onExit} onOpen={onOpen} />;

  const at = phase.k === "go" ? phase.at : 0, step = steps[at];
  if (!step) {
    return (
      <Frame long="stage" foot={<Foot right={<Go autoFocus onClick={onExit}>All sounds</Go>} />} scene={
        <Beside tone="peach" picture={pip("happy")} top={top()}><h1 className={headline}>Nothing tricky right now</h1><p className="mt-2 text-lg">Words that go wrong wait for you here.</p></Beside>
      } />
    );
  }
  const onNext = () => go(steps, at + 1);
  if (step.k === "hear") {
    return <Hear key={at} step={step} voice={voice} top={top(at / steps.length)} onNext={onNext} onPick={(ok) => {
      marks.current[at] = { ok, clean: ok };
      recordEar(step.word.es, ok);
      practice.log();
      if (ok || step.again || steps.filter((s) => s.k === "hear" && s.again).length >= COME_BACK) return;
      const end = steps.findLastIndex((s) => s.k === "hear") + 1;
      setSteps([...steps.slice(0, end), { ...step, again: true }, ...steps.slice(end)]);
    }} />;
  }
  return <Say key={at} step={step} opening={steps[at - 1]?.k !== "say"} voice={voice} top={top(at / steps.length)} canSpeak={canSpeak} onNext={onNext} onSaid={(ok) => {
    const before = marks.current[at];
    // Once it came through, it stays that way.
    marks.current[at] = { ok: before?.ok === true || ok, clean: before ? before.clean : ok !== false };
    if (ok !== "unsure") recordWord(step.word.es, ok);
    practice.log();
  }} />;
}

/* ---------- the sound itself ---------- */

function Meet({ drill, voice, top, onStart }: { drill: Drill; voice: VoiceControl; top: ReactNode; onStart: () => void }) {
  const lang = useActiveCourse().meta.htmlLang;
  const [more, setMore] = useState(false);
  const words = drill.items.find((g) => g.length > 1) ?? drill.items.slice(0, 2).map((g) => g[0]);
  // Heard straight away: the two words, one after the other.
  const start = useRef(() => voice.say("pip", words[0].es, {}, () => { if (words[1]) voice.say("pip", words[1].es); }));
  useEffect(() => { start.current(); }, []);
  return (
    <Frame long="stage" foot={<Foot low left={<Tool icon="hint" label="More about it" on={more} onClick={() => setMore(!more)} />} right={<Go autoFocus onClick={onStart}>Start</Go>} />} scene={
      <Beside tone="peach" picture={pip("talk")} talking={voice.talking} top={top}>
        <Sign drill={drill} className="max-lg:hidden short:hidden" />
        <h1 className={headline}>{drill.title}</h1>
        <p className="mt-1.5 text-lg text-pretty lg:text-xl">{drill.short}</p>
        <ul className="mt-4 flex flex-wrap gap-2.5">
          {words.map((w) => <li key={w.es} className="min-w-0"><Button variant="secondary" size="xl" onClick={() => voice.say("pip", w.es)} className="max-w-full max-sm:px-4"><Icon name="play" size={18} className="shrink-0 text-accent-ink" /><span lang={lang} className="min-w-0 truncate text-xl">{w.es}</span></Button></li>)}
        </ul>
      </Beside>
    }>
      <div className="mx-auto w-full max-w-[1040px] px-5 pt-5 sm:px-6">
        <h2 className="font-bold">How to make it</h2>
        <HowTo drill={drill} className="mt-1.5 lg:grid-cols-3 lg:gap-6" />
        {more && <Opened className="mt-4 grid gap-3 border-t-2 border-line pt-4 pb-2 lg:grid-cols-[2fr_1fr] lg:gap-6"><p>{drill.tip}</p><p><b className="block">A common mistake</b>{drill.mistake}</p></Opened>}
      </div>
    </Frame>
  );
}

/** The letters of a sound, as big as a shop sign. */
export function Sign({ drill, className }: { drill: Drill; className?: string }) {
  const lang = useActiveCourse().meta.htmlLang, n = drill.sign.length;
  return <span aria-hidden="true" lang={lang} className={cx("block font-display leading-[0.95] whitespace-nowrap text-accent-ink", n < 3 ? "text-[7.5rem]" : n === 3 ? "text-[6rem]" : "text-[4.5rem]", className)}>{drill.sign}</span>;
}

const HowTo = ({ drill, className }: { drill: Drill; className?: string }) => <ul className={cx("grid gap-1.5", className)}>{drill.steps.map((t) => <li key={t} className="text-pretty">{t}</li>)}</ul>;

/** Something that just appeared: it scrolls into view, clear of the buttons at the bottom. */
function Opened({ className, children }: { className?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.scrollIntoView({ block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }, []);
  return <div ref={box} className={cx("scroll-mb-40", className)}>{children}</div>;
}

/* ---------- which word was it? ---------- */

function Hear({ step, voice, top, onPick, onNext }: { step: Extract<Step, { k: "hear" }>; voice: VoiceControl; top: ReactNode; onPick: (ok: boolean) => void; onNext: () => void }) {
  const lang = useActiveCourse().meta.htmlLang;
  const [picked, setPicked] = useState<string | null>(null);
  const [now, setNow] = useState<string | null>(null); // the word that is playing, once that is no secret any more
  const right = picked === step.word.es;

  const hear = (w: Word, then?: () => void) => { setNow(w.es); voice.say(step.voice, w.es, { aside: true }, () => { setNow(null); then?.(); }); };
  const pick = (w: Word) => {
    if (picked) { hear(w); return; }
    const ok = w.es === step.word.es;
    setPicked(w.es);
    onPick(ok);
    if (ok) { sfx.right(); voice.soon(1500, onNext); return; }
    sfx.miss();
    // Both words, one after the other, so the ear can find the difference.
    voice.soon(800, () => hear(step.word, () => hear(w)));
  };

  return (
    <Frame long="stage" scene={
      <Beside tone="peach" picture={pip(!picked ? "listen" : right ? "happy" : "think")} top={top}>
        <h1 id="which" className="font-display text-3xl leading-tight text-balance sm:text-4xl lg:text-5xl lg:leading-[1.08]">{step.again ? "Once more: which word is it?" : "Which word did you hear?"}</h1>
        <div className="mt-3 flex gap-2.5 sm:mt-5">
          <Button size="xl" variant={picked ? "secondary" : "primary"} autoFocus onClick={() => voice.say(step.voice, step.word.es, { aside: true })}><Icon name="play" size={18} /> Hear it again</Button>
          <Button size="xl" variant="secondary" onClick={() => voice.say(step.voice, step.word.es, { slow: true, aside: true })} className="max-sm:px-5"><Icon name="speed" size={20} /> Slow</Button>
        </div>
      </Beside>
    } foot={<Foot low right={<Go key={picked ? "go" : "wait"} autoFocus={!!picked} disabled={!picked} onClick={onNext}>Continue</Go>} />}>
      <div className="mx-auto w-full max-w-[840px] px-4 pt-5 sm:px-6 sm:pt-7">
        <div role="group" aria-labelledby="which" className="grid grid-cols-2 gap-3 sm:gap-5">
          {step.pair.map((w) => {
            const it = !!picked && w.es === step.word.es, wrong = picked === w.es && !it;
            return (
              <button key={w.es} type="button" onClick={() => pick(w)} aria-label={picked ? `Hear ${w.es}` : undefined}
                className={cx("relative flex min-h-32 min-w-0 flex-col items-center justify-center rounded-[24px] border-2 px-3 py-4 text-center shadow-[4px_4px_0_var(--ledge)] transition-[translate,box-shadow,background-color] duration-fast active:translate-x-[3px] active:translate-y-[3px] active:shadow-none sm:min-h-40 short:min-h-28",
                  it ? "border-success bg-success-soft text-success [--ledge:color-mix(in_srgb,var(--color-success)_45%,var(--color-surface))]" : wrong ? "border-warning bg-warning-soft text-warning [--ledge:color-mix(in_srgb,var(--color-warning)_45%,var(--color-surface))]" : "border-line bg-surface [--ledge:var(--color-line)] hover:bg-surface-2")}>
                <span lang={lang} className={cx("max-w-full font-display leading-tight break-words", w.es.length > 9 ? "text-2xl sm:text-4xl" : "text-[2rem] sm:text-5xl")}>{w.es}</span>
                <span className={cx("mt-1 leading-snug text-balance sm:text-lg", !it && !wrong && "text-ink-muted")}>{w.en}</span>
                {picked && <span className={cx("absolute top-3 right-3", now === w.es ? "animate-pulse" : "opacity-60")}><Icon name="play" size={18} /></span>}
              </button>
            );
          })}
        </div>
        <div role="status" className="min-h-14 pt-4 text-center sm:text-lg">
          {picked && (right
            ? <p className="font-bold text-success">Yes, that was <span lang={lang}>{step.word.es}</span>.</p>
            : <Opened className="text-balance"><b className="text-warning">It was <span lang={lang}>{step.word.es}</span>.</b> {step.drill.listenFor}</Opened>)}
        </div>
      </div>
    </Frame>
  );
}

/* ---------- say it, then compare ---------- */

type Scored = { score: number; words: { word: string; sounds: { sound: string; score: number }[] }[] };
let scoring = true; // until the server says it isn't set up, or not for this language
/** A score for every sound in the word (Premium), where that is set up (see /api/pronounce). */
async function soundScore(audio: Blob, text: string, locale: string): Promise<Scored | null> {
  if (!scoring || !isPremium()) return null;
  const wav = await toWav16k(audio);
  if (!wav) return null;
  try {
    const res = await fetch(`/api/pronounce?text=${encodeURIComponent(text)}&lang=${locale}`, { method: "POST", body: wav });
    if (res.status === 503 || res.status === 400) scoring = false;
    return res.ok ? ((await res.json()) as Scored) : null;
  } catch {
    return null; // offline
  }
}

let alongside = true; // some phones give the microphone to one listener at a time: there, hearing the words comes first
type Outcome = { k: ReturnType<typeof judgeWord>; heard: string; /** For a phrase: which of its words came through. */ line?: Score };

function Say({ step, opening, voice, top, canSpeak, onSaid, onNext }: { step: Extract<Step, { k: "say" }>; /** The first word to say in this round. */ opening: boolean; voice: VoiceControl; top: ReactNode; canSpeak: boolean; onSaid: (ok: Mark["ok"]) => void; onNext: () => void }) {
  const { meta: { htmlLang: lang, locale }, heardAs } = useActiveCourse();
  const { listen, stop, listening, checking } = useListen();
  const own = useOwnVoice();
  const canListen = useCanListen();
  const [out, setOut] = useState<Outcome | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [scored, setScored] = useState<Scored | null>(null);
  const [how, setHow] = useState(false);
  const { word, check, drill } = step;
  const busy = listening || checking, good = out?.k === "right", off = !!out && !good && out.k !== "unsure", phrase = check === "phrase";

  const record = async () => {
    voice.stop();
    own.clear();
    setOut(null); setProblem(null); setScored(null);
    const both = alongside && speechEngine() === "browser";
    const hearing = listen(); // straight from the tap, or an iPhone won't listen
    if (both) void own.start();
    const r = await hearing;
    const audio = await own.keep(r.ok ? r.audio : undefined);
    if (!r.ok) {
      if (r.reason === "silence") own.clear();
      if (both && r.reason === "silence" && window.matchMedia("(pointer: coarse)").matches) alongside = false;
      setProblem(listenMessage[r.reason]);
      return;
    }
    const line = phrase ? scoreSpeech(word.es, r.alternatives, locale) : undefined;
    const k = line ? (line.score >= 70 ? "right" : "miss") : judgeWord(r.alternatives, step, heardAs, locale);
    setOut({ k, heard: r.alternatives[0] ?? "", line });
    onSaid(k === "unsure" ? k : k === "right");
    if (k === "right" || k === "unsure") sfx.right(); else sfx.miss();
    if (audio && !phrase) setScored(await soundScore(audio, word.es, locale));
  };
  const hear = (slow?: boolean) => { own.pause(); voice.say("pip", word.es, { slow }); };

  const heard = out && <span lang={lang}>“{out.heard}”</span>;
  const status = listening ? "Listening…" : checking ? "Checking…" : problem ?? (!out ? null
    : good ? (phrase ? "That came through." : <>Yes, I heard {heard}.</>)
    : out.k === "unsure" ? "The right word. The microphone can’t tell the accent for sure, so compare it yourself."
    : phrase ? "Try the underlined words once more."
    : out.k === "twin" ? <>I heard {heard}, the other word. Listen to Pip, then try again.</>
    : <>I heard {heard}. Listen to Pip, then try again.</>);
  const invite = opening ? "Now you say it." : phrase && drill.check !== "phrase" ? "And now in a sentence." : "Say this one.";

  return (
    <Frame long="stage" scene={
      <Beside tone="peach" picture={pip(listening ? "listen" : good ? "happy" : off ? "think" : "talk")} talking={voice.talking} top={top}>
        <Bubble short>
          {phrase
            ? <Said who="Pip" long={word.es.length > 40}><span lang={lang}>{out?.line ? <Heard words={out.line.words} className="decoration-warning" /> : word.es}</span></Said>
            : <p className={cx("font-display leading-tight break-words", word.es.length > 9 ? "text-4xl sm:text-5xl" : "text-5xl sm:text-7xl")}><span className="sr-only">Pip: </span><span lang={lang}>{word.es}</span></p>}
          <p className="mt-1 text-lg text-ink-muted">{word.en}</p>
        </Bubble>
      </Beside>
    } foot={
      <Foot
        left={<><Tool icon="play" label="Hear it" disabled={busy} onClick={() => hear()} /><Tool icon="speed" label="Slow" disabled={busy} onClick={() => hear(true)} /></>}
        mid={canSpeak && <MicButton label={`Say ${word.es}`} listening={listening} checking={checking} onStart={() => void record()} onStop={stop} />}
        right={canSpeak && !out ? <Button variant="ghost" size="xl" disabled={busy} onClick={onNext} className="max-sm:px-3">Skip</Button> : <Button size="xl" autoFocus={!canSpeak} disabled={busy} onClick={onNext} className="max-sm:px-4">Continue</Button>} />
    }>
      <div className="mx-auto flex min-h-40 w-full max-w-[680px] flex-col items-center gap-2.5 px-5 pt-5 text-center">
        <p role="status" className={cx("font-bold text-balance sm:text-lg", good ? "text-success" : off && "text-warning")}>{status ?? (canSpeak ? invite : null)}</p>
        {!canSpeak && (canListen ? <SpeakingPaused note="Listen and say it quietly to yourself, then go on." className="w-full" /> : <p className="text-ink-muted">{listenMessage.unsupported} Listen, and say it out loud on your own.</p>)}
        {own.has && !busy && (
          <div className="flex items-center gap-2.5">
            <span className="text-ink-muted">Compare</span>
            <Button variant="secondary" size="lg" onClick={() => hear()}><Icon name="play" size={16} className="text-accent-ink" /> Pip</Button>
            <Button variant="secondary" size="lg" onClick={() => { voice.stop(); own.play(); }}><Icon name="play" size={16} className="text-accent-ink" /> You</Button>
          </div>
        )}
        {scored && <SoundScores s={scored} />}
        {canSpeak && !busy && (opening && !out ? <CantSpeakButton /> : <button type="button" aria-expanded={how} onClick={() => setHow(!how)} className="min-h-11 font-bold text-accent-ink underline underline-offset-4">How to make it</button>)}
        {how && <Opened><HowTo drill={drill} className="rounded-[20px] bg-surface-2 px-5 py-4 text-left" /></Opened>}
      </div>
    </Frame>
  );
}

const shade = (n: number) => (n >= 80 ? "bg-success-soft text-success" : n >= 60 ? "bg-warning-soft text-warning" : "bg-danger-soft text-danger");
function SoundScores({ s }: { s: Scored }) {
  return (
    <p className="flex flex-wrap items-center justify-center gap-1.5 text-sm font-bold">
      Sound by sound:
      {s.words.flatMap((w) => w.sounds).map((p, i) => <span key={i} className={cx("rounded-full px-2.5 py-0.5", shade(p.score))}>{p.sound} {p.score}</span>)}
    </p>
  );
}

/* ---------- how it went ---------- */

function End({ round, result, next, voice, top, canSpeak, onAgain, onExit, onOpen }: { round: Round; result: Result; next: Drill; voice: VoiceControl; top: ReactNode; canSpeak: boolean; onAgain: () => void; onExit: () => void; onOpen: (drill: string) => void }) {
  const [saved, setSaved] = useState<string[]>([]);
  const { heard, said, score, spoke, tricky } = result;
  const find = round.k === "find", done = score !== null && score >= PASS;
  // The one that would be today's sound, or else the first that didn't come through.
  const target = tricky.find((x) => x.drill.id === next.id)?.drill ?? tricky[0]?.drill ?? next;
  const share = (heard.right + (spoke ? said.right : 0)) / Math.max(1, heard.of + (spoke ? said.of : 0));

  const title = find ? (!spoke ? "Come back when you can speak" : tricky.length ? `Start with ${target.title}` : "Every sound came through")
    : !spoke ? "Good listening"
    : done ? "Well done" : share >= 0.6 ? "Nearly there" : "This one takes practice";
  const lines = [
    heard.of > 0 && `You heard ${heard.right} of ${heard.of} right.`,
    spoke && (find ? `${said.right} of ${said.of} sounds came through.` : `${said.right} of ${said.of} came through when you said them.`),
  ].filter(Boolean).join(" ");
  const note = round.k !== "sound" ? null
    : done ? `${round.drill.title} is done and gets a green tick.`
    : spoke ? `From ${PASS}% on, this sound is done. You are at ${score}%.`
    : "Say the words too, another time, to finish this sound.";
  const start = find && spoke && tricky.length > 0, leave = done || find || !canSpeak;

  return (
    <Frame long="stage" scene={
      <Beside tone="peach" picture={pip(done || (find && spoke) ? "cheer" : "happy")} top={top}>
        <h1 className={headline}>{title}</h1>
        {lines && <p className="mt-2 text-lg text-pretty lg:text-xl">{lines}</p>}
        {note && <p className="mt-2 text-lg text-pretty text-ink-muted">{note}</p>}
      </Beside>
    } foot={
      <Foot left={start || !leave ? <Tool icon="menu" label="All sounds" onClick={onExit} /> : <Tool icon="replay" label="Go again" onClick={onAgain} />}
        right={start ? <Go autoFocus onClick={() => onOpen(target.id)}>Start</Go> : leave ? <Go autoFocus onClick={onExit}>Done</Go> : <Go autoFocus onClick={onAgain}>Go again</Go>} />
    }>
      {tricky.length > 0 && (
        <section aria-labelledby="tricky" className="mx-auto w-full max-w-[1040px] px-5 pt-6 pb-2 sm:px-6">
          <h2 id="tricky" className="font-bold">{find ? "These need some work" : "Tricky for you today"}</h2>
          {find
            ? <ul className="mt-2.5 flex flex-wrap gap-2">{tricky.map((x) => <li key={x.drill.id} className="rounded-full bg-surface-2 px-4 py-2 font-bold">{x.drill.title}</li>)}</ul>
            : <WordChips words={tricky.map((x) => x.word)} saved={saved} onSave={(w) => { addToReview(w); setSaved((s) => [...s, w.es]); }} onHear={(w) => voice.say("pip", w.es, { aside: true })} className="mt-2.5" />}
        </section>
      )}
    </Frame>
  );
}
