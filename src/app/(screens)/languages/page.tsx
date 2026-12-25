import type { Metadata } from "next";
import { LanguagesIndex } from "@/components/site/LanguagePage";
import { COURSES, courseName } from "@/lib/course";

const names = new Intl.ListFormat("en-GB", { type: "disjunction" }).format(COURSES.map((c) => courseName(c.meta)));

export const metadata: Metadata = {
  title: `Learn a language by speaking: ${COURSES.length} free courses`,
  description: `Learn ${names} by speaking, from A1 to A2. Free to start.`,
};

export default function Page() {
  return <LanguagesIndex />;
}
