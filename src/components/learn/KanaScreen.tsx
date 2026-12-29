"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { useCourseId } from "@/lib/courseStore";
import { kanaChart, kanaFor, kanaSteps, readingOf, soundOf, type KanaStep } from "@/lib/courses/ja/kana";
import { cx } from "@/lib/cx";
import { useCourse } from "@/lib/progressStore";
import { useVoice } from "./Player";
import { Stage, StagePage, StageTitle } from "./ui";

const SCRIPTS: KanaStep["script"][] = ["hiragana", "katakana"];

/** The kana of the Japanese course: both charts, with the ones that go with the learner's unit marked. Tap one and Maya says it. */
export function KanaScreen() {
  const course = useCourseId();
  if (course === "ja") return <Kana />;
  return (
    <StagePage current="practice" stage={<Stage art="maya-talk"><StageTitle title="Kana" note="The letters Japanese is written in." /></Stage>}>
      <h2 className="font-display text-3xl">Kana are part of the Japanese course</h2>
      <Link href="/course" className={cx(buttonClasses("primary", "lg"), "mt-4")}>Back to my lessons</Link>
    </StagePage>
  );
}

function Kana() {
  const { units } = useCourse();
  const voice = useVoice();
  const now = kanaFor(units.find((u) => u.status === "current")?.id ?? units.length), mine = now.flatMap((s) => s.kana);
  const [chosen, setChosen] = useState<KanaStep["script"] | null>(null);
  const script = chosen ?? now[0].script;
  const [picked, setPicked] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false); // all of the unit's kana, one after the other
  const chart = useRef<HTMLDivElement>(null);
  // Next keeps this page alive (hidden) after you leave it, and leaving stops the voice.
  useLayoutEffect(() => () => setPlaying(false), []);

  const say = (k: string, then?: () => void) => { setPicked(k); voice.say("maya", soundOf(k), { slow: true }, then); };
  const tap = (k: string) => { setPlaying(false); say(k); };
  const stop = () => { voice.stop(); setPlaying(false); };
  const play = (i: number) => {
    if (i >= mine.length) { setPlaying(false); return; }
    chart.current?.querySelector(`[data-kana="${mine[i]}"]`)?.scrollIntoView({ block: "nearest" });
    say(mine[i], () => play(i + 1));
  };
  const show = (s: KanaStep["script"]) => { stop(); setChosen(s); setPicked(null); };

  const big = picked ?? kanaSteps.find((s) => s.script === script)!.kana[0];
  const title = now.map((s) => s.title).join(" and ");
  return (
    <StagePage current="practice" fixed fill stage={
      <Stage art="maya-talk">
        <StageTitle title="Kana" note="The letters Japanese is written in. You can speak without them, so take your time." />
        {/* What Maya says. A phone has no room for it: there the kana in the chart lights up. */}
        <p aria-hidden="true" className="relative mt-6 hidden w-fit min-w-56 flex-col items-center rounded-[26px] border-2 border-line bg-surface px-8 pt-3 pb-4 lg:flex short:lg:mt-4">
          <span lang="ja" className="text-[7rem] leading-[1.15] whitespace-nowrap short:lg:text-[5rem]">{big}</span>
          <span className="font-display text-3xl text-accent-ink">{readingOf(big)}</span>
          <span className="absolute -bottom-[11px] left-1/2 size-5 rotate-45 border-r-2 border-b-2 border-line bg-surface" />
        </p>
      </Stage>
    }>
      <div role="tablist" aria-label="Kind of kana" className="flex gap-2">
        {SCRIPTS.map((s) => <button key={s} type="button" role="tab" aria-selected={script === s} onClick={() => show(s)} className={cx(buttonClasses(script === s ? "primary" : "secondary", "md"), "capitalize")}>{s}</button>)}
      </div>
      {script === now[0].script ? (
        <section aria-labelledby="now" className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-[26px] bg-[var(--color-pastel-butter)] p-5 lg:mt-4">
          <div className="min-w-0">
            <h2 id="now" className="font-display text-2xl leading-tight">Now: {title}</h2>
            <p>They go with Unit {now[0].unit}. Look for this colour in the chart.</p>
          </div>
          {playing
            ? <Button variant="secondary" size="lg" onClick={stop}><Icon name="stop" size={18} /> Stop</Button>
            : <Button size="lg" onClick={() => { setPlaying(true); play(0); }}><Icon name="play" size={18} /> Hear them</Button>}
        </section>
      ) : (
        <p className="mt-5 rounded-[26px] bg-surface-2 p-5 lg:mt-4">{script === "katakana" ? <>Katakana spell words from other languages, like coffee. They start with Unit {kanaSteps.find((s) => s.script === "katakana")!.unit}, but you can look now.</> : "You’ve been through the hiragana. Come back to them any time."}</p>
      )}
      <div ref={chart} className="pb-6">
        {kanaChart(script).map((part) => (
          <section key={part.title} aria-label={part.title} className="mt-6">
            <h2 className="font-display text-2xl">{part.title}</h2>
            <ul className={cx("mt-3 grid gap-2", part.row === 5 ? "grid-cols-5" : "grid-cols-3 sm:grid-cols-6")}>
              {part.cells.map((k, i) => k === null ? <li key={i} aria-hidden="true" /> : (
                <li key={i}>
                  <button type="button" data-kana={k} onClick={() => tap(k)} className={cx("flex w-full scroll-my-24 flex-col items-center rounded-[16px] border-2 pt-1.5 pb-1 transition-colors duration-fast", picked === k ? "border-primary bg-primary text-on-primary" : mine.includes(k) ? "border-transparent bg-[var(--color-pastel-butter)] hover:border-primary" : "border-line bg-surface hover:border-primary")}>
                    <span lang="ja" className="text-[1.7rem] leading-tight whitespace-nowrap">{k}</span>
                    <span className={cx("text-[15px] leading-tight", picked !== k && "text-ink-muted")}>{readingOf(k)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </StagePage>
  );
}
