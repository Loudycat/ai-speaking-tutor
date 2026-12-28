"use client";

import Image from "next/image";
import type { ReactNode } from "react";
import { Cast, type CastMood } from "@/components/buddy/Cast";
import { cx } from "@/lib/cx";
import type { Voice } from "@/lib/course";

/** The stage itself: a mint wall and a darker floor. (Clipped, not hidden: a hidden box may shrink until it cuts people off.) */
const wall = "relative overflow-clip bg-[var(--color-pastel-mint-2)]";
const floor = <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[20%] bg-[color-mix(in_srgb,var(--color-pastel-mint-2)_78%,#5bb5ad)]" />;

export type Player = { name: string; voice: Voice; mood: CastMood; /** What stands under them, in place of their name. */ plate?: ReactNode };

/**
 * A stage with the people of a scene standing side by side, and one speech bubble that points at whoever speaks.
 * `under` is a line of help just below the bubble, away from whoever is talking. `short` leaves room for
 * something else on the page.
 */
export function Scene({ people, speaker, talking, top, bubble, mine, under, short }: {
  people: Player[];
  /** The one the bubble belongs to, counted from 0. Without one the bubble has no tail. */
  speaker?: number;
  /** Their voice is playing now. */
  talking?: boolean;
  top?: ReactNode;
  bubble?: ReactNode;
  /** The bubble holds the learner's own words. */
  mine?: boolean;
  under?: ReactNode;
  short?: boolean;
}) {
  // The bubble leans towards its speaker, and its tail sits the same share along it. So the tail always points at them.
  const at = speaker === undefined ? 0.5 : (speaker + 0.5) / people.length;
  return (
    <section className={cx(wall, "flex flex-col", short ? "h-[max(270px,38dvh)] shrink-0" : "flex-1")}>
      {floor}
      {top}
      <div className="relative mx-auto flex w-full max-w-[1040px] flex-1 flex-col px-4 sm:px-6">
        {bubble && (
          <div className="relative z-10 mt-auto flex pt-1 sm:pt-3">
            <span aria-hidden="true" style={{ flexGrow: at }} />
            <div className={cx("relative min-w-24 max-w-[680px] rounded-[28px] px-5 py-3.5 sm:px-8 sm:py-5", mine ? "bg-[#6a3fd8] text-[#ffffff]" : "bg-surface text-ink")}>
              {bubble}
              {speaker !== undefined && <span aria-hidden="true" className={cx("absolute -bottom-2 size-5 -translate-x-1/2 rotate-45 rounded-[4px]", mine ? "bg-[#6a3fd8]" : "bg-surface")} style={{ left: `clamp(38px, ${at * 100}%, calc(100% - 38px))` }} />}
            </div>
            <span aria-hidden="true" style={{ flexGrow: 1 - at }} />
          </div>
        )}
        {bubble && <div className={cx("relative z-10 flex min-h-14 items-start pt-3.5", at < 0.5 ? "justify-end" : "justify-start", people.length === 2 && "sm:justify-center")}>{under}</div>}
        {/* They get what the bubble leaves, but never more height than they can fill: the bubble stays close to them in a tall window. */}
        <ul className={cx("flex shrink grow basis-0 items-stretch justify-around gap-1 pb-3 sm:pb-5", bubble ? "-mt-3 sm:-mt-6" : "mt-auto pt-2")} style={{ maxHeight: `min(calc((100vw - 2rem) / ${people.length} + 3.5rem), 470px)` }}>
          {people.map((p, i) => (
            <li key={p.name} className="flex min-h-32 min-w-0 flex-1 flex-col items-center">
              {/* As big as the space allows, standing on the ground. */}
              <div className="relative w-full flex-1 [container-type:size]">
                <div className="absolute bottom-0 left-1/2 aspect-square w-[min(100cqw,100cqh,400px)] -translate-x-1/2">
                  <span aria-hidden="true" className="absolute inset-x-[14%] bottom-[0.5%] h-[9%] rounded-[50%] bg-[rgb(35_25_63/0.13)]" />
                  <div className={cx("relative size-full", talking && speaker === i && "animate-b-talk")}>
                    {/* They face each other: whoever stands on the right looks left. */}
                    <Image src={`/cast/${p.voice}-${p.mood}.webp`} alt="" aria-hidden="true" width={512} height={512} unoptimized loading="eager" draggable={false} className={cx("size-full object-contain object-bottom select-none", (i + 0.5) / people.length > 0.5 && "-scale-x-100")} />
                  </div>
                </div>
              </div>
              <div className="relative mt-1.5 flex shrink-0 justify-center">{p.plate ?? <span className="rounded-full bg-surface px-3.5 py-0.5 font-bold">{p.name}</span>}</div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** The same stage in a low band, with someone from outside the scene who asks something. */
export function Asks({ voice, mood, top, children }: { voice: Voice; mood: CastMood; top?: ReactNode; children: ReactNode }) {
  return (
    <section className={cx(wall, "shrink-0")}>
      {floor}
      {top}
      <div className="relative mx-auto flex w-full max-w-[840px] items-end gap-5 px-5 pb-3 sm:gap-8 sm:pb-4">
        <Cast kind={voice} mood={mood} className="w-28 shrink-0 sm:w-48 short:sm:w-36" />
        <div className="relative mb-6 min-w-0 rounded-[26px] bg-surface px-5 py-4 sm:mb-14 sm:px-8 sm:py-6 short:sm:mb-9">
          <span aria-hidden="true" className="absolute top-1/2 -left-2 size-5 -translate-y-1/2 rotate-45 rounded-[4px] bg-surface" />
          <div className="relative">{children}</div>
        </div>
      </div>
    </section>
  );
}
