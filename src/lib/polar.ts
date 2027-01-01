import { createHmac, timingSafeEqual } from "node:crypto";
import type { PlanId, PolarSubscription } from "@/lib/billingRules";
import { TRIAL_DAYS } from "@/lib/billingRules";

/*
 * Polar, which sells Premium for us: it shows the checkout, takes the money and the tax, and sends the receipts. Only the
 * server talks to it. Payments are on once the four values are set (see .env.example); until then nothing can be bought.
 *
 * Polar removes an API version about nine months after it first appears: move VERSION on, and the webhook endpoint's
 * version in Polar with it (https://polar.sh/docs/api-reference/2027-01/versioning).
 */
export const VERSION = "2027-01";

const env = (k: string) => process.env[k]?.trim() || undefined;

/** Everything needed to sell, or null while something is missing. */
export function polarConfig() {
  const token = env("POLAR_ACCESS_TOKEN"), secret = env("POLAR_WEBHOOK_SECRET"), monthly = env("POLAR_PRODUCT_MONTHLY"), yearly = env("POLAR_PRODUCT_YEARLY");
  if (!token || !secret || !monthly || !yearly) return null;
  // Real money only when asked for by name.
  const live = env("POLAR_SERVER") === "production";
  return { token, secret, live, products: { monthly, yearly } as Record<PlanId, string>, url: env("POLAR_API_URL") ?? (live ? "https://api.polar.sh" : "https://sandbox-api.polar.sh") };
}
export const billingReady = () => polarConfig() !== null;

export class PolarError extends Error {
  constructor(readonly status: number, what: string) { super(`Polar answered ${status} to ${what}`); }
}

async function call<T>(method: "GET" | "POST" | "DELETE", path: string, body?: unknown): Promise<T> {
  const c = polarConfig();
  if (!c) throw new PolarError(0, "nothing: it isn’t set up");
  const res = await fetch(`${c.url}/v1${path}`, {
    method,
    headers: { Authorization: `Bearer ${c.token}`, "Polar-Version": VERSION, ...(body !== undefined && { "Content-Type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  // The path holds only our own user id. Polar's answer may hold personal details, so it isn't logged.
  if (!res.ok) throw new PolarError(res.status, `${method} ${path.split("?")[0]}`);
  return (res.status === 204 ? null : await res.json()) as T;
}

/** Reads something from Polar, for the launch check. Throws PolarError with the status when Polar refuses. */
export const polarGet = <T>(path: string) => call<T>("GET", path);

const customer = (userId: string) => `/customers/external/${encodeURIComponent(userId)}`;

/** The address of Polar's page to pay on. */
export async function createCheckout(o: { user: { id: string; email: string; name?: string }; plan: PlanId; trial: boolean; origin: string; locale?: string }): Promise<string> {
  const { products } = polarConfig()!;
  const { url } = await call<{ url: string }>("POST", "/checkouts/", {
    products: [products[o.plan]],
    external_customer_id: o.user.id,
    customer_email: o.user.email,
    ...(o.user.name && { customer_name: o.user.name.slice(0, 256) }),
    ...(o.trial ? { allow_trial: true, trial_interval: "day", trial_interval_count: TRIAL_DAYS } : { allow_trial: false }),
    success_url: `${o.origin}/paywall/done?checkout_id={CHECKOUT_ID}`,
    return_url: `${o.origin}/paywall?plan=${o.plan}`,
    ...(o.locale && { locale: o.locale }),
  });
  return url;
}

/** The address of Polar's page where they change their card, their plan, or cancel. It signs them in, so it is never stored. */
export async function createPortal(userId: string, origin: string): Promise<string> {
  const { customer_portal_url } = await call<{ customer_portal_url: string }>("POST", "/customer-sessions/", { external_customer_id: userId, return_url: `${origin}/settings/account` });
  return customer_portal_url;
}

/** What they pay for now. Someone Polar doesn't know pays for nothing. */
export async function activeSubscriptions(userId: string): Promise<PolarSubscription[]> {
  try {
    return (await call<{ active_subscriptions: PolarSubscription[] }>("GET", `${customer(userId)}/state`)).active_subscriptions;
  } catch (e) {
    if (e instanceof PolarError && e.status === 404) return [];
    throw e;
  }
}

/** Ends their subscription at once and removes their personal details from Polar. */
export async function deleteCustomer(userId: string): Promise<void> {
  try { await call("DELETE", `${customer(userId)}?anonymize=true`); } catch (e) { if (!(e instanceof PolarError && e.status === 404)) throw e; }
}

/** Is this message really from Polar? It is signed as Standard Webhooks says; secrets made before September 2026 are used as they are written. */
export function signedByPolar(body: string, headers: Headers, secret: string, now = Date.now()): boolean {
  const id = headers.get("webhook-id"), at = headers.get("webhook-timestamp"), signature = headers.get("webhook-signature");
  if (!id || !at || !signature || !(Math.abs(now / 1000 - Number(at)) <= 300)) return false;
  const keys = [Buffer.from(secret.replace(/^whsec_/, ""), "base64"), Buffer.from(secret, "utf8")].filter((k) => k.length > 0);
  const right = keys.map((k) => createHmac("sha256", k).update(`${id}.${at}.${body}`).digest());
  return signature.split(" ").some((part) => {
    const given = Buffer.from(part.slice(3), "base64");
    return part.startsWith("v1,") && right.some((r) => r.length === given.length && timingSafeEqual(r, given));
  });
}
