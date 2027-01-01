"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePreloadCast } from "@/components/buddy/Cast";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/lib/cx";
import type { CheckpointDef, Goal, Scenario, Starter } from "@/lib/course";
import { useActiveCourse } from "@/lib/courseStore";
import { listenMessage, useCanListen, useListen } from "@/lib/listen";
import { addFacts, getFacts } from "@/lib/memory";
import { useOnline } from "@/lib/online";
import { useOpenPractice } from "@/lib/practiceClock";
import { addToReview } from "@/lib/progressStore";
import { scriptedReply } from "@/lib/rehearsal";
import { sfx } from "@/lib/sfx";
import { readyToSpeak } from "@/lib/speak";
import { useSpeakingPause } from "@/lib/speakingPause";
import { askPartner, type TalkResult, type TalkTrouble } from "@/lib/talkClient";
import { helpFor, talkScenes, worthFixing, type TalkScene } from "@/lib/talkScenes";
import { saveSession, useSessions, type Fix } from "@/lib/talkStore";
import { Foot, Frame, Go, Heard, helpName, MicButton, Said, Tool, Top, useSayLine, useVoice, type VoiceControl } from "./Player";
import { Asks, Beside, Bubble } from "./Scene";
import { AudioButtons, SpeakingPaused } from "./ui";

/**
 * A role-play, or an open chat about something. `about` is what the AI partner is told. With a `script` (see rehearsal.ts)
 * there is no AI: every line is written and recorded, and nothing is corrected. That one is free, and brings its own `scene`.
 */
export type Talk = { id: string; title: string; about: string; scenario: Scenario | null; script?: CheckpointDef; scene?: TalkScene };
/** Why this learner can't talk at all now. */
export type Closed = Extract<TalkTrouble, "sign-in" | "premium" | "down">;
type Line = { who: "lucia" | "you"; es: string; en?: string; fix?: Fix | null };
type Phase =
  /** Where you are, what to get done, and a few phrases to hear first. */
  | { k: "ready" }
  | { k: "talk" }
  /** The corrections, one at a time. They wait until the talk is over. */
  | { k: "fix"; at: number }
  | { k: "end" }
  /** Everything that was said, on one page. */
  | { k: "text" };

