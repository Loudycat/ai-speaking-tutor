import { pool } from "@/lib/db";
import { loadSettings, settings } from "@/lib/settings";
import { aiPlan } from "@/lib/ai";
import { polarConfig } from "@/lib/polar";
import { TABLES } from "./tables";

/*
 * Read-only health of everything the console depends on: the database and its
 * tables, sign-in and AI keys (present or not, never their values).
 */

export type Check = { label: string; ok: boolean | null; detail: string };

/** It needs the key and the region. With only one of them, learners quietly get the basic check. */
function azure(): Check {
  const label = "Pronunciation scores (Azure)", have = [process.env.AZURE_SPEECH_KEY, process.env.AZURE_SPEECH_REGION].filter(Boolean).length;
  if (have === 1) return { label, ok: false, detail: "AZURE_SPEECH_KEY and AZURE_SPEECH_REGION are needed together" };
  return { label, ok: have ? true : null, detail: have ? "Key and region set" : "Not set: the free speech check is used" };
}

export async function getStatus(): Promise<{ database: Check[]; services: Check[] }> {
  await loadSettings();
  const database: Check[] = [];
  try {
    const t0 = Date.now();
    const { rows } = await pool.query<{ table_name: string }>(`select table_name from information_schema.tables where table_schema = 'public'`);
    const have = new Set(rows.map((r) => r.table_name));
    database.push({ label: "Database", ok: true, detail: `Connected in ${Date.now() - t0} ms` });
    for (const t of TABLES) database.push({ label: t.label, ok: have.has(t.name), detail: have.has(t.name) ? `Table "${t.name}" is there` : `Table "${t.name}" is missing: run npm run db:migrate` });
  } catch (e) {
    database.push({ label: "Database", ok: false, detail: `Can’t connect: ${(e as Error).message}` });
  }

  const plan = aiPlan(), polar = polarConfig();
  const claude = plan.have.claude, gemini = plan.have.gemini;
  const name = (p: string) => (p === "claude" ? "Claude" : "Gemini");
  const orderText = plan.order.length === 0 ? "No AI available: features fall back to scripted versions"
    : `${plan.order.map(name).join(" first, then ")}${plan.order.length === 1 ? " only" : ""}${plan.dev && settings().aiProvider === "auto" ? " (development: cheapest Gemini only, Claude is never billed)" : ""}`;
  const services: Check[] = [
    { label: "Sign-in", ok: !!process.env.BETTER_AUTH_SECRET, detail: process.env.BETTER_AUTH_SECRET ? "Secret set; sessions are signed" : "BETTER_AUTH_SECRET is not set" },
    { label: "Payments", ok: polar !== null, detail: !polar ? "Not set up: nobody can buy Premium (see Payments in the README)" : polar.live ? "Polar, real money" : "Polar’s sandbox: test cards only" },
    { label: "Claude", ok: claude, detail: !claude ? "No key: Claude is skipped" : plan.order.includes("claude") ? `Key set · model ${plan.claudeModel}` : "Key set, but not used in development" },
    { label: "Gemini", ok: gemini, detail: gemini ? `Key set · model ${plan.geminiModel}` : "No key: Gemini is skipped" },
    { label: "AI order", ok: plan.order.length > 0, detail: orderText },
    azure(),
  ];

  return { database, services };
}
