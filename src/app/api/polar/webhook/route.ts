import { syncBilling } from "@/lib/billing";
import { polarConfig, signedByPolar } from "@/lib/polar";

/*
 * Polar calls this when something changes for a customer: they paid, cancelled, or a payment failed. The message only
 * says who it is about; syncBilling asks Polar for the rest. Any answer but a 2xx makes Polar try again later.
 */
export async function POST(request: Request) {
  const c = polarConfig();
  if (!c) return new Response(null, { status: 503 });
  const body = await request.text();
  if (!signedByPolar(body, request.headers, c.secret)) return new Response(null, { status: 403 });
  let event: { type?: unknown; data?: { external_id?: unknown } | null } = {};
  try { event = JSON.parse(body); } catch { /* answered below: sending it again wouldn't help */ }
  const userId = event.data?.external_id;
  if (event.type === "customer.state_changed" && typeof userId === "string") {
    try { await syncBilling(userId); } catch (e) {
      console.error("polar webhook:", e instanceof Error ? e.message : e);
      return new Response(null, { status: 500 });
    }
  }
  return new Response(null, { status: 202 });
}
