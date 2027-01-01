"use client";

import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { useActiveCourse } from "@/lib/courseStore";
import { setPrefs, useSaved } from "@/lib/progressStore";
import { sfx } from "@/lib/sfx";
import { speak } from "@/lib/speak";
import { pauseSpeaking, resumeSpeaking, useSpeakingPause } from "@/lib/speakingPause";
import { MicTest } from "./MicTest";
import { Row, Section, Segmented, Switch } from "./shared";

type Speaking = "on" | "hour" | "off";

export function SoundSection() {
  const saved = useSaved();
  const { units, unitPhrases } = useActiveCourse();
  const { paused, off, untilLabel } = useSpeakingPause();
  const sample = unitPhrases(units[0].id)[0].es;
  const speaking: Speaking = off ? "off" : paused ? "hour" : "on";
  const setSpeaking = (v: Speaking) => {
    resumeSpeaking();
    if (v === "hour") pauseSpeaking();
    if (v === "off") setPrefs({ speakingOff: true });
  };
  return (
    <>
      <Section id="sound" title="Voice and sound">
        <Row label="Voice speed" hint="How fast everyone talks when a line plays. The Slow button is always there too.">
          <span className="flex flex-wrap items-center gap-3">
            <Segmented label="Voice speed" value={saved.voiceSpeed} onChange={(v) => { setPrefs({ voiceSpeed: v }); speak(sample); }} options={[{ v: "normal", l: "Normal" }, { v: "slower", l: "Slower" }, { v: "slowest", l: "Slowest" }]} />
            <Button variant="secondary" size="lg" onClick={() => speak(sample)}><Icon name="play" size={18} /> Hear it</Button>
          </span>
        </Row>
        <Row label="Sound effects" hint="The little chimes for right and wrong answers">
          <Switch on={saved.sounds} onChange={(v) => { setPrefs({ sounds: v }); if (v) sfx.right(); }} label="Sound effects" />
        </Row>
      </Section>
      <Section id="speaking" title="Speaking">
        <Row label="Speaking exercises" hint={speaking === "on" ? "On. Turn them off when you can’t talk out loud: you’ll listen, choose and type instead." : speaking === "hour" ? `Off until ${untilLabel}, on this device. You’ll listen, choose and type instead.` : "Off until you turn them back on. You’ll listen, choose and type instead."}>
          <Segmented label="Speaking exercises" value={speaking} onChange={setSpeaking} options={[{ v: "on", l: "On" }, { v: "hour", l: "Off for an hour" }, { v: "off", l: "Off" }]} />
        </Row>
        <MicTest />
      </Section>
    </>
  );
}
