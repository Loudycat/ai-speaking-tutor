"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useRef, useState } from "react";
import { usePreloadCast } from "@/components/buddy/Cast";
import { Button, buttonClasses, ledge } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { useNow } from "@/lib/clock";
import { cx } from "@/lib/cx";
import { wordsOf, type Drill } from "@/lib/course";
import { useActiveCourse, useCourseId } from "@/lib/courseStore";
import { useCanListen } from "@/lib/listen";
import { addToReview } from "@/lib/progressStore";
import { coreSounds, isPassed, minutesFor, roundFor, todaySound, trickyWords, wordFor } from "@/lib/soundRound";
import { dayOf, mastered, resetSounds, useSounds } from "@/lib/soundStore";
import { speakAs } from "@/lib/speak";
import { WordChips } from "./Player";
import { Floor } from "./Scene";
import { Sign, SoundPlayer, type Round } from "./SoundPlayer";
import { panel, Stage, StagePage, StageTitle } from "./ui";

/**
 * The Sound clinic: one sound at a time with Pip. /sound-clinic?sound=r opens a sound, ?round=tricky the words that
 * keep going wrong and ?round=find one word from every sound, so the browser's back button closes them. Starts afresh
 * when the learner switches course.
 */
export function SoundClinicScreen() {
  const course = useCourseId();
  return (
    <Suspense fallback={<Clinic key={course} />}>
      <FromAddress key={course} />
    </Suspense>
  );
}

function FromAddress() {
  const params = useSearchParams();
  return <Clinic sound={params.get("sound")} round={params.get("round")} />;
}

function Clinic({ sound, round: kind }: { sound?: string | null; round?: string | null }) {
  usePreloadCast(); // so Pip is there when a round opens
  const { drills } = useActiveCourse();
  const st = useSounds();
  const canListen = useCanListen();
  const now = useNow();
  const [tab, setTab] = useState<"sounds" | "progress">("sounds");

  const pushed = useRef(false); // the round was opened from here, so going back leads here
  const openAt = (query: string) => { pushed.current = true; window.history.pushState(null, "", `/sound-clinic?${query}`); window.scrollTo({ top: 0 }); };
  const back = () => { if (pushed.current) window.history.back(); else window.history.replaceState(null, "", "/sound-clinic"); };

  const today = todaySound(drills, st, now === null ? "" : dayOf(now));
  const drill = drills.find((d) => d.id === sound);
  const round: Round | null = drill ? { k: "sound", drill } : kind === "tricky" || kind === "find" ? { k: kind } : null;
  if (round) {
    return <SoundPlayer key={drill?.id ?? kind} round={round} next={today} onExit={back}
      onOpen={(id) => { window.history.replaceState(null, "", `/sound-clinic?sound=${id}`); window.scrollTo({ top: 0 }); }} />;
  }

  const tried = Object.keys(st.words).length + Object.keys(st.ear).length > 0;
  const best = st.passed[today.id], over = isPassed(today, st); // over: every sound is done, so an old one comes back
  const minutes = minutesFor(roundFor(today, st, () => 0.5));
  return (
    <StagePage current="sounds" fixed fill stage={<Stage art="pip-listen"><StageTitle title="Sound clinic" note="One sound at a time. Hear it, say it, and compare your voice with Pip’s." /></Stage>}>
      {tried && (
        <div role="tablist" aria-label="Sound clinic" className="mb-5 flex flex-wrap gap-2 lg:mb-4">
          {([["sounds", "Sounds"], ["progress", "How you’re doing"]] as const).map(([v, l]) => <button key={v} role="tab" aria-selected={tab === v} type="button" onClick={() => setTab(v)} className={buttonClasses(tab === v ? "primary" : "secondary", "md")}>{l}</button>)}
        </div>
      )}
      {tried && tab === "progress" ? <Progress onOpen={openAt} canListen={canListen} /> : (
        <>
          <section aria-labelledby="today" className="relative shrink-0 overflow-clip rounded-[26px] bg-[var(--color-pastel-peach)] px-5 pt-5 pb-6 sm:px-7">
            <Floor tone="peach" />
            <div className="relative flex items-end justify-between gap-4">
              <div className="min-w-0 flex-1">
                <h2 id="today" className="font-bold">{over ? "Every sound is done. Keep this one fresh:" : "Today’s sound"}</h2>
                <p className="mt-0.5 font-display text-3xl leading-[1.1] text-balance sm:text-4xl">{today.title}</p>
                <p className="mt-1 text-pretty">{today.check === "phrase" ? today.short : <>As in <b>{wordFor(today).es}</b></>}. About {minutes} minutes.{best !== undefined && !over && ` Your best so far: ${best}%.`}</p>
                <Button size="xl" onClick={() => openAt(`sound=${today.id}`)} className="mt-4 min-w-40">Start</Button>
              </div>
              <Sign drill={today} className={cx("shrink-0 max-sm:text-[4.5rem]", today.sign.length > 3 && "max-sm:hidden lg:max-xl:hidden")} />
            </div>
          </section>
          <section aria-labelledby="others" className="mt-6 pb-4 lg:mt-5">
            <h2 id="others" className="font-display text-2xl">Or pick another sound</h2>
            <ul className="mt-3 grid grid-cols-2 gap-3">
              {drills.filter((d) => d.id !== today.id).map((d) => <li key={d.id}><Tile drill={d} done={isPassed(d, st)} onClick={() => openAt(`sound=${d.id}`)} /></li>)}
            </ul>
            {!st.diagnosed && canListen && (
              <p className="mt-4 text-ink-muted">Not sure which one you need? <button type="button" onClick={() => openAt("round=find")} className="min-h-11 font-bold text-accent-ink underline underline-offset-4">Say one word from each sound</button></p>
            )}
          </section>
        </>
      )}
    </StagePage>
  );
}

