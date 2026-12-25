/**
 * The lookup key for a recorded clip: lower case, without ¿ ¡ ! . , ; : and
 * quotes, spaces collapsed. A question keeps a final "?", so "¿Está lejos?"
 * and "Está lejos" get their own recordings. Accents stay: they are part of
 * the word. Shared by the app (speak.ts) and scripts/make-audio.mjs.
 */
export function clipKey(text: string): string {
  const question = /\?\s*$/.test(text) ? "?" : "";
  return text.toLowerCase().replace(/[¿?¡!.,;:"“”«»…]/g, "").replace(/\s+/g, " ").trim() + question;
}

/** A line's recording in a list of them. Match cards and tapped words drop the question marks: they fall back to the question's recording. */
export function findClip<T>(lines: Record<string, T> | undefined, text: string): T | undefined {
  const k = clipKey(text);
  return lines?.[k] ?? lines?.[k.endsWith("?") ? k.slice(0, -1) : `${k}?`];
}
