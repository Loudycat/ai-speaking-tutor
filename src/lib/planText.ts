import type { Billing } from "@/lib/billingRules";
import { prices } from "@/lib/mock/data";

export const longDay = (iso: string, locale = "en") => new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" });

/** One sentence about where they stand: what they pay and when. Nothing for the free plan. */
export function planLine(b: Billing): string | undefined {
  const price = prices.plans.find((p) => p.id === b.plan)?.billedAs, day = b.date && longDay(b.date);
  switch (b.status) {
    case "trialing": return `Your free days end on ${day}. Then it’s ${price}.`;
    case "active": return `${price}. The next payment is on ${day}.`;
    case "canceling": return `Canceled. You keep Premium until ${day}, and you won’t pay again.`;
    case "ended": return `Your Premium ended on ${day}. If a payment didn’t go through, you can update your card.`;
    case "gift": return day ? `A gift from us, until ${day}.` : "A gift from us.";
    default: return undefined;
  }
}
