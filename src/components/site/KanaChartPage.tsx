"use client";

import Link from "next/link";
import { HERO_BUTTON } from "@/components/home/HomeHero";
import { kanaChart, readingOf, type KanaStep } from "@/lib/courses/ja/kana";
import { cx } from "@/lib/cx";
import { band, bandTitle, Block, card, Cta, PageHero, SectionHead, SiteShell, wrap } from "./Site";
import { useRecording } from "./TryPhrases";

const SCRIPTS: { id: KanaStep["script"]; title: string; note: string; tint: string }[] = [
  { id: "hiragana", title: "Hiragana", note: "Start with these. They spell Japanese words and the small words between them.", tint: "var(--tint-blue)" },
  { id: "katakana", title: "Katakana", note: "The same sounds with other shapes. They mostly spell words from other languages, like コーヒー, coffee.", tint: "var(--tint-pink)" },
];

/** Said just like じ and ず, and rare, so the course leaves them out. A full chart has them. */
const RARE: Record<string, { reading: string; like: string }> = { ぢ: { reading: "ji", like: "じ" }, づ: { reading: "zu", like: "ず" }, ヂ: { reading: "ji", like: "ジ" }, ヅ: { reading: "zu", like: "ズ" } };
const full = (cells: (string | null)[]) => cells.map((k, i) => (k !== null ? k : /[だダ]/.test(cells[i - 1] ?? "") ? (cells[i - 1] === "だ" ? "ぢ" : "ヂ") : /[だダ]/.test(cells[i - 2] ?? "") ? (cells[i - 2] === "だ" ? "づ" : "ヅ") : null));

const FACTS = [
  { title: "One letter, one sound", text: "Almost every letter is a whole beat: か is “ka”, not “k” and “a”. Read them in a row and you have the word." },
  { title: "Two dots change the sound", text: "か is “ka”, and が with two dots is “ga”. A small circle turns は “ha” into ぱ “pa”. ぢ and づ are rare, and sound like じ and ず." },
  { title: "Small letters join in", text: "A small ゃ, ゅ or ょ melts into the letter before it: き and ゃ make きゃ, “kya”, in one beat." },
  { title: "は is sometimes “wa”", text: "After the topic of a sentence, は is said “wa”. You hear it in こんにちは, konnichiwa." },
];

/** Both kana charts as a public page: every letter written out, and its recording when you tap it. */
export function KanaChartPage({ audio }: { /** The recordings, by letter. */ audio: Record<string, string> }) {
  const { play, playing } = useRecording();
  return (
    <SiteShell>
      <PageHero title="Hiragana and katakana" accent="with sound." kind="maya" mood="talk" text="All the letters of Japanese kana on one page. Tap a letter to hear it.">
        <a href="#hiragana" className={cx(HERO_BUTTON, "bg-[#ffffff] text-accent-ink")}>Hiragana</a>
        <a href="#katakana" className={cx(HERO_BUTTON, "bg-[rgb(255_255_255/0.14)] text-[#ffffff]")}>Katakana</a>
      </PageHero>

      {SCRIPTS.map((s) => (
        <Block key={s.id}>
          <section id={s.id} aria-labelledby={`${s.id}-title`} className={cx(wrap, "scroll-mt-24")}>
            <div className={cx(band, "px-4! md:px-12!")} style={{ background: s.tint }}>
              <h2 id={`${s.id}-title`} className={bandTitle}>{s.title}</h2>
              <p className="mt-3 max-w-[40rem] text-[17px] text-ink-muted">{s.note}</p>
              <div className="mt-8 grid items-start gap-x-10 gap-y-9 lg:grid-cols-2">
                {kanaChart(s.id).map((part) => (
                  <div key={part.title} className={cx(part.title === "The basic ones" && "lg:row-span-2")}>
                    <h3 className="font-display text-[24px] font-bold">{part.title}</h3>
                    <ul className={cx("mt-3 grid gap-2", part.row === 5 ? "grid-cols-5" : "grid-cols-3 sm:grid-cols-6")}>
                      {full(part.cells).map((k, i) => {
                        if (k === null) return <li key={i} aria-hidden="true" />;
                        const src = audio[RARE[k]?.like ?? k], on = !!src && playing === src;
                        return (
                          <li key={i}>
                            <button type="button" disabled={!src} onClick={() => play(src)} className={cx("flex w-full flex-col items-center rounded-[16px] border-2 pt-2 pb-1.5 transition-colors duration-fast", on ? "border-primary bg-primary text-on-primary" : "border-line bg-surface enabled:hover:border-primary")}>
                              <span lang="ja" className="text-[1.8rem] leading-tight whitespace-nowrap">{k}</span>
                              <span className={cx("text-[16px] leading-tight", !on && "text-ink-muted")}>{RARE[k]?.reading ?? readingOf(k)}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </Block>
      ))}

      <Block>
        <section aria-labelledby="read" className={wrap}>
          <SectionHead id="read" title="How to read them" />
          <ul className="mt-8 grid gap-4 md:grid-cols-2">
            {FACTS.map((f) => <li key={f.title} className={card}><h3 className="font-display text-[24px] leading-tight font-bold">{f.title}</h3><p className="mt-2 text-[17px] leading-[26px]">{f.text}</p></li>)}
          </ul>
          <p className="mt-6 text-[17px]">Ready for whole words? <Link href="/languages/ja" className="font-bold text-primary underline underline-offset-4">See the Japanese course</Link></p>
        </section>
      </Block>

      <Block><Cta title="Now say something in Japanese" /></Block>
    </SiteShell>
  );
}
