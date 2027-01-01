import { billingFrom, subscriptionFrom, type Billing, type PlanId } from "@/lib/billingRules";
import { pool } from "@/lib/db";
import { activeSubscriptions, billingReady, deleteCustomer, polarConfig } from "@/lib/polar";

/*
 * Keeps our copy of who pays in step with Polar. The rest of the app only looks at "entitlement" (db/premium.sql), where
 * an admin can also give Premium away; a paid plan is called "polar-monthly" or "polar-yearly" there.
 */

type Saved = { plan: PlanId; status: "trialing" | "active" | "ended"; cancels: boolean; date: Date; until: Date; trialed: boolean };

/** Lets them in until the paid time ends. A longer gift from an admin stays as it is. */
const allow = (userId: string, plan: PlanId, until: Date) => pool.query(
  `insert into "entitlement" ("userId", "plan", "until") select "id", $2, $3 from "user" where "id" = $1
   on conflict ("userId") do update set "plan" = excluded."plan", "until" = excluded."until"
   where "entitlement"."plan" like 'polar-%' or "entitlement"."until" < excluded."until"`, [userId, `polar-${plan}`, until]);

/** Asks Polar what this learner pays for and saves it. Asking again, instead of trusting a message, makes late and repeated messages harmless. */
export async function syncBilling(userId: string): Promise<void> {
  const c = polarConfig();
  if (!c) return;
  const sub = subscriptionFrom(await activeSubscriptions(userId), c.products);
  if (sub) {
    await pool.query(
      `insert into "subscription" ("userId", "plan", "status", "cancels", "date", "until", "trialed") select "id", $2, $3, $4, $5, $6, $7 from "user" where "id" = $1
       on conflict ("userId") do update set "plan" = excluded."plan", "status" = excluded."status", "cancels" = excluded."cancels", "date" = excluded."date",
         "until" = excluded."until", "trialed" = "subscription"."trialed" or excluded."trialed", "updatedAt" = now()`,
      [userId, sub.plan, sub.status, sub.cancels, sub.date, sub.until, sub.trialed]);
    await allow(userId, sub.plan, sub.until);
    return;
  }
  await pool.query(`update "subscription" set "status" = 'ended', "cancels" = false, "date" = least("date", now()), "until" = least("until", now()), "updatedAt" = now() where "userId" = $1 and "status" <> 'ended'`, [userId]);
  await pool.query(`delete from "entitlement" where "userId" = $1 and "plan" like 'polar-%'`, [userId]);
}

async function saved(userId: string): Promise<{ sub: Saved | null; access: { until: Date | null } | null }> {
  const [sub, access] = await Promise.all([
    pool.query<Saved>(`select "plan", "status", "cancels", "date", "until", "trialed" from "subscription" where "userId" = $1`, [userId]).catch(() => ({ rows: [] as Saved[] })), // no such table yet
    pool.query<{ until: Date | null }>(`select "until" from "entitlement" where "userId" = $1 and ("until" is null or "until" > now())`, [userId]),
  ]);
  return { sub: sub.rows[0] ?? null, access: access.rows[0] ?? null };
}

/** Where this learner stands. Puts right what a missed message, or a gift that ran out, left behind. Throws when the database can't say: that isn't "free", and someone who paid keeps the app's last answer. */
export async function readBilling(userId: string): Promise<Billing> {
  const ready = billingReady();
  let s = await saved(userId);
  if (s.sub && s.sub.status !== "ended") {
    if (s.sub.until <= new Date()) {
      if (ready) { await syncBilling(userId).catch((e) => console.error("billing sync:", e instanceof Error ? e.message : e)); s = await saved(userId); }
    } else if (!s.access) await allow(userId, s.sub.plan, s.sub.until);
  }
  return billingFrom(ready, s.sub, s.access);
}

/** Before an account is deleted: nobody may go on paying for an account that is gone. Throws when Polar can't confirm it. */
export async function endBilling(userId: string): Promise<void> {
  const { rows } = await pool.query<{ status: string }>(`select "status" from "subscription" where "userId" = $1`, [userId]).catch(() => ({ rows: [] }));
  if (!rows[0]) {
    // Never bought anything, but Polar may know their email from a checkout they left.
    if (billingReady()) await deleteCustomer(userId).catch(() => {});
    return;
  }
  if (!billingReady() && rows[0].status === "ended") return;
  await deleteCustomer(userId);
}
