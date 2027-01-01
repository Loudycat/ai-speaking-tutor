"use client";

import Image from "next/image";
import Link from "next/link";
import { ledge } from "@/components/ui/Button";
import { useNow } from "@/lib/clock";
import { useActiveCourse, useCourseId } from "@/lib/courseStore";
import { kanaFor } from "@/lib/courses/ja/kana";
import { cx } from "@/lib/cx";
import { useCourse } from "@/lib/progressStore";
import { isPassed, todaySound } from "@/lib/soundRound";
import { dayOf, useSounds } from "@/lib/soundStore";
import { understood, useStories } from "@/lib/storyStore";
import { useSessions } from "@/lib/talkStore";
import { Stage, StagePage, StageTitle } from "./ui";

/** Practice beside the lessons: the places for it, each with what comes next there. The phone's way in; a computer has them in its side menu too. */
export function PracticeScreen() {
  const { stories, scenarios, drills } = useActiveCourse();
  const course = useCourseId();
  const { units } = useCourse();
  const read = useStories(), talks = useSessions(), sounds = useSounds(), now = useNow();

  const scene = scenarios.find((x) => !talks.some((t) => t.scenario === x.id && t.goalsMet >= x.goals.length));
  const story = stories.find((s) => units.some((u) => u.id === s.unit && u.status !== "locked") && !understood(read[s.id]));
  const sound = todaySound(drills, sounds, now === null ? "" : dayOf(now));

  return (
    <StagePage current="practice" stage={<Stage art="momo-ready"><StageTitle title="Practice" note="Use what you’ve learned." /></Stage>}>
      <ul className="grid gap-3 lg:gap-4">
        <Door href="/free-talk" tone="lilac" title="Free talk" about="Talk with an AI partner" next={scene ? `Next: ${scene.title}` : "Every situation is done"} picture="/talk/maya-chat.webp" wide />
        <Door href="/story" tone="mint" title="Stories" about="Follow a little play" next={story ? `Next: ${story.title}` : "All your stories are read"} picture="/cast/sunny-read.webp" />
        <Door href="/sound-clinic" tone="peach" title="Sound clinic" about="Train one sound at a time" next={isPassed(sound, sounds) ? "Every sound is done" : `Today: ${sound.title}`} picture="/cast/pip-listen.webp" />
        {course === "ja" && <Door href="/kana" tone="butter" title="Kana" about="Read and write the Japanese letters" next={`Now: ${kanaFor(units.find((u) => u.status === "current")?.id ?? units.length).map((s) => s.title).join(" and ")}`} picture="/cast/maya-talk.webp" />}
      </ul>
    </StagePage>
  );
}

const tones = { lilac: "bg-[var(--color-pastel-lilac)]", mint: "bg-[var(--color-pastel-mint-2)]", peach: "bg-[var(--color-pastel-peach)]", butter: "bg-[var(--color-pastel-butter)]" };

/** One place to practise: the whole box is the link. */
function Door({ href, tone, title, about, next, picture, wide }: { href: string; tone: keyof typeof tones; title: string; about: string; next: string; picture: string; /** A wide scene, not one character. */ wide?: boolean }) {
  return (
    <li>
      <Link href={href} className={cx("relative flex min-h-30 items-center overflow-clip rounded-[26px] py-3 pl-5 [--ledge:var(--color-line)] transition-[translate,box-shadow] duration-fast active:translate-x-[3px] active:translate-y-[3px] active:shadow-none lg:min-h-44 lg:pl-7", tones[tone], ledge)}>
        <span className="relative min-w-0 flex-1">
          <span className="block font-display text-2xl leading-tight lg:text-4xl">{title}</span>
          <span className="mt-0.5 block leading-snug lg:text-lg">{about}</span>
          <span className="mt-2 block leading-snug font-bold text-balance">{next}</span>
        </span>
        <span className="relative -mb-3 flex w-28 min-[380px]:w-32 shrink-0 justify-center self-end sm:w-44 lg:w-56"><Image src={picture} alt="" width={wide ? 1000 : 512} height={wide ? 740 : 512} unoptimized loading="eager" draggable={false} className="h-auto max-h-28 w-full object-contain object-bottom select-none lg:max-h-40" /></span>
      </Link>
    </li>
  );
}
