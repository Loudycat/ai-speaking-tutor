"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/*
 * The learner's own voice, to hear next to the model. The recording stays in
 * memory until the next one, or until they leave the page. Without a microphone
 * or a recorder nothing happens, and practice goes on without it.
 */
export function useOwnVoice() {
  const rec = useRef<{ r: MediaRecorder; parts: Blob[] } | null>(null);
  const turn = useRef(0); // only the latest recording may start: the microphone can take a moment to open
  const player = useRef<HTMLAudioElement | null>(null);
  const [url, setUrl] = useState<string | null>(null);

  // A recording that isn't needed any more gives its memory back.
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  const end = useCallback((): Promise<Blob | null> => new Promise((resolve) => {
    turn.current++;
    const now = rec.current;
    rec.current = null;
    if (!now) { resolve(null); return; }
    const { r, parts } = now;
    // Let go of the microphone: headphones sound poor for as long as it is open.
    const done = () => { r.stream.getTracks().forEach((t) => t.stop()); resolve(parts.length ? new Blob(parts, { type: r.mimeType || "audio/webm" }) : null); };
    if (r.state === "inactive") { done(); return; }
    r.onstop = done;
    r.stop();
  }), []);

  /** Start recording, while something else listens for the words. */
  const start = useCallback(async () => {
    await end();
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) return;
    const mine = turn.current;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (turn.current !== mine) { stream.getTracks().forEach((t) => t.stop()); return; }
      const now = { r: new MediaRecorder(stream), parts: [] as Blob[] };
      now.r.ondataavailable = (e) => { if (e.data.size) now.parts.push(e.data); };
      rec.current = now;
      now.r.start();
    } catch { /* hearing yourself is an extra */ }
  }, [end]);

  const pause = useCallback(() => { player.current?.pause(); }, []);
  /** Stop recording and keep it to play, or keep `other`, a recording made elsewhere. */
  const keep = useCallback(async (other?: Blob) => {
    const own = await end(), blob = other ?? own;
    if (blob) setUrl(URL.createObjectURL(blob));
    return blob;
  }, [end]);
  const clear = useCallback(() => { player.current?.pause(); setUrl(null); }, []);
  const play = useCallback(() => {
    if (!url) return;
    const a = (player.current ??= new Audio());
    a.src = url;
    a.play().catch(() => {});
  }, [url]);

  useEffect(() => () => { player.current?.pause(); void end(); }, [end]);
  return { /** There is something to play. */ has: url !== null, start, keep, clear, play, pause };
}
