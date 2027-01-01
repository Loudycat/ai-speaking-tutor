"use client";

import { useEffect, useState } from "react";
import { buttonClasses } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/lib/cx";
import { listenMessage, scoreSpeech, useCanListen, useListen } from "@/lib/listen";

export type SpokenPhrase = { es: string; en: string; /** Its recording. */ src: string };

let player: HTMLAudioElement | null = null;
let over: (() => void) | null = null; // tells whoever is playing now that it ended
const stop = () => { player?.pause(); over?.(); over = null; };

/** One recording at a time on a public page. The app's own player follows the learner's course, which a visitor doesn't have. */
export function useRecording() {
  const [playing, setPlaying] = useState<string | null>(null);
  const play = (src: string) => {
    stop();
    const a = (player ??= new Audio()), mine = () => setPlaying(null);
    over = mine;
    a.onended = a.onerror = () => { if (over === mine) stop(); };
    a.src = src;
    setPlaying(src);
    a.play().catch(() => { if (over === mine) stop(); });
  };
  useEffect(() => stop, []);
  return { play, playing };
}

/** A round button that plays one recording. */
export function PlayButton({ text, src }: { text: string; src: string }) {
  const { play, playing } = useRecording();
  return <button type="button" aria-label={playing ? "Stop" : `Hear ${text}`} onClick={() => (playing ? stop() : play(src))} className="grid size-11 shrink-0 place-items-center rounded-full bg-primary text-on-primary transition-transform duration-fast active:scale-95"><Icon name={playing ? "stop" : "play"} size={16} /></button>;
}

/** The first things a course teaches, to hear and to say right here, before signing up. */
export function TryPhrases({ phrases, locale, lang }: { phrases: SpokenPhrase[]; locale: string; lang: string }) {
  const { play, playing } = useRecording();
  const canListen = useCanListen();
  const { listen, stop: done, listening, checking } = useListen(locale);
  const [at, setAt] = useState<number | null>(null); // the phrase being said, or said last
  const [result, setResult] = useState<{ good: boolean; text: string } | null>(null);
  const busy = listening || checking;

  const say = async (i: number) => {
    stop();
    setAt(i);
    setResult(null);
    const r = await listen();
    if (!r.ok) { setResult({ good: false, text: listenMessage[r.reason] }); return; }
    const good = scoreSpeech(phrases[i].es, r.alternatives, locale).score >= 80;
    setResult({ good, text: good ? "That came through." : `I heard “${r.alternatives[0]}”. Listen once more, then try again.` });
  };

  return (
    <ul className="mt-8 grid gap-4 lg:grid-cols-2">
      {phrases.map((p, i) => (
        <li key={p.es} className="rounded-[28px] border-2 border-line bg-surface p-6 md:p-7">
          <p lang={lang} className="font-display text-[clamp(1.6rem,2.6vw,2.1rem)] leading-tight font-bold text-balance text-accent-ink">{p.es}</p>
          <p className="mt-1 text-[17px] text-ink-muted">{p.en}</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <button type="button" aria-label={`Hear ${p.es}`} onClick={() => (playing === p.src ? stop() : play(p.src))} disabled={busy} className={buttonClasses("secondary", "lg")}><Icon name={playing === p.src ? "stop" : "play"} size={18} /> {playing === p.src ? "Playing…" : "Hear it"}</button>
            {canListen && (
              <button type="button" aria-label={busy && at === i ? "Stop listening" : `Say ${p.es}`} onClick={() => { if (listening) done(); else void say(i); }} disabled={checking || (busy && at !== i)} className={buttonClasses("primary", "lg")}>
                <Icon name={listening && at === i ? "stop" : "mic"} size={18} /> {listening && at === i ? "Listening…" : checking && at === i ? "Checking…" : "Say it"}
              </button>
            )}
          </div>
          <p role="status" className={cx("text-[16px] font-bold", at === i && result && "mt-4", result?.good ? "text-success" : "text-warning")}>{at === i && result?.text}</p>
        </li>
      ))}
    </ul>
  );
}
