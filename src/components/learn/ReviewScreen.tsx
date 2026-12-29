"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useRef } from "react";
import { Button, buttonClasses } from "@/components/ui/Button";
import { useCourseId } from "@/lib/courseStore";
import { cx } from "@/lib/cx";
import { dueCards, useSaved, useToday, type Card } from "@/lib/progressStore";
import { minutesFor, ROUND, strength } from "@/lib/reviewRound";
import { ReviewPlayer } from "./ReviewPlayer";
import { Stage, StagePage, StageTitle } from "./ui";

/**
 * Daily spaced repetition: a phrase you knew comes back later and later, a missed one tomorrow. /review?round=today
 * opens the phrases that are due and ?round=weak the ones that stick least, so the browser's back button closes them.
 */
export function ReviewScreen() {
  const course = useCourseId();
  return (
    <Suspense fallback={<Review key={course} />}>
      <FromAddress key={course} />
    </Suspense>
  );
}

function FromAddress() {
  return <Review round={useSearchParams().get("round")} />;
}

const phrases = (n: number) => `${n} phrase${n === 1 ? "" : "s"}`;

function Review({ round }: { round?: string | null }) {
  const saved = useSaved(), today = useToday();
  const due = dueCards(saved, today), all = Object.values(saved.cards);
  const pushed = useRef(false); // the round was opened from here, so going back leads here
  const open = (kind: string) => { pushed.current = true; window.history.pushState(null, "", `/review?round=${kind}`); window.scrollTo({ top: 0 }); };
  const back = () => { if (pushed.current) window.history.back(); else window.history.replaceState(null, "", "/review"); };

  if (today && (round === "today" || round === "weak")) {
    const weakest = (): Card[] => [...all].sort((a, b) => a.stage - b.stage || b.misses - a.misses);
    return <ReviewPlayer key={round} cards={() => (round === "today" || due.length > 0 ? due : weakest())} waiting={due.length} onExit={back} />;
  }

  const now = Math.min(due.length, ROUND), later = due.length - now;
  const soon = all.map((c) => c.due).filter((d) => today && d > today).sort()[0];
  const coming = all.filter((c) => c.due === soon).length;
  return (
    <StagePage current="review" stage={
      <Stage art={today && all.length > 0 && due.length === 0 ? "momo-trophy" : "momo-cards"}>
        <StageTitle title="Review" note="Say the phrases you’ve learned from memory, just before you would forget them." />
      </Stage>
    }>
      {!today ? <p className="text-ink-muted">Loading your phrases…</p> : all.length === 0 ? (
        <section>
          <h2 className={heading}>Nothing to review yet</h2>
          <p className={lead}>Finish a lesson and its phrases come here.</p>
          <Link href="/lesson" className={cx(buttonClasses("primary", "xl"), "mt-6")}>Start a lesson</Link>
        </section>
      ) : (
        <>
          <section>
            <h2 className={heading}>{due.length > 0 ? `${phrases(now)} for now` : "All caught up"}</h2>
            <p className={lead}>{due.length > 0
              ? <>About {minutesFor(now)} minute{minutesFor(now) === 1 ? "" : "s"}.{later > 0 && ` ${later} more can wait for another round.`}</>
              : <>{soon && `${phrases(coming)} come${coming === 1 ? "s" : ""} back ${dayName(soon, today)}.`}</>}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              {due.length > 0 ? <Button size="xl" className="min-w-44" onClick={() => open("today")}>Start</Button> : (
                <>
                  <Link href="/course" className={buttonClasses("primary", "xl")}>Back to my lessons</Link>
                  <Button variant="secondary" size="xl" onClick={() => open("weak")}>Practice the weakest</Button>
                </>
              )}
            </div>
          </section>
          <Strength cards={all} />
        </>
      )}
    </StagePage>
  );
}

const heading = "font-display text-4xl text-balance lg:text-5xl";
const lead = "mt-2 text-lg text-ink-muted";

/** "tomorrow", or the day of the week, or the date. */
function dayName(day: string, today: string) {
  const at = new Date(`${day}T12:00`), away = Math.round((at.getTime() - new Date(`${today}T12:00`).getTime()) / 86400000);
  return away === 1 ? "tomorrow" : `on ${at.toLocaleDateString("en", away < 7 ? { weekday: "long" } : { month: "long", day: "numeric" })}`;
}

/** All the learner's phrases in one bar, by how long they stick. */
function Strength({ cards }: { cards: Card[] }) {
  const n = strength(cards);
  const parts = [
    { n: n.strong, label: "Stick for weeks", fill: "bg-success" },
    { n: n.growing, label: "Getting there", fill: "bg-warning" },
    { n: n.fresh, label: "New or missed", fill: "bg-primary" },
  ];
  return (
    <section aria-labelledby="stick" className="mt-10 border-t-2 border-line pt-6">
      <h2 id="stick" className="font-display text-2xl">Your {phrases(cards.length)}</h2>
      <div aria-hidden="true" className="mt-3 flex h-4 gap-1 overflow-hidden rounded-full">{parts.filter((p) => p.n > 0).map((p) => <span key={p.label} className={cx("min-w-2", p.fill)} style={{ flexGrow: p.n }} />)}</div>
      <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-1">{parts.map((p) => <li key={p.label} className="flex items-center gap-2"><span aria-hidden="true" className={cx("size-3 rounded-full", p.fill)} /><b>{p.n}</b> {p.label}</li>)}</ul>
    </section>
  );
}