/** One talk with the AI partner: get ready, talk without being stopped, fix a few things, then do it once more. */
export function TalkPlayer({ talk, onExit, onClosed }: { talk: Talk; onExit: () => void; onClosed: (why: Closed) => void }) {
  usePreloadCast();
  const { meta } = useActiveCourse();
  const voice = useVoice();
  const { listen, stop: stopListening, listening, checking } = useListen();
  const { paused, resume } = useSpeakingPause();
  const canListen = useCanListen(), canSpeak = canListen && !paused, online = useOnline();
  const sessions = useSessions();
  const sc = talk.scenario, script = talk.script, scene = talk.scene ?? (sc ? talkScenes[sc.id] : undefined);
  const them = scene?.them ?? meta.partner;

  const [phase, setPhase] = useState<Phase>({ k: "ready" });
  const [round, setRound] = useState(1);
  const [lines, setLines] = useState<Line[]>([]);
  const [live, setLive] = useState<string | null>(null); // their answer, while it is being written
  const [reached, setReached] = useState<string[]>([]);
  const [hint, setHint] = useState<{ es: string; en: string } | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [trouble, setTrouble] = useState<{ note: string; again?: () => void } | null>(null);
  const [english, setEnglish] = useState(false);
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState("");
  const [stuck, setStuck] = useState(false); // asked for help with this answer (it is there without asking the first time)
  const [goOn, setGoOn] = useState(false); // keeps talking after the last goal
  const [fixes, setFixes] = useState<Fix[]>([]);
  const at = useRef(""), minutes = useRef(0), asking = useRef<AbortController | null>(null);
  const practice = useOpenPractice(phase.k === "talk" || phase.k === "fix");
  useEffect(() => () => asking.current?.abort(), []);

  const answers = lines.filter((l) => l.who === "you").length;
  const total = sc?.goals.length ?? 0, all = script ? answers >= script.turns.length : total > 0 && reached.length >= total;

  /** Send what the learner said (null: the partner begins) after `before`, and show and say the answer. `guesses`: what else it may have been. */
  const ask = async (said: string | null, spoken: boolean, before: Line[], done: string[], guesses: string[] = []) => {
    const mine = new AbortController();
    asking.current?.abort();
    asking.current = mine;
    setWaiting(true);
    setTrouble(null);
    setLive(null);
    const line = script && scriptedReply(script, before.filter((l) => l.who === "you").length, said === null ? null : [said, ...guesses], meta.id);
    if (script && !line) {
      // It didn't fit: the question stays, with an idea for the answer.
      setWaiting(false);
      setLines(before);
      setStuck(true);
      setTrouble({ note: `${them} didn’t quite get “${said}”. Try it another way.` });
      return;
    }
    const r: TalkResult = line ? { ok: true, reply: line } : await askPartner({ course: meta.id, history: before.map((l) => ({ who: l.who, es: l.es })), said, spoken, facts: getFacts(), topic: talk.about, scenario: sc?.id, done }, { signal: mine.signal, onWords: setLive });
    if (asking.current !== mine) return;
    setWaiting(false);
    setLive(null);
    if (!r.ok) {
      if (r.why === "sign-in" || r.why === "premium" || r.why === "down") { onClosed(r.why); return; }
      const note = r.message ?? { busy: `${them} needs a short break. Try again in a minute.`, offline: "You’re offline. Connect to the internet to go on.", stopped: "The talk stopped for a moment.", lost: `${them} didn’t catch that.` }[r.why];
      setTrouble({ note, again: () => void ask(said, spoken, before, done) });
      return;
    }
    const { reply, correction, goalsMet = [], facts = [] } = r.reply;
    const now: Line[] = [...before, ...(said === null ? [] : [{ who: "you" as const, es: said, fix: correction }]), { who: "lucia", es: reply.es, en: reply.en }];
    const met = [...new Set([...done, ...goalsMet])];
    setLines(now);
    setReached(met);
    setHint(r.reply.hint ?? null);
    setStuck(false);
    if (facts.length) addFacts(facts);
    // Saved after every answer, so leaving in any way keeps it.
    if (said !== null) saveSession({ at: at.current, title: talk.title, scenario: script ? null : sc?.id ?? null, turns: now.filter((l) => l.who === "you").length, minutes: minutes.current, goalsMet: met.length, goalsTotal: total, fixes: now.flatMap((l) => (l.fix ? [l.fix] : [])) });
    voice.say(scene?.voice ?? "maya", reply.es);
  };

  const start = (n: number) => {
    readyToSpeak();
    at.current = new Date().toISOString();
    minutes.current = 0;
    setRound(n);
    setLines([]);
    setReached([]);
    setHint(null);
    setTyping(false); // speaking is the point, so it is what a new talk starts with
    setGoOn(false);
    setPhase({ k: "talk" });
    void ask(null, false, [], []);
  };
  const answer = (said: string, spoken: boolean, guesses: string[] = []) => {
    const text = said.trim();
    if (!text || waiting) return;
    minutes.current += practice.log();
    setTyped("");
    setLines([...lines, { who: "you", es: text }]);
    void ask(text, spoken, lines, reached, guesses);
  };
  const speakUp = async () => {
    voice.stop();
    setTrouble(null);
    const r = await listen({ untilStopped: true }); // a pause to think doesn't end the answer
    if (r.ok) answer(r.alternatives[0].charAt(0).toUpperCase() + r.alternatives[0].slice(1), true, r.alternatives.slice(1));
    else setTrouble({ note: listenMessage[r.reason] });
  };
  const showFix = (list: Fix[], n: number) => {
    voice.stop();
    if (n >= list.length) { setPhase({ k: "end" }); return; }
    setPhase({ k: "fix", at: n });
    voice.soon(n === 0 ? 1100 : 300, () => voice.say("maya", list[n].tryInstead, { aside: true }));
  };
  const finish = () => {
    const list = worthFixing(lines.flatMap((l) => (l.fix ? [l.fix] : [])), sessions.filter((s) => s.at !== at.current).flatMap((s) => s.fixes));
    list.forEach((f) => addToReview({ es: f.tryInstead, en: f.en }));
    setFixes(list);
    if (all || !sc) sfx.win();
    showFix(list, 0);
  };

  const leave = <Top leave="Leave the talk" onExit={onExit} />;
  const maya = (mood: string) => ({ src: `/cast/maya-${mood}.webp`, w: 512, h: 512 });
  const result = !sc ? `Nice talking with ${meta.partner}` : all ? `You did it: ${total} of ${total}` : reached.length > 0 ? `Good start: ${reached.length} of ${total}` : "You gave it a go";

  if (phase.k === "text") return <WholeTalk title={talk.title} lines={lines} onBack={() => setPhase({ k: "end" })} />;

  if (phase.k === "fix") {
    return <FixOne key={phase.at} fix={fixes[phase.at]} n={phase.at + 1} of={fixes.length} voice={voice} top={leave} canSpeak={canSpeak && online}
      headline={phase.at === 0 ? result : phase.at === fixes.length - 1 ? "And the last one" : "Here’s the next one"} onSaid={practice.log} onNext={() => showFix(fixes, phase.at + 1)} />;
  }

  if (phase.k === "end") {
    // Done without the help: time for another one.
    const mastered = round > 1 && (all || !sc);
    return (
      <Frame long scene={
        <Beside picture={scene?.picture ?? maya("cheer")} top={leave}>
          <h1 className="font-display text-4xl leading-[1.08] text-balance lg:text-5xl">{fixes.length > 0 && !mastered ? scene?.again ?? "Talk about it once more?" : result}</h1>
          <p className="mt-2 text-lg text-pretty">{mastered ? "And this time without the help." : <>{fixes.length === 0 && `${script ? "" : "Nothing to fix. "}${scene?.again ?? "Talk about it once more?"} `}The second time comes easier. {sc && "This time without the help."}</>}</p>
          {sc && <Goals goals={sc.goals} reached={reached} className="mt-4" />}
          {fixes.length > 0 && <p className="mt-4 text-ink-muted">{fixes.length === 1 ? "The corrected phrase is" : `The ${fixes.length} corrected phrases are`} in Review now.</p>}
        </Beside>
      } foot={
        <Foot left={<Tool icon="book" label="Read your talk" onClick={() => setPhase({ k: "text" })} />}
          right={<div className="flex gap-3 max-sm:flex-col-reverse">
            <Button size="xl" variant={mastered ? "primary" : "secondary"} autoFocus={mastered} onClick={onExit}>Pick something else</Button>
            <Button size="xl" variant={mastered ? "secondary" : "primary"} autoFocus={!mastered} disabled={!online && !script} onClick={() => start(round + 1)}>Do it again</Button>
          </div>} />
      } />
    );
  }

  if (phase.k === "ready") {
    return (
      <Frame long scene={
        <Beside picture={scene?.picture ?? maya("happy")} talking={voice.talking} top={leave}>
          <h1 className="font-display text-4xl leading-[1.08] text-balance lg:text-5xl short:lg:text-4xl">{scene?.place ?? talk.title}</h1>
          <p className="mt-2 text-lg text-pretty">{sc ? `${script ? `${script.scene} ` : ""}Get these ${count(total)} things done:` : `${meta.partner} starts with an easy question. There are no goals, so talk as long as you like.`}</p>
          {sc && <Goals goals={sc.goals} reached={[]} className="mt-3" />}
        </Beside>
      } foot={
        <Foot low left={!online && !script ? <p role="status" className="font-bold text-warning">You’re offline. Talking needs the internet.</p> : !canSpeak ? <p className="max-w-[34rem] text-ink-muted">{paused ? "Speaking is paused, so you’ll type your answers." : "This browser can’t use the microphone, so you’ll type your answers."}</p> : undefined}
          right={<Go autoFocus disabled={!online && !script} onClick={() => start(1)}>Start talking</Go>} />
      }>
        {sc && sc.starters.length > 0 && (
          <section aria-labelledby="first" className="mx-auto w-full max-w-[1040px] px-4 pt-5 sm:px-6">
            <h2 id="first" className="font-bold">Listen first. You can use these:</h2>
            <ul className="mt-2.5 grid gap-2.5 sm:grid-cols-2 short:lg:grid-cols-4">
              {sc.starters.map((s) => <li key={s.es}><Phrase say={s} meaning onHear={() => voice.say("maya", s.es, { aside: true })} /></li>)}
            </ul>
          </section>
        )}
      </Frame>
    );
  }

  const said = lines.findLast((l) => l.who === "you"), last = lines.at(-1);
  const theirs = waiting ? live : last?.who === "lucia" ? last.es : null;
  const meaning = !waiting && last?.who === "lucia" && last.en && last.en !== last.es ? last.en : null;
  const myTurn = !waiting && last?.who === "lucia";
  const help = helpFor(sc, reached, hint);
  const status = listening ? "Tap when you’re done" : checking ? "Checking…" : waiting ? "One moment…" : myTurn ? "Tap and speak" : "\u00a0";
  const byKeys = typing || !canSpeak;
  return (
    <Frame long scene={
      <Beside picture={scene?.picture ?? maya(listening ? "listen" : waiting ? "think" : voice.talking ? "talk" : "happy")} talking={voice.talking}
        top={<Top leave="Leave the talk" onExit={onExit}>
          {sc ? <GoalPills goals={sc.goals} reached={reached} /> : <p className="min-w-0 truncate font-bold sm:text-lg">{talk.title}</p>}
          <Button variant="secondary" size="lg" disabled={answers === 0 || waiting || listening || checking} onClick={finish} className="ml-auto shrink-0 max-sm:px-3.5">Finish</Button>
        </Top>}>
        <div className="grid gap-3 sm:gap-5">
          {said && <Bubble mine><p lang={meta.htmlLang} className="font-bold sm:text-xl"><span className="sr-only">You: </span>{said.es}</p></Bubble>}
          {(waiting || theirs) && (
            <Bubble>
              {theirs ? <Said who={them} long={theirs.length > 70}><span lang={meta.htmlLang}>{theirs}</span></Said> : <Thinking who={them} />}
              {english && meaning && <p className="mt-1.5 text-ink-muted sm:text-lg">{meaning}</p>}
              {myTurn && (
                <div className="mt-2 -mb-1.5 -ml-2.5 flex flex-wrap gap-1">
                  <Small icon="play" label="Again" onClick={() => voice.say(scene?.voice ?? "maya", last.es)} />
                  <Small icon="speed" label="Slow" onClick={() => voice.say(scene?.voice ?? "maya", last.es, { slow: true })} />
                  {meaning && <Small icon="translate" label={helpName(meta.id)} on={english} onClick={() => setEnglish(!english)} />}
                </div>
              )}
            </Bubble>
          )}
        </div>
      </Beside>
    } foot={
      <footer className="sticky bottom-0 z-10 shrink-0 bg-bg pt-3.5 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto w-full max-w-[1040px] px-4 sm:px-6">
          {trouble && (
            <div role="status" className="mb-3 flex items-center justify-between gap-4 rounded-[18px] bg-warning-soft py-2 pr-2 pl-4 font-bold">
              <p>{trouble.note}</p>
              {trouble.again && <Button variant="secondary" onClick={trouble.again} className="shrink-0">Try again</Button>}
            </div>
          )}
          {myTurn && all && !goOn ? (
            <div className="flex min-h-28 flex-col justify-center gap-3.5 sm:flex-row sm:items-center sm:justify-between">
              <p className="font-display text-2xl max-sm:text-center sm:text-3xl">That’s all {count(total)} done</p>
              <div className="flex gap-3 max-sm:flex-col-reverse">{!script && <Button variant="ghost" size="xl" onClick={() => setGoOn(true)}>Keep talking</Button>}<Go autoFocus onClick={finish}>See how you did</Go></div>
            </div>
          ) : (
            <div className={cx("grid min-h-28 items-center gap-x-3 gap-y-3", byKeys ? "grid-cols-1 content-center" : "grid-cols-[1fr_auto_1fr]")}>
              {/* It keeps its place while the partner answers, so nothing jumps. */}
              {(waiting || (help.length > 0 && lines.length > 0)) && (
                <div className={cx(!byKeys && "max-lg:col-span-3", waiting && "invisible")}>
                  {round === 1 || stuck ? (
                    <section aria-labelledby="stuck">
                      <h2 id="stuck" className="mb-1.5 text-sm font-bold text-ink-muted">Stuck? Try one of these</h2>
                      <ul className={cx("flex flex-wrap gap-2", !byKeys && "lg:flex-col lg:items-start")}>
                        {help.map((s) => <li key={s.es} className="[@media(max-height:700px)]:max-sm:not-first:hidden"><Phrase small say={s} meaning={english} onHear={() => { voice.say("maya", s.es, { aside: true }); if (byKeys) setTyped(s.es.replace(/\s*(…|\.\.\.)\s*/g, " ")); }} /></li>)}
                      </ul>
                    </section>
                  ) : <Button variant="ghost" size="lg" onClick={() => setStuck(true)} className="max-lg:mx-auto max-lg:flex">I’m stuck</Button>}
                </div>
              )}
              {byKeys ? (
                <form className="flex items-center gap-2.5" onSubmit={(e) => { e.preventDefault(); answer(typed, false); }}>
                  {canListen && <Tool icon="mic" bare label={paused ? "Turn speaking back on" : "Speak instead"} onClick={() => { if (paused) resume(); setTyping(false); }} />}
                  <input key={lines.length} autoFocus={typing} value={typed} maxLength={300} onChange={(e) => setTyped(e.target.value)} lang={meta.htmlLang} autoComplete="off" aria-label={`Your answer in ${meta.language}`} placeholder={`Type in ${meta.language}`} className="h-14 min-w-0 flex-1 rounded-[16px] border-2 border-control bg-surface px-4 text-lg outline-none focus:border-primary" />
                  <Button type="submit" size="xl" disabled={!myTurn || !typed.trim()} className="max-sm:px-4">Send</Button>
                </form>
              ) : (
                <>
                  <div className="col-start-2 grid justify-items-center gap-1.5">
                    <MicButton key={waiting ? "wait" : lines.length} label="Speak" listening={listening} checking={checking} disabled={!myTurn} onStart={() => void speakUp()} onStop={stopListening} />
                    <p aria-hidden="true" className="font-bold">{status}</p>
                  </div>
                  <div className="col-start-3 justify-self-end"><Button variant="secondary" size="lg" disabled={listening || checking} onClick={() => setTyping(true)} className="max-sm:px-3"><Icon name="keyboard" size={22} /><span className="max-sm:sr-only">Type instead</span></Button></div>
                </>
              )}
            </div>
          )}
        </div>
      </footer>
    } />
  );
}

