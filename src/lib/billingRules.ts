/*
 * What a Polar subscription means for a learner. Plain functions and types, shared by the server (billing.ts) and the
 * screens (billingClient.ts).
 */
export type PlanId = "monthly" | "yearly";
export const isPlan = (v: unknown): v is PlanId => v === "monthly" || v === "yearly";

export const TRIAL_DAYS = 7;
/** Polar emails a reminder this many days before a trial ends. */
export const REMINDER_DAYS = 3;

export type Billing = {
  /** Payments are set up on this server. */
  ready: boolean;
  /** They haven't had the free trial. */
  canTry: boolean;
  premium: boolean;
  /** "canceling": still Premium, but it won't renew. "gift": given by the team, nothing to pay. */
  status: "none" | "trialing" | "active" | "canceling" | "ended" | "gift";
  plan: PlanId | null;
  /** The next payment for a trial or an active plan, the last day for the others. */
  date: string | null;
};
export const NO_BILLING: Billing = { ready: false, canTry: true, premium: false, status: "none", plan: null, date: null };

/** The part of Polar's customer state that is used here (API version in polar.ts). */
export type PolarSubscription = { status: string; product_id: string; current_period_end: string; trial_start?: string | null; trial_end: string | null; cancel_at_period_end: boolean; ends_at: string | null };
export type SubscriptionRow = { plan: PlanId; status: "trialing" | "active"; cancels: boolean; date: Date; until: Date; trialed: boolean };

/** A renewal can take a while to go through: access lasts this much longer than the paid time. */
const GRACE_MS = 2 * 86400000;

/** The learner's subscription out of everything Polar lists for them, or null when none of it is ours. */
export function subscriptionFrom(list: PolarSubscription[], products: Record<PlanId, string>): SubscriptionRow | null {
  const rows = list.flatMap((s): SubscriptionRow[] => {
    const plan = (["monthly", "yearly"] as const).find((p) => products[p] === s.product_id);
    if (!plan || (s.status !== "active" && s.status !== "trialing")) return [];
    const cancels = s.cancel_at_period_end, next = s.status === "trialing" && s.trial_end ? s.trial_end : s.current_period_end;
    const date = new Date(cancels && s.ends_at ? s.ends_at : next);
    return [{ plan, status: s.status, cancels, date, until: cancels ? date : new Date(date.getTime() + GRACE_MS), trialed: s.status === "trialing" || !!s.trial_start || !!s.trial_end }];
  });
  return rows.sort((a, b) => Number(a.cancels) - Number(b.cancels) || b.date.getTime() - a.date.getTime())[0] ?? null;
}

/** What the screens show, from the saved subscription and whether they may use Premium now. */
export function billingFrom(ready: boolean, sub: { plan: PlanId; status: string; cancels: boolean; date: Date; until: Date; trialed: boolean } | null, access: { until: Date | null } | null, now = new Date()): Billing {
  const canTry = !sub?.trialed, date = sub?.date.toISOString() ?? null;
  if (sub && sub.status !== "ended" && sub.until > now) return { ready, canTry, premium: true, status: sub.cancels ? "canceling" : sub.status === "trialing" ? "trialing" : "active", plan: sub.plan, date };
  if (access) return { ready, canTry, premium: true, status: "gift", plan: null, date: access.until?.toISOString() ?? null };
  if (sub) return { ready, canTry, premium: false, status: "ended", plan: sub.plan, date };
  return { ...NO_BILLING, ready };
}
