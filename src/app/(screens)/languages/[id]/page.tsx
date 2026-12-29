import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LanguagePage } from "@/components/site/LanguagePage";
import { COURSES, courseName, firstWord, getCourse, isOpenCourse } from "@/lib/course";
import { recordingsOf } from "@/lib/recordings";

type Props = PageProps<"/languages/[id]">;

export function generateStaticParams() {
  return COURSES.map((c) => ({ id: c.meta.id }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const course = COURSES.find((c) => c.meta.id === id);
  if (!course) return { title: "Languages" };
  const name = courseName(course.meta);
  return {
    // Search results cut a title off at about 60 letters, and the app's name goes after it.
    title: `Learn ${name} by speaking: free ${name.length > 10 ? "course" : "A1 to A2 course"}`,
    description: `${course.units.length} units of spoken ${name}, from your first “${firstWord(course)}” to everyday conversations. Say every phrase out loud and get clear, friendly corrections.`,
  };
}

/**
 * The page waits for its language instead of showing an empty shell first (as the guide page does), so its text is
 * in the HTML itself, where search engines that don't run scripts can read it.
 */
export const instant = false;

export default async function Page({ params }: Props) {
  const { id } = await params;
  if (!isOpenCourse(id)) notFound();
  const recording = await recordingsOf(id);
  // One phrase from each of the first lessons: the one the learner says out loud there.
  const phrases = getCourse(id).defs[1].slice(0, 4).flatMap(({ speak: { es, en } }) => { const src = recording(es); return src ? [{ es, en, src }] : []; });
  return <LanguagePage id={id} phrases={phrases} />;
}