/* ---------- the corrections ---------- */

function FixOne({ fix, n, of, headline, voice, top, canSpeak, onSaid, onNext }: { fix: Fix; n: number; of: number; headline: string; voice: VoiceControl; top: ReactNode; canSpeak: boolean; onSaid: () => void; onNext: () => void }) {
  const lang = useActiveCourse().meta.htmlLang;
  const { paused } = useSpeakingPause();
  const { record, stop, listening, checking, busy, result, good, status } = useSayLine(voice, { onSaid, onGood: onNext });
  const hear = (slow: boolean) => voice.say("maya", fix.tryInstead, { slow, aside: true });
  return (
    <Frame long
      scene={<Asks tone="lilac" voice="momo" mood={good ? "happy" : listening ? "listen" : n === 1 ? "cheer" : "talk"} top={top}>
        <h1 className="font-display text-3xl leading-tight text-balance sm:text-4xl">{headline}</h1>
        {n === 1 && <p className="mt-1 sm:text-lg">{of === 1 ? "One small thing to fix. Say it the right way." : `${of} small things to fix, one at a time.`}</p>}
      </Asks>}
      foot={<Foot
        left={<><Tool icon="play" label="Hear it" disabled={busy} onClick={() => hear(false)} /><Tool icon="speed" label="Slow" disabled={busy} onClick={() => hear(true)} /></>}
        mid={canSpeak && <MicButton label="Say it right" listening={listening} checking={checking} onStart={() => void record(fix.tryInstead)} onStop={stop} />}
        right={canSpeak && !result ? <Button variant="ghost" size="xl" disabled={busy} onClick={onNext} className="max-sm:px-3">Skip</Button> : <Button size="xl" autoFocus={!canSpeak} disabled={busy} onClick={onNext} className="max-sm:px-4">Continue</Button>} />}>
      <div className="mx-auto w-full max-w-[680px] px-5 pt-5">
        {of > 1 && <p className="mb-2.5 font-bold text-ink-muted">Fix {n} of {of}</p>}
        <div className="rounded-[22px] bg-surface-2 px-5 py-4 sm:px-7 sm:py-5">
          <p className="text-lg text-ink-muted"><span className="sr-only">You said: </span><s lang={lang}>{fix.youSaid}</s></p>
          <p lang={lang} className="mt-0.5 text-2xl leading-snug font-bold text-balance text-accent-ink sm:text-[2rem]">{result ? <Heard words={result.words} className="decoration-warning" /> : fix.tryInstead}</p>
          <p className="mt-1 text-lg">{fix.en}</p>
          <p className="mt-2.5 text-ink-muted">{fix.why}</p>
        </div>
        <p role="status" className={cx("mt-3.5 min-h-7 text-center font-bold", good ? "text-success" : result ? "text-warning" : "text-ink-muted")}>{status ?? (canSpeak ? "Now you say it." : null)}</p>
        {paused && <SpeakingPaused note="Listen to it, then go on." className="mt-1" />}
      </div>
    </Frame>
  );
}

