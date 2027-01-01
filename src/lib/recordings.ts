import { findClip } from "@/lib/audioKey";
import type { CourseId } from "@/lib/course";

/*
 * Where a course's recordings are, for the public pages. Only for server components: the lists are big, and a visitor
 * needs a handful of files. Inside the app speak.ts does this.
 */

type Lines = Record<string, (string | null)[]>;
const lists: Record<CourseId, () => Promise<{ default: unknown }>> = {
  es: () => import("@/lib/audio/clips.json"),
  fr: () => import("@/lib/audio/clips.fr.json"),
  it: () => import("@/lib/audio/clips.it.json"),
  de: () => import("@/lib/audio/clips.de.json"),
  "pt-br": () => import("@/lib/audio/clips.pt-br.json"),
  "pt-pt": () => import("@/lib/audio/clips.pt-pt.json"),
  en: () => import("@/lib/audio/clips.en.json"),
  ja: () => import("@/lib/audio/clips.ja.json"),
};

/** Finds Maya's recording of a line: its address, or null if it was never recorded. With `slow`, the slow one, which is all that single kana have. */
export async function recordingsOf(id: CourseId): Promise<(text: string, slow?: boolean) => string | null> {
  const { clips } = (await lists[id]()).default as { clips: Lines };
  return (text, slow = false) => {
    const file = findClip(clips, text)?.[slow ? 1 : 0];
    return file ? `/audio/${id}/${file}.mp3` : null;
  };
}
