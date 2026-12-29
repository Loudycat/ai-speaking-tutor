"use client";
import { useEffect, useSyncExternalStore } from "react";
import { useAccount } from "@/lib/account";
import { onPlanChange, planChanged, savedPlan, savePlan } from "@/lib/plan";

/** The account asked about since the app opened: once each is enough. */
let asked: string | null = null;
/** Accounts the server couldn't answer for. Without a saved answer they count as free until it can. */
const unanswered = new Set<string>();

/** Whether the learner is on Premium. `ready` is false until we know, so nobody who paid sees a lock flash by. */
export function usePlan(): { premium: boolean; ready: boolean } {
  const { user, pending } = useAccount();
  const id = user?.id ?? null;
  const plan = useSyncExternalStore(onPlanChange, savedPlan, () => null);
  const failed = useSyncExternalStore(onPlanChange, () => !!id && unanswered.has(id), () => false);
  useEffect(() => {
    if (pending) return;
    if (!id) { asked = null; savePlan(null); return; }
    if (asked === id) return;
    asked = id;
    if (savedPlan()?.for !== id) savePlan(null); // someone else's answer
    const ask = async () => {
      try {
        const res = await fetch("/api/premium");
        if (!res.ok) throw new Error(String(res.status));
        const d = (await res.json()) as { premium?: boolean };
        if (asked !== id) return; // signed out meanwhile
        unanswered.delete(id);
        savePlan({ for: id, premium: !!d.premium });
      } catch {
        if (asked !== id) return;
        asked = null; // the next screen asks again
        unanswered.add(id);
        planChanged(); // the screens waiting for an answer
      }
    };
    void ask();
  }, [id, pending]);
  const mine = plan && plan.for === id ? plan : null;
  return { premium: !!mine?.premium, ready: !pending && (!id || !!mine || failed) };
}

export const usePremium = () => usePlan().premium;
