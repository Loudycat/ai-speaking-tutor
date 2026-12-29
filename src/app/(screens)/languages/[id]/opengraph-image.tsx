import { notFound } from "next/navigation";
import { shareImage, shareSize } from "@/components/site/share/shareImage";
import { courseName, firstWord, getCourse, isOpenCourse } from "@/lib/course";

export { generateStaticParams } from "./page"; // one picture per language, drawn when the site is built

export const alt = "Maya the cat, your speaking tutor, saying hello in the course’s language";
export const size = shareSize;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isOpenCourse(id)) notFound();
  const course = getCourse(id);
  return shareImage({ title: `Learn ${courseName(course.meta)}`, accent: "by speaking it.", hello: firstWord(course), flags: [id], note: "From A1 to A2, first lesson free" });
}
