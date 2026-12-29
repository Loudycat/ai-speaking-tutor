import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { UnitGuidePage } from "@/components/site/UnitGuidePage";
import { courseName, getCourse } from "@/lib/course";
import { recordingsOf } from "@/lib/recordings";
import { GUIDE_COURSES, guideUnits, slug } from "@/lib/site";

type Props = PageProps<"/languages/[id]/[unit]">;

export const generateStaticParams = () => GUIDE_COURSES.flatMap(({ id }) => guideUnits(id).map((u) => ({ id, unit: slug(u.title) })));

function find(id: string, unit: string) {
  const open = GUIDE_COURSES.find((g) => g.id === id);
  const found = open && guideUnits(open.id).find((u) => slug(u.title) === unit);
  return found && { ...open, unit: found };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id, unit } = await params;
  const at = find(id, unit);
  if (!at) return { title: "Guide" };
  const name = courseName(getCourse(at.id).meta);
  return {
    title: `${at.unit.title} in ${name}: phrases with audio`,
    description: `${at.unit.goal} in ${name}. Hear every phrase, see how it works, and say it yourself.`,
    ...(at.read ? {} : { robots: { index: false } }),
  };
}

/** Waits for its unit instead of showing an empty shell first, so the text is in the HTML for search engines (as the language pages do). */
export const instant = false;

export default async function Page({ params }: Props) {
  const { id, unit } = await params;
  const at = find(id, unit);
  if (!at) notFound();
  const course = getCourse(at.id), guide = course.guideFor(at.unit.id)!, recording = await recordingsOf(at.id);
  const said = [...course.unitPhrases(at.unit.id).map((p) => p.es), ...guide.notes.flatMap((n) => n.examples.map((e) => e.es)), ...guide.sounds.map((s) => s.word)];
  return <UnitGuidePage id={at.id} unitId={at.unit.id} audio={Object.fromEntries(said.flatMap((text) => { const src = recording(text); return src ? [[text, src]] : []; }))} />;
}
