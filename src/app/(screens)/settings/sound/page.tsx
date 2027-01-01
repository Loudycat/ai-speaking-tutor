import type { Metadata } from "next";
import { SoundSection } from "@/components/learn/settings/SoundSection";

export const metadata: Metadata = { title: "Voice and sound · Settings" };

export default function Page() {
  return <SoundSection />;
}