/* ---------- everything that was said ---------- */

function WholeTalk({ title, lines, onBack }: { title: string; lines: Line[]; onBack: () => void }) {
  const { meta } = useActiveCourse();
  const [english, setEnglish] = useState(false);
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-10 bg-bg pt-[var(--safe-top)]">
        <div className="mx-auto flex h-16 w-full max-w-[760px] items-center gap-3 px-5">
          <Tool icon="back" label="Back" bare onClick={onBack} />
          <h1 className="min-w-0 flex-1 truncate font-display text-2xl">{title}</h1>
          <div className="flex shrink-0"><Tool icon="translate" label={helpName(meta.id)} on={english} onClick={() => setEnglish(!english)} /></div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[760px] flex-1 px-5 pt-3 pb-10"><ol className="grid gap-6">{lines.map((l, i) => <TalkLine key={i} line={l} english={english} />)}</ol></main>
    </div>
  );
}

/** One line of a talk as text: the partner's as the page's own words, the learner's in a purple bubble with its correction. */
export function TalkLine({ line, english }: { line: Line; english: boolean }) {
  const lang = useActiveCourse().meta.htmlLang;
  const you = line.who === "you";
  return (
    <li className={cx("max-w-[88%]", you && "ml-auto")}>
      <div className={cx(you && "rounded-[22px] rounded-br-[6px] bg-[#6a3fd8] px-5 py-2.5 text-[#ffffff]")}>
        <p lang={lang} className={cx("font-bold", you ? "text-lg" : "text-xl")}>{line.es}</p>
        {english && line.en && line.en !== line.es && <p className={you ? "text-sm" : "text-ink-muted"}>{line.en}</p>}
        {!you && <div className="mt-2"><AudioButtons text={line.es} /></div>}
      </div>
      {line.fix && (
        <div className="mt-2 rounded-[18px] bg-surface-2 px-4 py-3">
          <p lang={lang} className="font-bold text-accent-ink">{line.fix.tryInstead}</p>
          <p className="mt-0.5 text-sm">{line.fix.why}</p>
        </div>
      )}
    </li>
  );
}

