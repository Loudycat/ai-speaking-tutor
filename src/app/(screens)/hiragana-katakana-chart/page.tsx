import type { Metadata } from "next";
import { KanaChartPage } from "@/components/site/KanaChartPage";
import { kanaSteps, soundOf } from "@/lib/courses/ja/kana";
import { recordingsOf } from "@/lib/recordings";

export const metadata: Metadata = {
  title: "Hiragana and katakana chart with sound",
  description: "Every hiragana and katakana letter in one free chart. Tap a letter to hear how it sounds, with the reading in our alphabet under each one.",
};

export default async function Page() {
  const recording = await recordingsOf("ja");
  const audio = Object.fromEntries(kanaSteps.flatMap((s) => s.kana).flatMap((k) => { const src = recording(soundOf(k), true); return src ? [[k, src]] : []; }));
  return <KanaChartPage audio={audio} />;
}
