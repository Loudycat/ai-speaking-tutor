import { Baloo_2, Nunito } from "next/font/google";
import localFont from "next/font/local";

// Loudycat Play: Baloo 2, the round, playful face, for headings and body text.
// Covers Latin, Latin-ext and Vietnamese. next/font needs literal options.
export const display = Baloo_2({
  subsets: ["latin", "latin-ext", "vietnamese"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-display-face",
  display: "swap",
});

/**
 * The long vowels of Japanese in our letters (ō, ū). Google's web version of Baloo 2 draws their line beside the letter,
 * so these ten letters come from a file of their own: the same font, asked for with only those letters (&text= in its address).
 * No fallback font: it would take over every other letter.
 */
export const longVowels = localFont({
  src: "./baloo-long-vowels.woff2",
  weight: "500 800",
  variable: "--font-long-vowels",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+100-101, U+112-113, U+12A-12B, U+14C-14D, U+16A-16B" }],
});

/** The left sidebar's menu: a rounded face that reads crisply in bold capitals. */
export const sidebar = Nunito({ subsets: ["latin", "latin-ext"], weight: "800", display: "swap" });