/* ---------- small parts ---------- */

const count = (n: number) => ["no", "one", "two", "three", "four", "five", "six"][n] ?? String(n);

const Mark = ({ ok }: { ok: boolean }) => <span aria-hidden="true" className={cx("grid size-6 shrink-0 place-items-center rounded-full", ok ? "bg-success text-surface" : "border-[2.5px] border-[color-mix(in_srgb,var(--color-accent-ink)_35%,transparent)]")}>{ok && <Icon name="check" size={15} strokeWidth={3.5} />}</span>;
const Reached = ({ ok }: { ok: boolean }) => (ok ? <span className="sr-only"> (done)</span> : null);

function Goals({ goals, reached, className }: { goals: Goal[]; reached: string[]; className?: string }) {
  return <ul className={cx("grid gap-2.5", className)}>{goals.map((g) => <li key={g.id} className="flex items-center gap-3 text-lg font-bold sm:text-xl"><Mark ok={reached.includes(g.id)} /><span>{g.label}<Reached ok={reached.includes(g.id)} /></span></li>)}</ul>;
}

/** The goals across the top. Where there is no room for all of them, the next one and how many are done. */
function GoalPills({ goals, reached }: { goals: Goal[]; reached: string[] }) {
  const next = goals.find((g) => !reached.includes(g.id));
  const pill = "items-center gap-2 rounded-full py-1.5 pr-4 pl-2 font-bold";
  return (
    <>
      <ul aria-label="Your goals" className="hidden min-w-0 gap-2.5 lg:flex">
        {goals.map((g) => { const ok = reached.includes(g.id); return <li key={g.id} className={cx("flex text-[0.9375rem] transition-colors", pill, ok ? "bg-success-soft text-success" : "bg-surface")}><Mark ok={ok} /><span>{g.label}<Reached ok={ok} /></span></li>; })}
      </ul>
      <p className={cx("flex min-w-0 text-[0.9375rem] leading-tight lg:hidden", pill, next ? "bg-surface" : "bg-success-soft text-success")}><Mark ok={!next} /><span>{next?.label ?? "All done"}</span>{next && <span className="shrink-0 text-ink-muted"><span className="sr-only">Done: </span>{reached.length}/{goals.length}</span>}</p>
    </>
  );
}

