import type { Metadata } from "next";
import { PracticeScreen } from "@/components/learn/PracticeScreen";

export const metadata: Metadata = { title: "Practice" };

export default function Page() {
  return <PracticeScreen />;
}
