import { activeCourseId } from "@/lib/courseStore";
import { isPremium } from "@/lib/plan";
import { fallbackVerdict, instantVerdict, type SpeakTask, type SpeakVerdict } from "@/lib/engine/speakCheck";

/**
 * Judge a spoken (or typed) answer: clear cases on the device, the rest by the
 * AI judge (/api/speak-check) for Premium learners. Free, offline, slow or failing: the old rules decide
 * on the device, so the learner can always carry on.
 */
export async function judgeSpeech(task: SpeakTask): Promise<SpeakVerdict> {
  const instant = instantVerdict(task, activeCourseId());
  if (instant) return instant;
  if (!isPremium() || (typeof navigator !== "undefined" && !navigator.onLine)) return fallbackVerdict(task, activeCourseId());
  try {
    const res = await fetch("/api/speak-check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...task, course: activeCourseId() }),
      signal: AbortSignal.timeout(8000),
    });
    const v = (await res.json()) as Partial<SpeakVerdict>;
    if (!res.ok || typeof v.ok !== "boolean") return fallbackVerdict(task, activeCourseId());
    return { ok: v.ok, feedback: v.feedback ?? "", correction: v.correction ?? null, by: v.by ?? "ai" };
  } catch {
    return fallbackVerdict(task, activeCourseId());
  }
}
