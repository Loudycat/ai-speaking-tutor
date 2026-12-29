import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { pool } from "@/lib/db";
import { loadSettings, settings } from "@/lib/settings";

/*
 * Who may use what we pay for (AI, Gemini's voice and listening, pronunciation scores), and how much of it a day.
 * Premium only: guests and free accounts are refused before any provider is called, so they never cost anything.
 * Every request that passes counts one against the account. The limit comes from
 * the admin console's Settings (else env AI_LIMIT_PREMIUM). If the count can't
 * be saved, this server counts in memory with the same limits, so learning goes on but nobody gets unlimited calls.
 * When today's AI spend reaches the stop point (budgetStopPercent of dailyBudgetUsd), AI calls pause until tomorrow.
 */

/** Counts kept here while the database can't be reached: subject → calls today (UTC). */
const offline = new Map<string, { day: string; calls: number }>();
function countOffline(key: string) {
  const day = new Date().toISOString().slice(0, 10);
  const hit = offline.get(key);
  const calls = hit && hit.day === day ? hit.calls + 1 : 1;
  if (!hit || hit.day !== day) {
    // A new day: start the memory over rather than let it grow.
    for (const v of offline.values()) if (v.day !== day) { offline.clear(); break; }
  }
  offline.set(key, { day, calls });
  return calls;
}

/** Today's AI spend, read at most once a minute (null when it can't be read). */
let spend: { at: number; usd: number | null } = { at: 0, usd: null };
async function spendToday() {
  if (Date.now() - spend.at < 60_000) return spend.usd;
  const usd = await pool.query<{ v: number }>(`select coalesce(sum("costUsd"), 0)::float v from "aiCall" where "at" >= current_date`).then((r) => r.rows[0].v, () => null);
  spend = { at: Date.now(), usd };
  return usd;
}
/** Calls a day for a Premium learner (console Settings, else env, else default). Await loadSettings() first in a request. */
export const dailyLimit = () => settings().aiLimitPremium;

export type Gate = { ok: true; subject: string; used: number; limit: number } | { ok: false; response: Response };

/** Speech checks (speech-to-text, pronunciation) and lines spoken aloud by Gemini are each counted separately, at this many times the AI limit, so speaking never eats the AI practice. */
export const SPEECH_FACTOR = 3;

const refused = () => Response.json({ error: "premium", message: "This is part of Premium." }, { status: 402 });

/**
 * Lets Premium learners through, counts the request and says whether it is within today’s limit. Everyone else gets
 * a 402. `pool: "speech"` and `"voice"` use their own allowances. `everyone`: any signed-in learner may pass, only
 * for the admin's "Free talk for everyone" switch.
 */
export async function aiGate(pool_: "ai" | "speech" | "voice" = "ai", everyone = false): Promise<Gate> {
  const [h] = await Promise.all([headers(), loadSettings()]);
  const session = await auth.api.getSession({ headers: h });
  if (!session) return { ok: false, response: refused() };
  if (!everyone) {
    // Can't tell (no table yet, or the database is down): refuse, so it never costs anything by mistake.
    const paid = await pool.query('select 1 from "entitlement" where "userId" = $1 and ("until" is null or "until" > now())', [session.user.id]).then((r) => !!r.rowCount, () => false);
    if (!paid) return { ok: false, response: refused() };
  }
  const subject = `u:${session.user.id}`;
  const limit = dailyLimit() * (pool_ === "ai" ? 1 : SPEECH_FACTOR);
  const key = pool_ === "ai" ? subject : `${subject}|${pool_}`; // these rows don’t match "u:<id>", so admin AI counts stay AI-only
  const { dailyBudgetUsd, budgetStopPercent } = settings();
  const spent = await spendToday();
  if (spent !== null && spent >= (dailyBudgetUsd * budgetStopPercent) / 100) {
    console.error(`usage: AI paused, ${spent.toFixed(2)} USD spent today (stop at ${budgetStopPercent}% of ${dailyBudgetUsd} USD)`);
    return { ok: false, response: Response.json({ error: "paused", message: "AI practice is paused for the rest of today. Lessons and review still work." }, { status: 503 }) };
  }
  {
    let used: number;
    try {
      const { rows } = await pool.query<{ calls: number }>(
        `insert into "aiUsage" ("subject", "day", "calls") values ($1, CURRENT_DATE, 1)
         on conflict ("subject", "day") do update set "calls" = "aiUsage"."calls" + 1 returning "calls"`, [key]);
      used = rows[0]?.calls ?? 1;
    } catch (e) {
      console.error("usage: counting in memory,", e instanceof Error ? e.message : e);
      used = countOffline(key);
    }
    if (used > limit) {
      return { ok: false, response: Response.json({ error: "limit", limit, message: pool_ === "speech" ? "You’ve used today’s speaking checks. They reset tomorrow." : "You’ve reached today’s limit. It resets tomorrow." }, { status: 429 }) };
    }
    return { ok: true, subject, used, limit };
  }
}
