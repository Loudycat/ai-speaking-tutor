"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useRef, useState } from "react";
import { usePreloadCast } from "@/components/buddy/Cast";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { useAccount } from "@/lib/account";
import { usePremium } from "@/lib/premium";
import { cx } from "@/lib/cx";
import { forgetFact, useFacts } from "@/lib/memory";
import { addToReview, useCourse, useSaved, wholeMinutes } from "@/lib/progressStore";
import { rehearsalScene, rehearsalUnit } from "@/lib/rehearsal";
import { useActiveCourse, useCourseId } from "@/lib/courseStore";
import { topicsWith } from "@/lib/talkScenes";
import { clearSessions, commonFixes, useSessions, type Fix } from "@/lib/talkStore";
import { artOf } from "./scenes";
import { TalkLine, TalkPlayer, type Closed, type Talk } from "./TalkPlayer";
import { panel, PictureButton, spans, Stage, StagePage, StageTitle, type StageArt } from "./ui";

/** Maya takes her key at a hotel desk, one of the situations. */
const chatScene: StageArt = { src: "/talk/maya-key.webp", w: 1000, h: 526 };

/**
 * Talking with an AI partner. Premium: the server decides who is allowed in. One role-play is free for everyone, because it
 * runs from a script (/free-talk?scene=free). /free-talk?scene=taxi opens a role-play and /free-talk?topic=travel an open chat, so the browser's back button closes them. Starts afresh when the learner
 * switches course.
 */
export function FreeTalkScreen() {
  const course = useCourseId();
  return (
    <Suspense fallback={<Picker key={course} />}>
      <FromAddress key={course} />
    </Suspense>
  );
}

function FromAddress() {
  const params = useSearchParams();
  return <Picker scene={params.get("scene")} topic={params.get("topic")} />;
}

