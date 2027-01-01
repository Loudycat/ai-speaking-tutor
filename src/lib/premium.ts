"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useAccount } from "@/lib/account";
import { useBilling, useBillingFailed } from "@/lib/billingClient";
import { onPlanChange, savedPlan, savePlan } from "@/lib/plan";

/**
 * Whether the learner is on Premium: paid, in the free trial, or given by the team. The last answer is kept on the device
 * (plan.ts). `ready` is false until we know, so nobody who paid sees a lock flash by.
 */
export function usePlan(): { premium: boolean; ready: boolean } {
  const { user, pending } = useAccount();
  const id = user?.id ?? null;
  const billing = useBilling();
  const failed = useBillingFailed(); // without a saved answer they count as free until the server can tell
  const plan = useSyncExternalStore(onPlanChange, savedPlan, () => null);
  useEffect(() => {
    if (pending) return;
    if (id && billing) savePlan({ for: id, premium: billing.premium });
    else if (savedPlan()?.for !== id) savePlan(null); // signed out, or someone else's answer
  }, [id, pending, billing]);
  const mine = plan && plan.for === id ? plan : null;
  return { premium: !!mine?.premium, ready: !pending && (!id || !!mine || failed) };
}

export const usePremium = () => usePlan().premium;
