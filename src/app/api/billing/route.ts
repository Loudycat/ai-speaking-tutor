import { syncBilling, readBilling } from "@/lib/billing";
import { buyer, refuse } from "@/lib/billingRequest";
import { NO_BILLING } from "@/lib/billingRules";
import { billingReady } from "@/lib/polar";

/** The learner's plan. Guests are told only whether Premium can be bought. */
export async function GET() {
  const who = await buyer();
  return Response.json(who ? await readBilling(who.id) : { ...NO_BILLING, ready: billingReady() });
}

/** The same, asking Polar first: for someone who comes back from paying before Polar's message is here. */
export async function POST() {
  const who = await buyer();
  if (!who) return refuse("sign-in", 401);
  if (!billingReady()) return refuse("not-ready", 503);
  try { await syncBilling(who.id); } catch (e) {
    console.error("billing sync:", e instanceof Error ? e.message : e);
    return refuse("failed", 502);
  }
  return Response.json(await readBilling(who.id));
}
