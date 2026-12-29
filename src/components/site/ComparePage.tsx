"use client";

import Link from "next/link";
import { HERO_BUTTON } from "@/components/home/HomeHero";
import { COURSES } from "@/lib/course";
import { checked, type Comparison } from "@/lib/comparisons";
import { cx } from "@/lib/cx";
import { APP_NAME } from "@/lib/site";
import { band, bandTitle, Block, Cta, PageHero, SectionHead, SiteShell, wrap } from "./Site";

/** Us and one other app, side by side: when to pick them, when to pick us, the facts and where they come from. */
export function ComparePage({ c }: { c: Comparison }) {
  const rows: [string, string, string][] = [
    ["Languages", `${COURSES.length}`, c.facts.languages],
    ["How far it goes", "A2 in every language", c.facts.level],
    ["Free", "The whole course", c.facts.free],
    ["Talking with an AI partner", "Free talk, in Premium", c.facts.ai],
  ];
  return (
    <SiteShell>
      <PageHero title={`${APP_NAME} or ${c.name}?`} accent="It depends on what you want." kind="maya" mood="think"
        text={`${c.name} is a good app, and for many people the better choice. Here is when it is, and when we are.`}>
        <Link href="/languages" className={cx(HERO_BUTTON, "bg-[#ffffff] text-accent-ink")}>See our languages</Link>
      </PageHero>

      <Block>
        <div className={cx(wrap, "grid gap-4 md:grid-cols-2")}>
          {([[c.name, c.them, "var(--tint-blue)"], [APP_NAME, c.us, "var(--tint-lilac)"]] as const).map(([name, reasons, tint]) => (
            <section key={name} aria-label={`Pick ${name} if`} className={band} style={{ background: tint }}>
              <h2 className={bandTitle}>Pick {name} if</h2>
              <ul className="mt-6 grid gap-4 text-[18px] leading-[28px]">{reasons.map((r) => <li key={r} className="border-t-2 border-line pt-4">{r}</li>)}</ul>
            </section>
          ))}
        </div>
      </Block>

      <Block>
        <section aria-labelledby="facts" className={wrap}>
          <SectionHead id="facts" title="Side by side" />
          <div className="mt-8 overflow-hidden rounded-[28px] border-2 border-line bg-surface">
            <table className="w-full text-left text-[16px] md:text-[17px]">
              <thead><tr className="border-b-2 border-line font-display text-[18px] md:text-[20px]"><th scope="col" className="px-4 py-4 md:px-7"><span className="sr-only">What</span></th><th scope="col" className="bg-primary-soft px-3 py-4 text-accent-ink md:px-7">{APP_NAME}</th><th scope="col" className="px-3 py-4 md:px-7">{c.name}</th></tr></thead>
              <tbody>{rows.map(([what, us, them]) => <tr key={what} className="border-b border-line align-top last:border-b-0"><th scope="row" className="px-4 py-4 font-bold md:px-7">{what}</th><td className="bg-primary-soft px-3 py-4 md:px-7">{us}</td><td className="px-3 py-4 md:px-7">{them}</td></tr>)}</tbody>
            </table>
          </div>
          <p className="mt-5 text-[16px] text-ink-muted">
            Checked on {checked}. Apps change, so look before you pay. What we say about {c.name} comes from:{" "}
            {c.sources.map((s, i) => <span key={s.href}>{i > 0 && ", "}<a href={s.href} className="font-bold text-primary underline">{s.text}</a></span>)}. {APP_NAME} has no connection with {c.name}.
          </p>
        </section>
      </Block>

      <Block><Cta title="Try saying something" /></Block>
    </SiteShell>
  );
}
