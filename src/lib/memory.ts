"use client";
import { useSyncExternalStore } from "react";
import { getCurrentSaved } from "@/lib/progressStore";

/* Light memory: a few short facts the learner volunteered ("has a dog named Luna").
 * Capped, kept on this device and in the learner's account, and fully visible and deletable in Settings.
 * With remembering off there, nothing new is kept and the tutor isn't told what is. */
const KEY = "loudycat-memory-v1";
const MAX = 12;
const EMPTY: string[] = [];
let cache: string[] | null = null;
const subs = new Set<() => void>();

function read(): string[] {
  if (cache) return cache;
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    cache = Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, MAX) : [];
  } catch { cache = []; }
  return cache;
}
function write(next: string[]) {
  cache = next;
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private mode */ }
  subs.forEach((f) => f());
}

const allFacts = () => (typeof window === "undefined" ? EMPTY : read());
/** What the tutor may know: nothing while remembering is off. */
export const getFacts = () => (getCurrentSaved().remember ? allFacts() : EMPTY);
export function addFacts(facts: string[]) {
  if (!getCurrentSaved().remember) return;
  const have = read();
  const fresh = facts.map((f) => f.trim().slice(0, 100)).filter((f) => f && !have.some((h) => h.toLowerCase() === f.toLowerCase()));
  if (fresh.length) write([...fresh, ...have].slice(0, MAX));
}
export const forgetFact = (fact: string) => write(read().filter((f) => f !== fact));
export const forgetAll = () => write([]);
export function useFacts() {
  return useSyncExternalStore((cb) => { subs.add(cb); return () => { subs.delete(cb); }; }, allFacts, () => EMPTY);
}

/** For syncing with the account (see learnerSync). */
export const syncable = { ns: "memory", get: () => read() as unknown, set: (d: unknown) => write(d as string[]), clear: () => write([]), subscribe: (cb: () => void) => { subs.add(cb); return () => { subs.delete(cb); }; } };
