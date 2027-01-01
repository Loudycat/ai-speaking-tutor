"use client";
import { useBilling } from "@/lib/billingClient";

/** Whether the signed-in learner is on Premium: paid, in the free trial, or given by the team. */
export const usePremium = (): boolean => useBilling()?.premium ?? false;
