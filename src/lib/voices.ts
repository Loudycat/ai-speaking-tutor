import type { BuddyKind } from "@/components/buddy/Buddy";
import { spokenText } from "@/lib/textNorm";

/*
 * The characters' Gemini voices and how they speak. Shared by the course
 * recordings (scripts/make-audio.mjs) and the lines spoken live (/api/speak),
 * so a character sounds the same in both.
 *
 * Changing the model, or a voice or style, gives the recordings that use it
 * new file names, so `npm run audio` makes those again (and that costs money).
 */

export const VOICE_MODEL = "gemini-3.8-flash-tts";

export type Pace = "normal" | "slow";
type Style = Record<Pace, string>;

// How to say it. Sent beside the text, never in it: this model reads everything in the text aloud.
const styled = (how: string, slowly: string): Style => ({
  normal: `${how}, clear, at a relaxed natural pace`,
  slow: `${slowly}slow and very clear, like a teacher helping a beginner repeat it`,
});
export const CAST: Record<BuddyKind, { voice: string; style: Style }> = {
  maya: { voice: "Sulafat", style: styled("warm and friendly", "") },
  pip: { voice: "Charon", style: styled("deep, calm and good-natured", "calm, ") },
  sunny: { voice: "Puck", style: styled("bright, bubbly and playful", "cheerful, ") },
  momo: { voice: "Aoede", style: styled("light, confident and friendly", "friendly, ") },
};
// A single word gives the voice too little to say: asked to be "playful", it can fill the gap with a laugh. So words are read plainly.
const PLAIN = "neutral and even, like a dictionary recording: only the word itself, no laughing, breathing or other sounds";
const WORD_STYLE: Style = { normal: `${PLAIN}, at a natural pace`, slow: `${PLAIN}, slow and very clear` };
const isWord = (text: string) => !/\s/.test(text);
/** Asks for the language by name. */
export const nativeStyle = (language: string, variety: string, how: string) => `${language}, spoken by a native speaker from ${variety}: ${how}`;
// One word doesn't tell the voice its language either: Italian "chi" came out as English "chee". Naming the language puts that right.
// The other courses were checked and don't need it (Japanese is sent in kana).
const NATIVE_WORDS: Record<string, [language: string, variety: string]> = { "it-IT": ["Italian", "Italy"], "de-DE": ["German", "Germany"], "fr-FR": ["French", "France"] };
function wordStyle(locale: string): Style {
  const from = NATIVE_WORDS[locale];
  return from ? { normal: nativeStyle(...from, WORD_STYLE.normal), slow: nativeStyle(...from, WORD_STYLE.slow) } : WORD_STYLE;
}
// Phrases the voice acts out (a sigh on "I am tired") are read plainly too.
const ACTED_OUT = new Set(["Estoy cansado", "Estoy cansada"]);
const PHRASE_STYLE: Style = { normal: "neutral and even, only the words given, no sighing, laughing or other sounds, at a natural pace", slow: "neutral and even, only the words given, no sighing, laughing or other sounds, slow and very clear" };

export const styleOf = (who: BuddyKind, text: string, locale: string): Style => (isWord(text) ? wordStyle(locale) : ACTED_OUT.has(text) ? PHRASE_STYLE : CAST[who].style);

/** The body of Gemini's generateContent request for one spoken line, said in `how` if that is given. Japanese is written in romaji: the voice reads kana. */
export const voiceRequest = (who: BuddyKind, text: string, pace: Pace, locale: string, how = styleOf(who, text, locale)[pace]) => ({
  contents: [{ parts: [{ text: spokenText(text, locale), speech_metadata: { style: how } }] }],
  generationConfig: {
    responseModalities: ["AUDIO"],
    speechConfig: { languageCode: locale, voiceConfig: { prebuiltVoiceConfig: { voiceName: CAST[who].voice } } },
  },
});