/** Something to say, to hear first. `small`: while talking. */
function Phrase({ say, meaning, small, onHear }: { say: Pick<Starter, "es" | "en">; /** With what it means. */ meaning: boolean; small?: boolean; onHear: () => void }) {
  const lang = useActiveCourse().meta.htmlLang;
  return (
    <button type="button" onClick={onHear} className={cx("flex items-center text-left transition-colors", small ? "min-h-11 gap-2 rounded-[22px] bg-primary-soft py-1.5 pr-4 pl-3 hover:bg-surface-2" : "w-full gap-3.5 rounded-[18px] bg-surface-2 px-3.5 py-2.5 hover:bg-primary-soft")}>
      <Icon name="play" size={small ? 16 : 20} className="shrink-0 text-accent-ink" />
      <span className={cx("min-w-0", !small && "leading-snug")}><span className="sr-only">Hear: </span><b lang={lang} className={cx("block", !small && "text-lg")}>{say.es}</b>{meaning && say.en && <span className={cx("block text-ink-muted", small && "text-sm")}>{say.en}</span>}</span>
    </button>
  );
}

function Small({ icon, label, on, onClick }: { icon: Parameters<typeof Icon>[0]["name"]; label: string; on?: boolean; onClick: () => void }) {
  return <button type="button" aria-pressed={on} onClick={onClick} className={cx("flex h-10 items-center gap-1.5 rounded-[12px] px-2.5 font-bold text-accent-ink transition-colors hover:bg-primary-soft", on && "bg-primary-soft")}><Icon name={icon} size={18} />{label}</button>;
}

const Thinking = ({ who }: { who: string }) => <p role="status" className="flex h-9 items-center gap-2 sm:h-12"><span className="sr-only">{who} is thinking</span>{[0, 150, 300].map((ms) => <span key={ms} aria-hidden="true" className="size-3 animate-bounce rounded-full bg-[#a78bf5]" style={{ animationDelay: `${ms}ms` }} />)}</p>;
