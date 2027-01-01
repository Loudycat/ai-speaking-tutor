"use client";
import { useSyncExternalStore } from "react";
import { courseDoc } from "@/lib/courseDoc";
import { levelAfter, type KanaStats } from "@/lib/kanaRound";
import { dayOf } from "@/lib/soundStore";

/* How well the learner knows each Japanese letter. Kept on this device and synced to the account. */
const EMPTY: KanaStats = {};
const doc = courseDoc<KanaStats>("loudycat-kana-v1", "kana", () => ({}), (v) => (v && typeof v === "object" && !Array.isArray(v) ? (v as KanaStats) : {}));

export function recordKana(kana: string, ok: boolean) {
  const s = doc.read();
  doc.write({ ...s, [kana]: levelAfter(s[kana], ok, dayOf(Date.now())) });
}
export const readKana = () => doc.read();
export const useKana = () => useSyncExternalStore(doc.subscribe, () => doc.read(), () => EMPTY);
/** For syncing with the account, one per course (see learnerSync). */
export const syncables = doc.syncables;