/** A sound to pick: its letters, and what it is about. */
function Tile({ drill, done, onClick }: { drill: Drill; done: boolean; onClick: () => void }) {
  const lang = useActiveCourse().meta.htmlLang;
  return (
    <button type="button" onClick={onClick} className={cx("flex size-full items-center gap-3 rounded-[20px] border-2 border-line bg-surface p-2.5 text-left [--ledge:var(--color-line)] transition-[translate,box-shadow] duration-fast active:translate-x-[3px] active:translate-y-[3px] active:shadow-none max-sm:flex-col max-sm:items-start max-sm:gap-2", ledge)}>
      <span className={cx("relative grid h-14 min-w-14 shrink-0 place-items-center rounded-[14px] px-1.5 font-display leading-none", done ? "bg-success-soft text-success" : "bg-[var(--color-pastel-peach)] text-accent-ink", drill.sign.length > 3 ? "text-lg" : "text-[1.7rem]")}>
        <span aria-hidden="true" lang={lang}>{drill.sign}</span>
        {done && <span className="absolute -top-1.5 -right-1.5 grid size-6 place-items-center rounded-full bg-success text-surface"><Icon name="check" size={14} strokeWidth={3.5} label="Done" /></span>}
      </span>
      <span className="min-w-0"><span className="block leading-tight font-bold text-balance">{drill.title}</span><span className="mt-0.5 line-clamp-2 text-sm leading-snug text-ink-muted max-sm:hidden">{drill.short}</span></span>
    </button>
  );
}

/* ---------- how you're doing ---------- */

function Progress({ onOpen, canListen }: { onOpen: (query: string) => void; canListen: boolean }) {
  const { drills } = useActiveCourse();
  const st = useSounds();
  const [saved, setSaved] = useState<string[]>([]);
  const [confirm, setConfirm] = useState(false);
  const core = coreSounds(drills), done = core.filter((d) => isPassed(d, st)).length;
  const words = [...new Set(drills.flatMap(wordsOf).map((w) => w.es))], learned = words.filter((w) => mastered(st.words[w])).length;
  const tricky = trickyWords(drills, st);
  return (
    <div className="grid gap-5 pb-6">
      <section aria-labelledby="done" className={panel}>
        <h2 id="done" className="font-display text-2xl">{done} of {core.length} sounds done</h2>
        <div role="progressbar" aria-labelledby="done" aria-valuenow={done} aria-valuemin={0} aria-valuemax={core.length} className="mt-3 h-3 overflow-hidden rounded-full bg-surface-2"><div className="h-full rounded-full bg-success" style={{ width: `${(done / core.length) * 100}%` }} /></div>
        <p className="mt-3 text-ink-muted">{learned} of {words.length} words came through twice or more.</p>
      </section>
      {tricky.length > 0 && (
        <section aria-labelledby="tricky" className={panel}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="tricky" className="font-display text-2xl">Words that go wrong</h2>
            <Button size="lg" onClick={() => onOpen("round=tricky")}>Practise these</Button>
          </div>
          <WordChips words={tricky.slice(0, 8)} saved={saved} onSave={(w) => { addToReview(w); setSaved((s) => [...s, w.es]); }} onHear={(w) => speakAs("pip", w.es)} className="mt-3" />
        </section>
      )}
      <History daily={st.daily} />
      <div className="grid justify-items-start gap-1 text-ink-muted">
        {canListen && <button type="button" onClick={() => onOpen("round=find")} className="min-h-11 font-bold text-accent-ink underline underline-offset-4">Say one word from each sound again</button>}
        <p className="text-sm">The microphone tells which word you said, not how well. Take it as a hint, and trust your ears too.</p>
        {confirm ? (
          <span className="mt-2 flex items-center gap-2"><Button variant="ghost" onClick={() => setConfirm(false)}>Cancel</Button><Button variant="danger" onClick={() => { resetSounds(); setConfirm(false); }}>Yes, clear my sounds</Button></span>
        ) : <button type="button" onClick={() => setConfirm(true)} className="min-h-11 text-sm font-bold underline">Clear my sounds and start again</button>}
      </div>
    </div>
  );
}

/** Spoken tries per day over two weeks. Green: most of them came through. */
function History({ daily }: { daily: Record<string, { tries: number; right: number }> }) {
  const now = useNow() ?? 0; // 0 only during the build; the real time fills in on the device
  const days = Array.from({ length: 14 }, (_, n) => { const d = dayOf(now - (13 - n) * 86400000); return { d, t: daily[d] }; });
  const most = Math.max(1, ...days.map((x) => x.t?.tries ?? 0));
  const total = days.reduce((n, x) => n + (x.t?.tries ?? 0), 0), right = days.reduce((n, x) => n + (x.t?.right ?? 0), 0);
  if (total === 0) return null;
  return (
    <section className={panel} aria-labelledby="hist">
      <h2 id="hist" className="font-display text-2xl">Last 14 days</h2>
      <p className="text-ink-muted">You spoke {total} {total === 1 ? "time" : "times"}, and {Math.round((right / total) * 100)}% came through.</p>
      <div className="mt-4 flex h-24 items-end gap-1.5" role="img" aria-label="Spoken tries per day">
        {days.map(({ d, t }) => <div key={d} title={`${d}: ${t?.tries ?? 0} tries`} className="flex-1 rounded-t-md" style={{ height: `${Math.max(6, ((t?.tries ?? 0) / most) * 100)}%`, background: !t ? "var(--color-surface-2)" : t.right / t.tries >= 0.7 ? "var(--color-success)" : "var(--color-warning)" }} />)}
      </div>
    </section>
  );
}
