import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { billingFrom, subscriptionFrom, TRIAL_DAYS, type PolarSubscription } from "../src/lib/billingRules";
import { planLine } from "../src/lib/planText";
import { polarConfig, signedByPolar, VERSION } from "../src/lib/polar";

const products = { monthly: "p-month", yearly: "p-year" };
const sub = (more: Partial<PolarSubscription> = {}): PolarSubscription => ({ status: "active", product_id: "p-month", current_period_end: "2027-01-30T10:00:00Z", trial_start: null, trial_end: null, cancel_at_period_end: false, ends_at: null, ...more });
const now = new Date("2026-12-30T10:00:00Z");
const show = (list: PolarSubscription[]) => billingFrom(true, subscriptionFrom(list, products), null, now);

test("an active plan shows its next payment, and access outlasts it a little", () => {
  const row = subscriptionFrom([sub()], products)!;
  assert.equal(row.plan, "monthly");
  assert.ok(row.until > row.date);
  const b = show([sub()]);
  assert.deepEqual([b.premium, b.status, b.date], [true, "active", "2027-01-30T10:00:00.000Z"]);
  assert.equal(b.canTry, true);
});

test("a trial ends on its own date and is used up", () => {
  const b = show([sub({ status: "trialing", product_id: "p-year", trial_start: "2026-12-30T10:00:00Z", trial_end: "2027-01-06T10:00:00Z", current_period_end: "2027-01-06T10:00:00Z" })]);
  assert.deepEqual([b.status, b.plan, b.date, b.canTry], ["trialing", "yearly", "2027-01-06T10:00:00.000Z", false]);
  assert.match(planLine(b)!, /6 January 2027|January 6, 2027/);
});

test("a cancelled plan lasts to its last day and not longer", () => {
  const list = [sub({ cancel_at_period_end: true, ends_at: "2027-01-30T10:00:00Z" })];
  const row = subscriptionFrom(list, products)!;
  assert.equal(row.until.getTime(), row.date.getTime());
  assert.equal(show(list).status, "canceling");
  assert.equal(billingFrom(true, row, null, new Date("2027-01-31T00:00:00Z")).premium, false);
});

test("other products and unpaid subscriptions open nothing", () => {
  assert.equal(subscriptionFrom([sub({ product_id: "something-else" }), sub({ status: "past_due" })], products), null);
  assert.deepEqual([show([]).premium, show([]).status, show([]).canTry], [false, "none", true]);
});

test("with two subscriptions, the one that goes on counts", () => {
  const row = subscriptionFrom([sub({ cancel_at_period_end: true, ends_at: "2027-06-01T00:00:00Z" }), sub({ product_id: "p-year" })], products)!;
  assert.deepEqual([row.plan, row.cancels], ["yearly", false]);
});

test("Premium given by the team has nothing to pay, also after a subscription ended", () => {
  const ended = { plan: "monthly" as const, status: "ended", cancels: false, date: now, until: now, trialed: true };
  assert.deepEqual([billingFrom(true, ended, { until: null }, now).status, billingFrom(true, ended, { until: null }, now).canTry], ["gift", false]);
  assert.equal(billingFrom(true, ended, null, now).status, "ended");
});

test("only messages signed with our secret, and sent just now, are believed", () => {
  const key = Buffer.from("a secret of some length"), secret = `whsec_${key.toString("base64")}`, body = '{"type":"customer.state_changed"}', at = 1800000000;
  const head = (k: Buffer, t = at) => new Headers({ "webhook-id": "e1", "webhook-timestamp": String(t), "webhook-signature": `v1,${createHmac("sha256", k).update(`e1.${t}.${body}`).digest("base64")}` });
  assert.equal(signedByPolar(body, head(key), secret, at * 1000), true);
  assert.equal(signedByPolar(body, head(Buffer.from(secret)), secret, at * 1000), true); // made before September 2026
  assert.equal(signedByPolar(body + " ", head(key), secret, at * 1000), false);
  assert.equal(signedByPolar(body, head(Buffer.from("another")), secret, at * 1000), false);
  assert.equal(signedByPolar(body, head(key), secret, (at + 600) * 1000), false);
  assert.equal(signedByPolar(body, new Headers(), secret, at * 1000), false);
  assert.equal(signedByPolar(body, new Headers({ "webhook-id": "e1", "webhook-timestamp": String(at), "webhook-signature": "v1," }), secret, at * 1000), false);
});

test("nothing is for sale until every value is set, and real money has to be asked for", () => {
  const names = ["POLAR_ACCESS_TOKEN", "POLAR_WEBHOOK_SECRET", "POLAR_PRODUCT_MONTHLY", "POLAR_PRODUCT_YEARLY", "POLAR_SERVER", "POLAR_API_URL"], before = names.map((n) => process.env[n]);
  try {
    names.forEach((n) => delete process.env[n]);
    assert.equal(polarConfig(), null);
    names.slice(0, 3).forEach((n) => { process.env[n] = "x"; });
    assert.equal(polarConfig(), null);
    process.env.POLAR_PRODUCT_YEARLY = "y";
    assert.equal(polarConfig()!.url, "https://sandbox-api.polar.sh");
    process.env.POLAR_SERVER = "production";
    assert.equal(polarConfig()!.url, "https://api.polar.sh");
  } finally {
    names.forEach((n, i) => { if (before[i] === undefined) delete process.env[n]; else process.env[n] = before[i]; });
  }
});

test("the setup command uses the app's own version and trial length", () => {
  const script = readFileSync("scripts/setup-polar.mjs", "utf8");
  assert.ok(script.includes(`const VERSION = "${VERSION}"`));
  assert.ok(script.includes(`const TRIAL_DAYS = ${TRIAL_DAYS};`));
});
