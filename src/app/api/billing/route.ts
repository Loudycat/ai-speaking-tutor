import { syncBilling, readBilling } from "@/lib/billing";
import { buyer, refuse } from "@/lib/billingRequest";
import { NO_BILLING } from "@/lib/billingRules";
import { billingReady } from "@/lib/polar";

/** The learner's plan. Guests are told only whether Premium can be bought. */
export async function GET() {
  const who = await buyer();
  if (!who) return Response.json({ ...NO_BILLING, ready: billingReady() });
  return readBilling(who.id).then((b) => Response.json(b), () => refuse("failed", 503));
}

/** The same, asking Polar first: for someone who comes back from paying before Polar's message is here. */
export async function POST() {
  const who = await buyer();
  if (!who) return refuse("sign-in", 401);
  if (!billingReady()) return refuse("not-ready", 503);
  try {
    await syncBilling(who.id);
    return Response.json(await readBilling(who.id));
  } catch (e) {
    console.error("billing sync:", e instanceof Error ? e.message : e);
    return refuse("failed", 502);
  }
}
