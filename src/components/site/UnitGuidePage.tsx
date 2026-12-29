"use client";

import Link from "next/link";
import { HERO_BUTTON } from "@/components/home/HomeHero";
import { courseName, getCourse, type CourseId, type Phrase } from "@/lib/course";
import { cx } from "@/lib/cx";
import { guideUnits, slug } from "@/lib/site";
import { bandTitle, band, Block, card, Cta, PageHero, SectionHead, SiteShell, wrap } from "./Site";
import { PlayButton } from "./TryPhrases";

/** A unit's phrases and guidebook as a public page: everything written out, with a recording for each phrase. */
export function UnitGuidePage({ id, unitId, audio }: { id: CourseId; unitId: number; /** The recordings, by what is said. */ audio: Record<string, string> }) {
  const course = getCourse(id), { meta } = course;
  const name = courseName(meta), units = guideUnits(id), at = units.findIndex((u) => u.id === unitId), unit = units[at];
  const guide = course.guideFor(unitId)!;
  const lessons = course.defs[unitId];
  const near = [units[at - 1], units[at + 1]].filter(Boolean);

  const row = (p: Phrase) => {
    const src = audio[p.es];
    return (
      <li key={p.es} className="flex items-center gap-4 rounded-[20px] border-2 border-line bg-surface px-4 py-3">
        {src && <PlayButton text={p.es} src={src} />}
        <span className="min-w-0"><b lang={meta.htmlLang} className="block text-[18px] leading-snug text-accent-ink">{p.es}</b><span className="text-[16px] text-ink-muted">{p.en}</span></span>
      </li>
    );
  };

  return (
    <SiteShell>
      <PageHero title={unit.title} accent={`in ${name}`} kind="sunny" mood="talk" text={guide.intro}>
        <Link href="/onboarding" className={cx(HERO_BUTTON, "bg-[#ffffff] text-accent-ink")}>Practice this out loud</Link>
        <Link href={`/languages/${id}`} className={cx(HERO_BUTTON, "bg-[rgb(255_255_255/0.14)] text-[#ffffff]")}>The whole course</Link>
      </PageHero>

      <Block>
        <section aria-labelledby="phrases" className={wrap}>
          <SectionHead id="phrases" title="The phrases" note="Tap one to hear it." />
          <div className="mt-8 grid gap-x-6 gap-y-8 lg:grid-cols-2">
            {lessons.map((l, i) => ({ title: unit.lessons[i], phrases: l.phrases })).filter((l, i) => i < lessons.length - 1 || lessons.length === 1).map((l) => (
              <div key={l.title}><h3 className="font-display text-[24px] font-bold">{l.title}</h3><ul className="mt-3 grid gap-2">{l.phrases.map(row)}</ul></div>
            ))}
          </div>
        </section>
      </Block>

      <Block>
        <section aria-labelledby="how" className={wrap}>
          <div className={band} style={{ background: "var(--tint-blue)" }}>
            <h2 id="how" className={bandTitle}>How it works</h2>
            <div className="mt-8 grid gap-4 lg:grid-cols-2">
              {guide.notes.map((n) => (
                <div key={n.title} className={card}>
                  <h3 className="font-display text-[24px] leading-tight font-bold">{n.title}</h3>
                  <p className="mt-2 text-[17px] leading-[26px]">{n.text}</p>
                  <ul className="mt-4 grid gap-2">{(n.show ?? [0, 1]).map((k) => n.examples[k]).filter(Boolean).map(row)}</ul>
                </div>
              ))}
            </div>
          </div>
        </section>
      </Block>

      <Block>
        <div className={cx(wrap, "grid items-start gap-10 lg:grid-cols-2")}>
          <section aria-labelledby="sounds">
            <SectionHead id="sounds" title="Sounds to listen for" />
            <ul className="mt-6 grid gap-2">{guide.sounds.map((s) => row({ es: s.word, en: s.tip }))}</ul>
          </section>
          <section aria-labelledby="regions">
            <SectionHead id="regions" title={`${meta.variety} and ${meta.teach.otherVariety}`} />
            <ul className="mt-6 grid gap-2">
              {guide.regional.map((r) => (
                <li key={r.en} className="rounded-[20px] border-2 border-line bg-surface px-5 py-4 text-[17px]">
                  <b>{r.en}</b>
                  <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-4"><dt className="text-ink-muted">{meta.variety}</dt><dd lang={meta.htmlLang}>{r.spain}</dd><dt className="text-ink-muted">{meta.teach.otherVariety}</dt><dd lang={meta.htmlLang}>{r.latam}</dd></dl>
                  {r.note && <p className="mt-2 text-[16px] text-ink-muted">{r.note}</p>}
                </li>
              ))}
            </ul>
          </section>
        </div>
      </Block>

      <Block>
        <nav aria-label="Other units" className={cx(wrap, "grid gap-4 sm:grid-cols-2")}>
          {near.map((u) => <Link key={u.id} href={`/languages/${id}/${slug(u.title)}`} className={cx(card, "transition-colors hover:bg-surface-2")}><span className="block text-[16px] text-ink-muted">Unit {u.id}</span><span className="font-display text-[24px] leading-tight font-bold">{u.title}</span></Link>)}
        </nav>
      </Block>

      <Block><Cta title="Now say it yourself" /></Block>
    </SiteShell>
  );
}