function Picker({ scene, topic }: { scene?: string | null; topic?: string | null }) {
  usePreloadCast(); // so the people are there when a talk opens
  const course = useActiveCourse();
  const { scenarios, meta, taste } = course;
  const { units } = useCourse();
  const { signedIn, pending } = useAccount();
  const premium = usePremium();
  const facts = useFacts();
  const { remember } = useSaved();
  const sessions = useSessions();
  const [mode, setMode] = useState<"scenarios" | "open" | "past">(topic ? "open" : "scenarios");
  const [confirmClear, setConfirmClear] = useState(false);
  const [closed, setClosed] = useState<Closed | null>(null);
  const topics = topicsWith(meta.partner);

  const pushed = useRef(false); // the talk was opened from here, so going back leads here
  const openAt = (query: string) => { pushed.current = true; window.history.pushState(null, "", `/free-talk?${query}`); window.scrollTo({ top: 0 }); };
  const back = () => { if (pushed.current) window.history.back(); else window.history.replaceState(null, "", "/free-talk"); };

  const guest = !signedIn || closed === "sign-in";
  const locked = !pending && (guest || closed === "premium");
  const sc = scenarios.find((x) => x.id === scene), about = topics.find((x) => x.id === topic);
  const talk: Talk | null = sc ? { id: sc.id, title: sc.title, about: sc.title, scenario: sc } : about ? { id: about.id, title: about.label, about: about.about, scenario: null } : null;

  const unit = rehearsalUnit(units), free = rehearsalScene(course, unit), art = artOf(meta.id, unit);
  const picture = typeof art === "string" ? { src: `/cast/${art}.webp`, w: 512, h: 512 } : art;
  if (scene === "free") {
    return <TalkPlayer key="free" onExit={back} onClosed={back} talk={{ id: free.scene.id, title: free.scene.title, about: free.scene.title, scenario: free.scene, script: free.cp, scene: { picture, voice: free.cp.kind, place: free.scene.title, them: free.cp.who.charAt(0).toUpperCase() + free.cp.who.slice(1), again: "Once more?" } }} />;
  }
  const freeButton = <PictureButton span="col-span-5" picture={picture.src} title={free.scene.title} blurb="A short role-play, one line at a time" tag="Free" onClick={() => openAt("scene=free")} />;
  if (talk && !locked && closed !== "down") return <TalkPlayer key={talk.id} talk={talk} onExit={back} onClosed={(why) => { setClosed(why); back(); }} />;

  /** The most goals reached in a role-play so far, or -1. */
  const best = (id: string) => sessions.reduce((n, x) => (x.scenario === id ? Math.max(n, x.goalsMet) : n), -1);
  const next = scenarios.find((x) => best(x.id) < x.goals.length)?.id;

  const memory = (
    <section aria-labelledby="mem">
      <h2 id="mem" className="font-display text-2xl">What {meta.partner} remembers</h2>
      {!remember ? <p className="mt-1 text-ink-muted">Remembering is off. You can turn it on in <Link href="/settings/memory" className="font-bold text-accent-ink underline">Settings</Link>.</p> : facts.length === 0 ? <p className="mt-1 text-ink-muted">Nothing yet. Tell her about yourself and she’ll remember the small things.</p> : (
        <ul className="mt-3 flex flex-wrap gap-2">
          {facts.map((f) => (
            <li key={f} className="flex items-center gap-1.5 rounded-full bg-surface-2 py-1 pl-3 pr-1.5 text-sm">{f}
              <button type="button" aria-label={`Forget: ${f}`} onClick={() => forgetFact(f)} className="grid size-6 place-items-center rounded-full hover:bg-primary-soft">✕</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  return (
    <StagePage current="talk" fill={!locked && closed !== "down"} fixed stage={
      <Stage art={closed === "down" ? "maya-sad" : chatScene}>
        {premium && <p className="mb-2"><span className="inline-flex items-center gap-1 rounded-full bg-warning-soft px-3 py-1 text-sm font-bold text-warning">★ Premium</span></p>}
        <StageTitle title="Free talk" note={`Real talks in simple ${meta.language}. Nobody stops you while you speak: the corrections wait until the end.`} />
      </Stage>
    }>
      {locked ? (
        <div>
          <section>
            <h2 className="font-display text-3xl">{guest ? `Sign in to talk with ${meta.partner}` : "Premium: unlimited free talk"}</h2>
            <ul className="mt-4 grid gap-3">
              {["Six situations with things to get done, or open conversation", "The few things worth fixing at the end, saved to review", `${meta.partner} remembers your name, city and hobbies`, "Do it again without the help, and hear yourself get faster"].map((t) => (
                <li key={t} className="flex gap-2"><Icon name="check" size={20} strokeWidth={2.75} className="mt-0.5 shrink-0 text-success" />{t}</li>
              ))}
            </ul>
            <Link href={guest ? "/sign-in" : "/paywall"} className={cx(buttonClasses("primary", "lg"), "mt-6")}>{guest ? "Sign in" : "See Premium"}</Link>
          </section>
          <section className="mt-8 border-t-2 border-line pt-6" aria-labelledby="free">
            <h2 id="free" className="font-display text-2xl">Try a role-play for free</h2>
            <div className="mt-3 grid grid-cols-5">{freeButton}</div>
          </section>
          <section className="mt-8 border-t-2 border-line pt-6" aria-labelledby="taste">
            <h2 id="taste" className="mb-3 font-display text-2xl">A taste</h2>
            <ol className="grid gap-5">{taste.map((t, i) => <TalkLine key={i} line={{ who: t.who === "partner" ? "lucia" : "you", es: t.es, en: t.en }} english />)}</ol>
          </section>
        </div>
      ) : closed === "down" ? (
        <div>
          <h2 className="font-display text-3xl">{meta.partner} isn’t available right now</h2>
          <p className="mt-1 text-ink-muted">The talk service is switched off. Your stories and lessons still work, and so does this role-play:</p>
          <div className="mt-4 grid grid-cols-5">{freeButton}</div>
          <Button size="lg" className="mt-5" onClick={() => setClosed(null)}>Try again</Button>
        </div>
      ) : (
        <section aria-labelledby="pick" className="flex flex-1 flex-col">
          <div role="tablist" aria-label="Kind of conversation" className="flex flex-wrap gap-2">
            {([["scenarios", "Role-plays"], ["open", "Open chat"], ["past", "Your talks"]] as const).map(([v, l]) => <button key={v} role="tab" aria-selected={mode === v} type="button" onClick={() => setMode(v)} className={buttonClasses(mode === v ? "primary" : "secondary", "md")}>{l}</button>)}
          </div>
          <h2 id="pick" className="mt-5 font-display text-3xl lg:mt-4 short:lg:mt-3">{mode === "scenarios" ? "Pick a situation" : mode === "open" ? "What shall we talk about?" : "Your talks"}</h2>
          <p className="text-ink-muted">{mode === "scenarios" ? `Each one has three things to get done in ${meta.language}.` : mode === "open" ? `Just a chat with ${meta.partner}, without goals.` : sessions.length > 0 ? "How your conversations went, and what to work on." : "Your conversations show up here after your first one."}</p>
          {mode !== "past" && (
            <div className="mt-4 grid grid-cols-5 gap-3 pb-2 sm:gap-4 lg:flex-1 lg:auto-rows-fr lg:pb-3 short:lg:mt-3 short:lg:gap-3">
              {mode === "scenarios" && !premium && freeButton}
              {mode === "scenarios"
                ? scenarios.map((x, k) => { const n = best(x.id); return <PictureButton key={x.id} span={spans[k % spans.length]} picture={`/talk/${x.id}.webp`} title={x.title} blurb={x.blurb} tag={n >= x.goals.length ? "✓ Done" : x.id === next ? "Up next" : n > 0 ? `${n} of ${x.goals.length}` : undefined} onClick={() => openAt(`scene=${x.id}`)} />; })
                : topics.map((t, k) => <PictureButton key={t.id} span={spans[k % spans.length]} picture={t.picture} title={t.label} blurb={t.blurb} onClick={() => openAt(`topic=${t.id}`)} />)}
            </div>
          )}

          {mode === "past" && sessions.length > 0 && (
            <div className="mt-6 grid gap-6">
              <section className={panel} aria-labelledby="prog">
                <h2 id="prog" className="font-display text-2xl">Your conversations</h2>
                <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-surface-2 py-3"><dt className="text-sm text-ink-muted">Conversations</dt><dd className="font-display text-3xl">{sessions.length}</dd></div>
                  <div className="rounded-xl bg-surface-2 py-3"><dt className="text-sm text-ink-muted">Turns in {meta.language}</dt><dd className="font-display text-3xl">{sessions.reduce((n, x) => n + x.turns, 0)}</dd></div>
                  <div className="rounded-xl bg-surface-2 py-3"><dt className="text-sm text-ink-muted">Minutes</dt><dd className="font-display text-3xl">{wholeMinutes(sessions.reduce((n, x) => n + x.minutes, 0))}</dd></div>
                </dl>
                <ul className="mt-4 grid gap-2">
                  {sessions.slice(0, 5).map((x) => (
                    <li key={x.at} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-2 px-4 py-2.5">
                      <span><strong>{x.title}</strong> <span className="text-sm text-ink-muted">· {new Date(x.at).toLocaleDateString()}</span></span>
                      <span className="text-sm text-ink-muted">{x.goalsTotal > 0 ? `${x.goalsMet}/${x.goalsTotal} goals · ` : ""}{x.turns} turns · {x.fixes.length} {x.fixes.length === 1 ? "fix" : "fixes"}</span>
                    </li>
                  ))}
                </ul>
              </section>
              <CommonFixes list={commonFixes(sessions)} />
              <div>{confirmClear ? <span className="flex items-center gap-2"><Button variant="ghost" size="md" onClick={() => setConfirmClear(false)}>Cancel</Button><Button variant="danger" size="md" onClick={() => { clearSessions(); setConfirmClear(false); }}>Yes, clear history</Button></span> : <button type="button" onClick={() => setConfirmClear(true)} className="text-sm font-bold text-ink-muted underline">Clear conversation history</button>}</div>
            </div>
          )}
          {mode === "past" && <div className="mt-8 border-t-2 border-line py-6">{memory}</div>}
        </section>
      )}
    </StagePage>
  );
}

/** The mistakes that keep coming back across conversations. */
function CommonFixes({ list }: { list: { fix: Fix; n: number }[] }) {
  const lang = useActiveCourse().meta.htmlLang;
  const [added, setAdded] = useState(false);
  if (list.length === 0) return null;
  return (
    <section className={panel} aria-labelledby="common">
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="common" className="font-display text-2xl">Keeps coming up</h2>
        {added ? <span className="text-success">Added to your review</span> : <Button variant="secondary" size="md" onClick={() => { list.slice(0, 8).forEach((x) => addToReview({ es: x.fix.tryInstead, en: x.fix.en })); setAdded(true); }}>Add all to review</Button>}</div>
      <ul className="mt-3 grid gap-2">
        {list.slice(0, 6).map(({ fix, n }) => (
          <li key={fix.tryInstead} className="rounded-xl bg-surface-2 px-4 py-3">
            <p><span lang={lang} className="text-ink-muted line-through">{fix.youSaid}</span> <strong lang={lang} className="text-accent-ink">{fix.tryInstead}</strong> <span className="text-sm text-ink-muted">· {fix.en}</span></p>
            <p className="text-sm text-ink-muted">{fix.why}{n > 1 ? ` · came up ${n} times` : ""}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
