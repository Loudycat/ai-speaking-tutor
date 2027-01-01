"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useAccount } from "@/lib/account";
import type { Billing, PlanId } from "@/lib/billingRules";

/* The learner's plan on the screens. Asked for once per sign-in and remembered until something changes it. */
let known: { for: string | null; billing: Billing } | null = null;
let asking: string | null | undefined; // whose plan is being fetched
const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb); }; };
const learn = (id: string | null, billing: Billing) => { known = { for: id, billing }; failedFor = undefined; listeners.forEach((l) => l()); };
/** Whose plan the server couldn't tell, until it can. */
let failedFor: string | null | undefined;
const fail = (id: string | null) => { failedFor = id; listeners.forEach((l) => l()); };

/** null while it isn't known yet, or when the server can't be reached. */
export function useBilling(): Billing | null {
  const { user, pending } = useAccount();
  const id = user?.id ?? null;
  const now = useSyncExternalStore(subscribe, () => known, () => null);
  useEffect(() => {
    if (pending || (known && known.for === id) || asking === id) return;
    asking = id;
    fetch("/api/billing").then((r) => (r.ok ? r.json() : Promise.reject(new Error()))).then((b: Billing) => learn(id, b)).catch(() => fail(id)).finally(() => { if (asking === id) asking = undefined; });
  }, [id, pending]);
  return !pending && now && now.for === id ? now.billing : null;
}

/** The server couldn't be asked about this learner's plan. The next screen asks again. */
export function useBillingFailed(): boolean {
  const { user, pending } = useAccount();
  const failed = useSyncExternalStore(subscribe, () => failedFor, () => undefined);
  return !pending && failed !== undefined && failed === (user?.id ?? null);
}

/** Asks Polar itself, through our server: after paying, or coming back from managing the plan. */
export async function refreshBilling(id: string): Promise<Billing | null> {
  const res = await fetch("/api/billing", { method: "POST" }).catch(() => null);
  if (!res?.ok) return null;
  const billing = (await res.json()) as Billing;
  learn(id, billing);
  return billing;
}

export type Trouble = "sign-in" | "not-ready" | "already" | "failed";
/** Goes to a page at Polar. Returns only when that didn't work. */
async function goTo(path: string, body?: object): Promise<Trouble> {
  const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) }).catch(() => null);
  const b = (await res?.json().catch(() => null)) as { url?: string; error?: Trouble } | null;
  if (!res?.ok || !b?.url) return b?.error ?? "failed";
  window.location.assign(b.url);
  return new Promise(() => {}); // the page is on its way out
}
export const openCheckout = (plan: PlanId, locale: string) => goTo("/api/billing/checkout", { plan, locale });
export const openPortal = () => goTo("/api/billing/portal");
