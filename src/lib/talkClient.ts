import type { Fix } from "@/lib/talkStore";

/* Asking the AI partner for its next line (see /api/talk). The words arrive while they are written. */

export type TalkRequest = { course: string; history: { who: "lucia" | "you"; es: string }[]; /** Null asks the partner to begin. */ said: string | null; spoken: boolean; facts: string[]; topic: string; scenario?: string; done: string[] };
export type TalkReply = { reply: { es: string; en: string }; hint?: { es: string; en: string } | null; correction?: Fix | null; facts?: string[]; goalsMet?: string[] };
/** `lost`: it broke off. `stopped`: we left. The first three mean this learner can't talk now at all. */
export type TalkTrouble = "sign-in" | "premium" | "down" | "busy" | "lost" | "offline" | "stopped";
export type TalkResult = { ok: true; reply: TalkReply } | { ok: false; why: TalkTrouble; message?: string };

const byStatus: Record<number, TalkTrouble> = { 401: "sign-in", 402: "premium", 503: "down", 429: "busy" };

export async function askPartner(ask: TalkRequest, { signal, onWords }: { signal: AbortSignal; onWords: (soFar: string) => void }): Promise<TalkResult> {
  try {
    const res = await fetch("/api/talk", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...ask, stream: true }), signal });
    if (!res.ok || !res.body) {
      const said = res.status === 429 ? ((await res.json().catch(() => ({}))) as { message?: string }) : {};
      return { ok: false, why: byStatus[res.status] ?? "lost", message: said.message };
    }
    // One JSON object to a line.
    const reader = res.body.getReader(), text = new TextDecoder();
    let buf = "";
    for (;;) {
      const { value, done } = await reader.read();
      buf += done ? text.decode() + "\n" : text.decode(value, { stream: true });
      for (let end = buf.indexOf("\n"); end >= 0; end = buf.indexOf("\n")) {
        const line = buf.slice(0, end).trim();
        buf = buf.slice(end + 1);
        if (!line) continue;
        const ev = JSON.parse(line) as { t: "es"; es: string } | ({ t: "done" } & TalkReply) | { t: "error"; error: string };
        if (ev.t === "es") onWords(ev.es);
        else if (ev.t === "done") return { ok: true, reply: ev };
        else return { ok: false, why: ev.error === "busy" ? "busy" : "lost" };
      }
      if (done) return { ok: false, why: "lost" };
    }
  } catch {
    return { ok: false, why: signal.aborted ? "stopped" : typeof navigator !== "undefined" && !navigator.onLine ? "offline" : "lost" };
  }
}
