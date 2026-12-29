/*
 * One round of the daily review: a handful of phrases, and the missed ones come back in the same round until they are
 * right. When a phrase returns on a later day is not decided here (see rateCard in progressStore.ts).
 */
import type { Card } from "@/lib/progressStore";

/** Few enough to finish. After days away the rest waits for another round. */
export const ROUND = 10;
/** Other phrases in between, so it has to be remembered and not just repeated. */
const GAP = 3;
/** A phrase that won't stick today is left for tomorrow. */
export const RETRIES = 2;

/** `again`: how often it has come back in this round. Only the first answer moves the phrase in the schedule. */
export type Turn = { card: Card; again: number };

export const startRound = (cards: Card[]): Turn[] => cards.slice(0, ROUND).map((card) => ({ card, again: 0 }));

/** The turns left after the first of them was answered. */
export function after([now, ...rest]: Turn[], ok: boolean): Turn[] {
  if (ok || now.again >= RETRIES) return rest;
  return [...rest.slice(0, GAP), { card: now.card, again: now.again + 1 }, ...rest.slice(GAP)];
}

/** Answering takes about 15 seconds. */
export const minutesFor = (phrases: number) => Math.max(1, Math.round(phrases / 4));

/** How well the phrases stick: missed or new, on the way (up to a week), and remembered for three weeks or more. */
export function strength(cards: Card[]) {
  const n = { fresh: 0, growing: 0, strong: 0 };
  for (const c of cards) n[c.stage === 0 ? "fresh" : c.stage < 3 ? "growing" : "strong"]++;
  return n;
}
