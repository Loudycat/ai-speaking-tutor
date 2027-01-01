import { buyer, refuse, siteOrigin } from "@/lib/billingRequest";
import { billingReady, createPortal } from "@/lib/polar";

/** -> { url }: Polar's page to change the card or the plan, get receipts, or cancel. */
export async function POST(request: Request) {
  const who = await buyer();
  if (!who) return refuse("sign-in", 401);
  if (!billingReady()) return refuse("not-ready", 503);
  try {
    return Response.json({ url: await createPortal(who.id, siteOrigin(request)) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("billing portal:", e instanceof Error ? e.message : e);
    return refuse("failed", 502);
  }
}
