import { readBilling, syncBilling } from "@/lib/billing";
import { buyer, refuse, siteOrigin } from "@/lib/billingRequest";
import { isPlan } from "@/lib/billingRules";
import { billingReady, createCheckout } from "@/lib/polar";

/** { plan, locale? } -> { url }: Polar's page to pay on. The 7 free days are for people who haven't had them. */
export async function POST(request: Request) {
  const who = await buyer();
  if (!who) return refuse("sign-in", 401);
  if (!billingReady()) return refuse("not-ready", 503);
  const b = (await request.json().catch(() => ({}))) as { plan?: unknown; locale?: unknown };
  if (!isPlan(b.plan)) return refuse("failed", 400);
  try {
    // Asked fresh, so nobody buys a second subscription because a message from Polar is late.
    await syncBilling(who.id);
    const now = await readBilling(who.id);
    if (now.status === "trialing" || now.status === "active" || now.status === "canceling") return refuse("already", 409);
    const locale = typeof b.locale === "string" && /^[a-z]{2}(-[A-Z]{2})?$/.test(b.locale) ? b.locale : undefined;
    return Response.json({ url: await createCheckout({ user: who, plan: b.plan, trial: now.canTry, origin: siteOrigin(request), locale }) });
  } catch (e) {
    console.error("checkout:", e instanceof Error ? e.message : e);
    return refuse("failed", 502);
  }
}
