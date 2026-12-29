import { shareImage, shareSize } from "@/components/site/share/shareImage";
import { COURSES } from "@/lib/course";

export const alt = "Maya the cat, your speaking tutor, saying hello";
export const size = shareSize;
export const contentType = "image/png";

/** For every page that has no picture of its own. */
export default function Image() {
  return shareImage({ title: "Speak out loud.", accent: "Without the fear.", hello: "Hola", flags: COURSES.map((c) => c.meta.id) });
}
