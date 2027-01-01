/* Models a single feature asks for by name. The general ones are in ai.ts, the voice in voices.ts. The launch check asks for each of them. */

/** Writes down what a learner said (/api/transcribe). */
export const LISTEN_MODEL = "gemini-transcribe-1";
/** Judges a spoken answer quickly (/api/speak-check). */
export const JUDGE_MODEL = "claude-haiku-5-5";
