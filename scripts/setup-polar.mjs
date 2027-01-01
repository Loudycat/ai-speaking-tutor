/*
 * Sets up selling in Polar, once for the sandbox and once for real: the two Premium plans, and the address Polar sends its
 * messages to. Safe to run again: what is there already is left alone, and checked.
 *
 *   npm run polar:setup -- --url https://your-site.com
 *
 * Reads POLAR_ACCESS_TOKEN and POLAR_SERVER from .env.local. Prices come from src/lib/mock/prices.json, which the plan
 * page shows. Prints the values to put in .env.local or Vercel; the secret is shown only when the address is new.
 */
import { readFileSync } from "node:fs";

const VERSION = "2027-01"; // the same as in src/lib/polar.ts
const TRIAL_DAYS = 7; // the same as in src/lib/billingRules.ts
const token = process.env.POLAR_ACCESS_TOKEN?.trim(), live = process.env.POLAR_SERVER?.trim() === "production";
const base = process.env.POLAR_API_URL?.trim() || (live ? "https://api.polar.sh" : "https://sandbox-api.polar.sh");
const site = process.argv[process.argv.indexOf("--url") + 1];
const stop = (why) => { console.error(why); process.exit(1); };
if (!token) stop("Put POLAR_ACCESS_TOKEN in .env.local first. In Polar: Settings, Access Tokens. It needs products, webhooks, checkouts, customer_sessions and customers (read and write).");
if (!process.argv.includes("--url") || !URL.canParse(site ?? "") || !site.startsWith("https://")) stop("Say where the app is: npm run polar:setup -- --url https://your-site.com");

async function call(method, path, body) {
  const res = await fetch(`${base}/v1${path}`, { method, headers: { Authorization: `Bearer ${token}`, "Polar-Version": VERSION, "Content-Type": "application/json" }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(15000) });
  if (!res.ok) stop(`Polar answered ${res.status} to ${method} ${path}: ${(await res.text()).slice(0, 400)}`);
  return res.json();
}

console.log(live ? "Polar, REAL MONEY" : "Polar sandbox (test cards only)");
const { currency, plans } = JSON.parse(readFileSync("src/lib/mock/prices.json", "utf8"));
const out = {};
for (const p of plans) {
  const external_id = `premium-${p.id}`, cents = Math.round(p.price * 100);
  let product = (await call("GET", `/products/?external_id=${external_id}&is_archived=false`)).items[0];
  const isNew = !product;
  product ??= await call("POST", "/products/", {
    external_id, name: p.id === "yearly" ? "Premium, yearly" : "Premium, monthly", recurring_interval: p.interval,
    prices: [{ amount_type: "fixed", price_amount: cents, price_currency: currency.toLowerCase() }],
    trial_interval: "day", trial_interval_count: TRIAL_DAYS,
  });
  const price = product.prices.find((x) => !x.is_archived);
  if (product.recurring_interval !== p.interval || price?.price_amount !== cents) stop(`"${product.name}" in Polar doesn't cost what our plan page says ($${p.price} a ${p.interval}). Change one of them, then run this again.`);
  console.log(`  ${isNew ? "made " : "there"}  ${product.name}: $${p.price} a ${p.interval}`);
  out[`POLAR_PRODUCT_${p.id.toUpperCase()}`] = product.id;
}

const url = new URL("/api/polar/webhook", site).href;
const there = (await call("GET", "/webhooks/endpoints?limit=100")).items.find((e) => e.url === url);
const events = ["customer.state_changed"];
if (there) {
  if (!there.enabled || there.api_version !== VERSION || !events.every((e) => there.events.includes(e))) console.log(`  !      ${url} is there, but check it in Polar: it must be on, use version ${VERSION} and send ${events.join(", ")}`);
  else console.log(`  there  messages to ${url}`);
} else {
  out.POLAR_WEBHOOK_SECRET = (await call("POST", "/webhooks/endpoints", { url, name: "The app", format: "raw", api_version: VERSION, events })).secret;
  console.log(`  made   messages to ${url}`);
}

console.log("\nPut these in .env.local or in Vercel, next to POLAR_ACCESS_TOKEN and POLAR_SERVER:\n");
for (const [k, v] of Object.entries(out)) console.log(`${k}=${v}`);
if (there) console.log("(POLAR_WEBHOOK_SECRET stays as it is. It's in Polar, under Settings, Webhooks.)");
console.log("\nIn Polar, turn on Settings, Subscriptions, \"Prevent trial abuse\", and keep the emails for trials and renewals on: the plan page promises them.");
