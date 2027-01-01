import { createECDH } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import pg from "pg";
import { aiPlan } from "@/lib/ai";
import { priceOf } from "@/lib/aiLog";
import { JUDGE_MODEL, LISTEN_MODEL } from "@/lib/aiModels";
import { emailConfig } from "@/lib/mailer";
import prices from "@/lib/mock/prices.json";
import { polarConfig, PolarError, polarGet, VERSION } from "@/lib/polar";
import { resolveSettings, parseSetting, SETTING_LABELS, SETTINGS, type SettingKey, type Values } from "@/lib/settingsRules";
import { VOICE_MODEL } from "@/lib/voices";
import { ownerEmails } from "./accessRule";
import { TABLES } from "./tables";

/*
 * The inside half of the launch check (npm run launch:check): what only the server can see. Which settings are there,
 * whether each key is accepted, and whether the database is complete. Served by /api/admin/launch.
 *
 * It only reads, costs nothing and sends nothing. What it returns names settings and says what is wrong with them; it
 * never holds a key, an email address, or what another service answered.
 * It doesn't import auth.ts: that fails when the sign-in secret is missing, which is one of the things to report.
 */

export type Item = {
  id: string;
  label: string;
  /** bad: fix before launch. warn: look at it. off: optional and not switched on. unknown: couldn't be tested. */
  state: "ok" | "bad" | "warn" | "off" | "unknown";
  says: string;
  fix?: string;
};
export type LaunchReport = { version: { commit: string | null; env: string | null }; items: Item[] };

type Row = Record<string, unknown>;
export type Query = (sql: string, values?: unknown[]) => Promise<Row[]>;
export type Database = { query: Query; close: () => Promise<void> } | { code: string };

const WAIT_MS = 8000;
const env = (k: string) => process.env[k]?.trim() || undefined;
const list = (words: string[]) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The answer of a service we only read from: its status (0: no answer) and its JSON. */
async function read(url: string, headers: Record<string, string>, method = "GET"): Promise<{ status: number; body: Row }> {
  try {
    const res = await fetch(url, { method, headers, cache: "no-store", signal: AbortSignal.timeout(WAIT_MS) });
    const body: unknown = await res.json().catch(() => null);
    return { status: res.status, body: body && typeof body === "object" ? (body as Row) : {} };
  } catch {
    return { status: 0, body: {} };
  }
}
/** No answer, too busy, or broken on their side: says nothing about our key. */
const noVerdict = (status: number) => status === 0 || status === 429 || status >= 500;
const didNotSay = (who: string, status: number) => `${who} ${status ? `answered ${status}` : "didn’t answer"}, so the key couldn’t be tested. Run the check again in a few minutes.`;

/* ---------- settings ---------- */

const NAMES = [
  "DATABASE_URL", "BETTER_AUTH_SECRET", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "ANTHROPIC_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY", "CLAUDE_MODEL", "GEMINI_MODEL",
  "AZURE_SPEECH_KEY", "AZURE_SPEECH_REGION", "ADMIN_EMAILS", "CRON_SECRET", "RESEND_API_KEY", "EMAIL_FROM", "VAPID_PRIVATE_KEY", "VAPID_SUBJECT",
  "POLAR_ACCESS_TOKEN", "POLAR_WEBHOOK_SECRET", "POLAR_PRODUCT_MONTHLY", "POLAR_PRODUCT_YEARLY", "POLAR_SERVER",
];

/** Values pasted with a space, a line break or quotes around them: they count as set, and then quietly don't work. */
function tidy(): Item[] {
  const messy = NAMES.filter((n) => { const v = process.env[n]; return !!v && (v !== v.trim() || /^(["'`]).*\1$/.test(v.trim())); });
  return messy.length ? [{ id: "tidy", label: "Pasted values", state: "warn", says: `${list(messy)} ${messy.length === 1 ? "has" : "have"} spaces, a line break or quotes around the value.`, fix: "Paste only the value itself, then redeploy." }] : [];
}

function secret(): Item {
  const label = "Sign-in secret", fix = "Set BETTER_AUTH_SECRET in Vercel to a long random text, then redeploy. To make one, run node -e \"console.log(crypto.randomBytes(32).toString('base64'))\" and copy what it prints.";
  const value = process.env.BETTER_AUTH_SECRET || process.env.AUTH_SECRET;
  if (!value && process.env.BETTER_AUTH_SECRETS) return { id: "secret", label, state: "ok", says: "Set as BETTER_AUTH_SECRETS." };
  if (!value?.trim() || value === "better-auth-secret-12345678901234567890") return { id: "secret", label, state: "bad", says: "BETTER_AUTH_SECRET isn’t set, so nobody can sign in and most of the app answers with an error.", fix };
  if (value.length < 32) return { id: "secret", label, state: "warn", says: "BETTER_AUTH_SECRET is short, so it is easier to guess.", fix: `${fix} Everyone has to sign in again after that.` };
  return { id: "secret", label, state: "ok", says: "Set." };
}

/** The site's own address, which Google, reset links and the way back from paying are built from. `site` is the address being checked. */
function address(site: string): Item {
  const label = "Site address", raw = process.env.BETTER_AUTH_URL;
  const bad = (says: string, fix = `Set BETTER_AUTH_URL to ${site}, then redeploy.`): Item => ({ id: "address", label, state: "bad", says, fix });
  if (!raw) return bad("BETTER_AUTH_URL isn’t set, so learners can’t get emails and Google sign-in may fail.");
  // Better Auth adds its own path to the value as it is, so a space at the end breaks it.
  if (raw !== raw.trim() || !/^https?:\/\//.test(raw) || !URL.canParse(`${raw}/api/auth`)) return bad("BETTER_AUTH_URL isn’t a proper address, which breaks sign-in and most of the app.");
  const url = new URL(raw), path = url.pathname;
  if (path !== "/" && path !== "/api/auth") return bad("BETTER_AUTH_URL has something after the site’s name, which breaks sign-in.");
  if (url.origin !== site) return bad(`BETTER_AUTH_URL is ${url.origin}, not the address being checked. Google sign-in, reset links and the way back from paying go there.`, `If learners will use ${site}, set BETTER_AUTH_URL to it, then redeploy. If they will use ${url.origin}, change nothing and run this check on that address.`);
  return { id: "address", label, state: "ok", says: "BETTER_AUTH_URL is this site." };
}

/* ---------- database ---------- */

/** A connection of its own with a time limit: the app's pool has none, and would wait for a server that never answers. */
export async function openDatabase(): Promise<Database> {
  const url = process.env.DATABASE_URL;
  if (!url?.trim()) return { code: "missing" };
  try {
    const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: WAIT_MS, query_timeout: WAIT_MS });
    client.on("error", () => {}); // a connection that drops later must not stop the server
    try { await client.connect(); } catch (e) { await client.end().catch(() => {}); throw e; }
    return { query: async (sql, values) => (await client.query(sql, values)).rows as Row[], close: () => client.end().catch(() => {}) };
  } catch (e) {
    const code = (e as { code?: unknown }).code; // the message can hold the server's name
    return { code: typeof code === "string" ? code : "timeout" };
  }
}

function noDatabase(code: string): Item {
  const why: Record<string, string> = {
    missing: "DATABASE_URL isn’t set.",
    ERR_INVALID_URL: "DATABASE_URL isn’t a proper address.",
    ENOTFOUND: "The server named in DATABASE_URL doesn’t exist.",
    ECONNREFUSED: "The server in DATABASE_URL refuses the connection.",
    "28P01": "The name or password in DATABASE_URL is wrong.",
    "28000": "The name or password in DATABASE_URL is wrong.",
    "3D000": "The database named in DATABASE_URL doesn’t exist on that server.",
  };
  return {
    id: "database", label: "Database", state: "bad",
    says: `${why[code] ?? "The database in DATABASE_URL can’t be reached (it may be asleep, paused or blocked)."} Nobody can sign up or keep their progress.`,
    fix: "Copy the connection address from the database’s own page into DATABASE_URL, then redeploy.",
  };
}

async function database(query: Query): Promise<Item[]> {
  const columns = await query(`select table_name as "table", column_name as "column" from information_schema.columns where table_schema = 'public'`);
  const have = new Set(columns.map((c) => String(c.table)));
  const missing = TABLES.filter((t) => !have.has(t.name));
  const fix = "On your computer, put the live database’s address in DATABASE_URL in .env.local, run npm run db:migrate, then put the old address back. If sign-in still fails afterwards, redeploy.";
  const connected: Item = { id: "database", label: "Database", state: "ok", says: "Connected." };
  if (missing.length === TABLES.length) return [connected, { id: "tables", label: "Database tables", state: "bad", says: "The database is empty.", fix }];
  if (missing.length) {
    const serious = missing.filter((t) => !t.quiet);
    return [connected, {
      id: "tables", label: "Database tables", state: serious.length ? "bad" : "warn",
      says: `${plural(missing.length, "table is", "tables are")} missing: ${list(missing.map((t) => t.label.toLowerCase()))}.`, fix,
    }];
  }
  if (!columns.some((c) => c.table === "reminder" && c.column === "course")) return [connected, { id: "tables", label: "Database tables", state: "warn", says: "An older change is missing, so reminders always say Spanish.", fix }];
  return [connected, { id: "tables", label: "Database tables", state: "ok", says: `All ${TABLES.length} are there.` }];
}

async function admins(query: Query | null, extra: string[]): Promise<Item> {
  const label = "Admin area", owners = ownerEmails(), emails = [...new Set([...owners, ...extra])];
  if (!owners.length) return { id: "admins", label, state: "bad", says: `ADMIN_EMAILS isn’t set${extra.length ? "" : ", so nobody can open the admin area"}.`, fix: "Put the owner’s email address in ADMIN_EMAILS, then redeploy." };
  const found = query ? await query(`select "emailVerified" as "confirmed" from "user" where lower("email") = any($1)`, [emails]).catch(() => null) : null;
  if (!found) return { id: "admins", label, state: "unknown", says: `${plural(emails.length, "admin is", "admins are")} listed. Whether they can get in couldn’t be checked without the database.` };
  const confirmed = found.filter((r) => r.confirmed === true).length;
  if (confirmed) return { id: "admins", label, state: "ok", says: `${confirmed} of ${plural(emails.length, "admin")} can open it.` };
  return found.length
    ? { id: "admins", label, state: "warn", says: "The admin signed up, but the email isn’t confirmed, so the admin area stays closed.", fix: emailConfig() ? "On the sign-in page, press “Forgot your password?” and use the link in the email. That confirms the address." : "Confirm it by hand with npm run admin:confirm (README, “Admins”). For that, .env.local needs the live DATABASE_URL and the same ADMIN_EMAILS." }
    : { id: "admins", label, state: "warn", says: "No admin has signed up yet.", fix: "Create the account with an address from ADMIN_EMAILS, then confirm it (README, “Admins”)." };
}

/* ---------- sign-in with Google ---------- */

function google(site: string): Item {
  const label = "Google sign-in", have = ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"].filter((n) => env(n));
  if (!have.length) return { id: "google", label, state: "off", says: "Not set up: the button is hidden, and learners use email and a password.", fix: "To offer it, see README, “Google sign-in”." };
  if (have.length === 1) return { id: "google", label, state: "bad", says: `Only ${have[0]} is set, so the button stays hidden.`, fix: "Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET, then redeploy." };
  if (!env("GOOGLE_CLIENT_ID")!.endsWith(".apps.googleusercontent.com")) return { id: "google", label, state: "bad", says: "GOOGLE_CLIENT_ID doesn’t look like one: it should end in .apps.googleusercontent.com.", fix: "Copy it again from Google Cloud, Credentials. Then redeploy." };
  return { id: "google", label, state: "unknown", says: "Both values are set. Only a real sign-in shows whether Google accepts them.", fix: `In Google Cloud, Credentials, open your OAuth client. “Authorized redirect URIs” must have ${site}/api/auth/callback/google. Then press “Continue with Google” once on the site.` };
}

/* ---------- AI ---------- */

type Lately = { good: Date | null; failed: Date | null };
type Log = Record<string, Lately>;
/** From the app's own log: when each model last worked and last failed, in the past week. Null when the log can't be read. */
async function lately(query: Query | null): Promise<Log | null> {
  const rows = query ? await query(`select "model", max("at") filter (where "ok") as "good", max("at") filter (where not "ok" and coalesce("error", '') not like 'refused%') as "failed"
    from "aiCall" where "at" > now() - interval '7 days' group by "model"`).catch(() => null) : null;
  return rows && Object.fromEntries(rows.map((r) => [String(r.model), { good: r.good as Date | null, failed: r.failed as Date | null }]));
}
const NO_CREDIT_TEST = "Whether there is credit can’t be tested for free.";

/** The key is accepted. The log may know more: whether real calls went through. */
function accepted(id: string, label: string, models: string[], log: Log | null): Item {
  const says = `The key is accepted and ${models.length === 1 ? "the model is" : models.length === 2 ? "both models are" : `all ${models.length} models are`} there.`;
  const failing = models.find((m) => { const l = log?.[m]; return l?.failed && !(l.good && l.good > l.failed); }), when = failing && log?.[failing].failed;
  if (when) return { id, label, state: "warn", says: `${says} But the last real call to ${failing} failed, on ${when.toISOString().slice(0, 16).replace("T", " at ")} UTC.`, fix: "The usual reason is no credit; the admin area shows it under AI & costs. If you have repaired it since then, use the AI once in the app and run this again." };
  if (models.some((m) => log?.[m]?.good)) return { id, label, state: "ok", says: `${says} It answered learners in the past week.` };
  return { id, label, state: "ok", says: `${says} ${NO_CREDIT_TEST}` };
}

async function gemini(log: Log | null): Promise<Item> {
  const id = "gemini", label = "Listening and voices (Gemini)", key = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!key?.trim()) return { id, label, state: "bad", says: "No key. iPhones and some browsers can’t hear the learner, and lines without a recording get a robot voice.", fix: "Set GEMINI_API_KEY (from Google AI Studio), then redeploy." };
  const models = [...new Set([aiPlan().geminiModel, LISTEN_MODEL, VOICE_MODEL])];
  const answers = await Promise.all(models.map((m) => read(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}`, { "x-goog-api-key": key.trim() })));
  const gone = models.filter((_, i) => answers[i].status === 404);
  const refused = answers.find((a) => a.status >= 400 && a.status < 500 && a.status !== 404 && a.status !== 429);
  if (refused) {
    const text = JSON.stringify(refused.body);
    if (refused.status === 401 || /API_KEY_INVALID|API key not valid|"authentication"/i.test(text)) return { id, label, state: "bad", says: "Google doesn’t accept the key.", fix: "Make a new key in Google AI Studio, put it in GEMINI_API_KEY, then redeploy." };
    if (refused.status === 403) return { id, label, state: "bad", says: "Google blocks this key or its project.", fix: "In Google AI Studio, check that the key has no restrictions and the project is allowed to use the Gemini API." };
    if (refused.status === 402 || /failed_precondition/i.test(text)) return { id, label, state: "bad", says: "Google asks for billing first.", fix: "In Google AI Studio, check billing and credit." };
    return { id, label, state: "unknown", says: didNotSay("Google", refused.status) };
  }
  if (gone.length) return { id, label, state: "bad", says: `The key is accepted, but Google doesn’t have ${list(gone)}.`, fix: gone.includes(process.env.GEMINI_MODEL ?? "") ? "Correct GEMINI_MODEL or remove it, then redeploy." : "The model was retired: the code has to name a newer one." };
  const silent = answers.find((a) => a.status !== 200);
  return silent ? { id, label, state: "unknown", says: didNotSay("Google", silent.status) } : accepted(id, label, models, log);
}

async function claude(hasGemini: boolean, log: Log | null): Promise<Item> {
  const id = "claude", label = "AI partner and translator (Claude)", key = env("ANTHROPIC_API_KEY");
  if (!key) {
    const fix = "Set ANTHROPIC_API_KEY (from Claude’s console), then redeploy.";
    return hasGemini ? { id, label, state: "warn", says: "No key, so Gemini does this work alone, with no backup.", fix } : { id, label, state: "bad", says: "No AI key at all: the translator is off, and conversations follow a script.", fix };
  }
  const models = [...new Set([aiPlan().claudeModel, JUDGE_MODEL])], client = new Anthropic({ apiKey: key, maxRetries: 0, timeout: WAIT_MS });
  const answers = await Promise.all(models.map((m) => client.models.retrieve(m).then((r) => ({ status: 200, stage: r.lifecycle as string, text: "" }), (e: { status?: number; message?: string }) => ({ status: e.status ?? 0, stage: "", text: e.message ?? "" }))));
  const gone = models.filter((_, i) => answers[i].status === 404 || answers[i].stage === "retired");
  const refused = answers.find((a) => a.status >= 400 && a.status < 500 && a.status !== 404 && a.status !== 429);
  if (refused) {
    const bad = (says: string, fix: string): Item => ({ id, label, state: "bad", says, fix });
    if (/not scoped to a workspace/i.test(refused.text)) return bad("The key isn’t tied to one workspace, so Claude refuses it.", "In Claude’s console, make a key inside one workspace, put it in ANTHROPIC_API_KEY, then redeploy.");
    if (refused.status === 401 || refused.status === 403) return bad("Claude doesn’t accept the key. Learners see no error: Gemini or a script takes over.", "Make a new key in Claude’s console, put it in ANTHROPIC_API_KEY, then redeploy.");
    if (refused.status === 402) return bad("Claude reports a billing problem.", "In Claude’s console, check billing and credit.");
    return { id, label, state: "unknown", says: `Claude answered ${refused.status}. The reason may be a spending limit or an account on hold.`, fix: "Look in Claude’s console under Limits and Billing." };
  }
  if (gone.length) return { id, label, state: "bad", says: `The key is accepted, but Claude no longer offers ${list(gone)}.`, fix: gone.includes(process.env.CLAUDE_MODEL ?? "") ? "Correct CLAUDE_MODEL or remove it, then redeploy." : "The code has to name a newer model." };
  const silent = answers.find((a) => a.status !== 200);
  if (silent) return { id, label, state: "unknown", says: silent.status === 429 ? "Claude is busy, or the account’s spending cap is reached. Run the check again in a few minutes." : didNotSay("Claude", silent.status) };
  const old = models.filter((_, i) => answers[i].stage === "deprecated");
  if (old.length) return { id, label, state: "warn", says: `The key is accepted, but ${list(old)} will be retired.`, fix: "The code has to name a newer model before then." };
  return accepted(id, label, models, log);
}

/** The daily limits and the spending stop. Values saved in the admin area win over Vercel's. */
function spending({ values, source }: ReturnType<typeof resolveSettings>, keys: { gemini: boolean; claude: boolean }, counted: boolean): Item[] {
  const out: Item[] = [], where = (k: SettingKey) => (source[k] === "console" ? "the admin area, under Settings" : `Vercel (${SETTINGS[k].env})`);
  const loose = (["aiLimitGuest", "aiLimitFree"] as const).filter((k) => values[k] > SETTINGS[k].def * 5);
  if (loose.length) out.push({
    id: "limits", label: "Daily AI limits", state: "warn",
    says: `${list(loose.map((k) => `${SETTING_LABELS[k].toLowerCase()} is ${values[k].toLocaleString("en-US")} a day`))} (normal: ${list(loose.map((k) => String(SETTINGS[k].def)))}). That was for testing, and one person could spend a lot.`.replace(/^./, (c) => c.toUpperCase()),
    fix: `Lower ${loose.length === 1 ? "it" : "them"} in ${[...new Set(loose.map(where))].join(" and ")} before you launch.`,
  });
  const shut = (["aiLimitGuest", "aiLimitFree"] as const).filter((k) => values[k] === 0);
  if (shut.length) out.push({ id: "limits-zero", label: "Daily AI limits", state: "warn", says: `${list(shut.map((k) => SETTING_LABELS[k]))} is 0, so those learners get no AI at all.`, fix: `Raise it in ${where(shut[0])}.` });
  const plan = aiPlan(), uncounted: string[] = [];
  if (keys.gemini && !plan.geminiModel.startsWith("gemini")) uncounted.push(plan.geminiModel);
  else if (keys.gemini && (values.geminiPriceIn === null || values.geminiPriceOut === null)) uncounted.push(plan.geminiModel);
  if (keys.claude && !priceOf(plan.claudeModel)) uncounted.push(plan.claudeModel);
  const stop = (values.dailyBudgetUsd * values.budgetStopPercent) / 100;
  out.push(!counted
    ? { id: "spend", label: "Spending stop", state: "warn", says: "The daily stop doesn’t work now, because the site can’t read what it has spent.", fix: "Repair the database first (see “Database” and “Database tables” in this report)." }
    : uncounted.length
    ? { id: "spend", label: "Spending stop", state: "warn", says: `What ${list(uncounted)} writes isn’t counted, so the daily stop at $${stop} can’t protect you from it.`, fix: uncounted.some((m) => m === plan.geminiModel) ? "Fill in the two Gemini prices in the admin area, under Settings." : "Add the model’s price to the list in the code." }
    : { id: "spend", label: "Spending stop", state: "ok", says: `All AI pauses once $${stop} is spent in a day. Raise it before a busy launch day.` });
  const ignored = (Object.keys(SETTINGS) as SettingKey[]).filter((k) => { const name = SETTINGS[k].env; return name && parseSetting(k, process.env[name]).error; }).map((k) => SETTINGS[k].env!);
  if (ignored.length) out.push({ id: "ignored", label: "Settings with a wrong value", state: "warn", says: `${list(ignored)} can’t be read, so the normal value is used instead.`, fix: "Correct it (.env.example says what each one takes), then redeploy." });
  return out;
}

/** Free talk is Premium. With payments off and not open to all, learners are sent to a page where they can't buy it. */
function freeTalk(values: Values): Item {
  const label = "Free talk";
  if (values.freeTalkOpen) return { id: "freetalk", label, state: polarConfig() ? "warn" : "ok", says: "Open to everyone who is signed in.", ...(polarConfig() && { fix: "It is sold as part of Premium. Close it in the admin area if it shouldn’t be free." }) };
  return polarConfig() ? { id: "freetalk", label, state: "ok", says: "For Premium learners." } : { id: "freetalk", label, state: "warn", says: "It needs Premium, but Premium can’t be bought yet, so learners reach a dead end.", fix: "Open it for everyone in the admin area, under Settings, until payments are on." };
}

async function azure(): Promise<Item> {
  const id = "azure", label = "Pronunciation scores (Azure)", key = env("AZURE_SPEECH_KEY"), region = process.env.AZURE_SPEECH_REGION; // as the app reads it: a space at the end switches it off
  if (!key && !region) return { id, label, state: "off", says: "Not set up: the sound clinic uses its basic check.", fix: "To switch it on, set AZURE_SPEECH_KEY and AZURE_SPEECH_REGION in Vercel, then redeploy." };
  if (!key || !region || !/^[a-z0-9-]+$/i.test(region)) return { id, label, state: "bad", says: "The key and the region are needed together, and the region is a short name like westeurope.", fix: "Set AZURE_SPEECH_KEY and AZURE_SPEECH_REGION, then redeploy." };
  const { status } = await read(`https://${region}.api.cognitive.microsoft.com/sts/v1.0/issueToken`, { "Ocp-Apim-Subscription-Key": key }, "POST");
  if (status === 200) return { id, label, state: "ok", says: "The key is accepted." };
  if (status === 401 || status === 403) return { id, label, state: "bad", says: "Azure doesn’t accept this key in this region.", fix: "Copy the key and the region again from the Speech resource in Azure, then redeploy." };
  return { id, label, state: "unknown", says: status ? didNotSay("Azure", status) : "Azure didn’t answer. The region’s name may be wrong.", ...(!status && { fix: "Compare AZURE_SPEECH_REGION with the Speech resource in Azure." }) };
}

/* ---------- email, alerts, reminders ---------- */

async function email(): Promise<Item> {
  const id = "email", label = "Emails (Resend)", key = env("RESEND_API_KEY"), from = env("EMAIL_FROM");
  if (!key && !from) return { id, label, state: "off", says: "Not set up: a learner who forgets their password can’t get back in.", fix: "Best done before launch (README, “Email”)." };
  if (!key || !from) return { id, label, state: "bad", says: `${key ? "EMAIL_FROM" : "RESEND_API_KEY"} is missing, so no emails are sent.`, fix: "Set RESEND_API_KEY and EMAIL_FROM together (README, “Email”), then redeploy." };
  const domain = /^(?:[^\s@<>]+|[^<>]*<[^\s@<>]+)@([^\s@<>]+\.[^\s@<>]+)$/.exec(from.includes("<") ? from.replace(/>$/, "") : from)?.[1].toLowerCase();
  if (!domain || from.includes("<") !== from.endsWith(">")) return { id, label, state: "bad", says: "EMAIL_FROM isn’t an email address.", fix: "Write it like: Loudycat <hello@your-site.com>. Then redeploy." };
  if (!emailConfig()) return { id, label, state: "bad", says: "Emails stay off until BETTER_AUTH_URL is right, because their links need it.", fix: "See “Site address”." };
  const { status, body } = await read(`${env("RESEND_API_URL") ?? "https://api.resend.com"}/domains?limit=100`, { Authorization: `Bearer ${key}` });
  // A key that may only send is what the README asks for. It can't see the domains, and Resend says so with 401 and this name.
  if (status === 401 && body.name === "restricted_api_key") return { id, label, state: "unknown", says: "The key is real and may only send, as it should. So it can’t tell whether the address it sends from is ready.", fix: `In Resend, Domains, ${domain} must say “Verified”. Then reset a password once.` };
  if (noVerdict(status)) return { id, label, state: "unknown", says: didNotSay("Resend", status) };
  if (status !== 200) return { id, label, state: "bad", says: status === 403 ? "The key is switched off in Resend." : "Resend doesn’t accept the key.", fix: "Make a new key in Resend, put it in RESEND_API_KEY, then redeploy." };
  const found = (Array.isArray(body.data) ? (body.data as Row[]) : []).find((d) => String(d.name).toLowerCase() === domain);
  if (!found) return body.has_more ? { id, label, state: "unknown", says: `The key works, but ${domain} isn’t among the first 100 domains.` } : { id, label, state: "bad", says: `The key works, but ${domain} isn’t in Resend, so every email is refused.`, fix: `Add ${domain} in Resend, Domains.` };
  if (found.status === "verified") return { id, label, state: "ok", says: `The key works and ${domain} is verified.` };
  return { id, label, state: /^partially|temporary/.test(String(found.status)) ? "warn" : "bad", says: `The key works, but ${domain} isn’t fully verified in Resend.`, fix: "In Resend, Domains, finish the steps it shows." };
}

/** Who hears about problems. Nothing runs these checks by the clock yet, so they only happen when an admin opens the console. */
function alerts(people: number): Item {
  const label = "Warnings for the admins", gaps = [
    ...(!env("RESEND_API_KEY") ? ["emails aren’t set up"] : []),
    ...(!people ? ["there is nobody to write to"] : []),
    ...(env("RESEND_API_KEY") && !env("ALERT_FROM") ? ["without ALERT_FROM, Resend only delivers to its own account’s address"] : []),
  ];
  return { id: "alerts", label, state: "warn", says: `The site looks for problems only when someone opens the admin area, not by itself.${gaps.length ? ` Also, ${list(gaps)}.` : ""}`, fix: `Open the admin area every day.${env("RESEND_API_KEY") && env("EMAIL_FROM") && !env("ALERT_FROM") ? " Also set ALERT_FROM in Vercel to the same value as EMAIL_FROM, then redeploy, so that the warnings arrive." : ""}` };
}

const KEY_TEXT = /^[A-Za-z0-9_-]+$/;
/** The two push keys are one pair: the public one can be worked out from the private one. */
export function pushKeysMatch(publicKey: string, privateKey: string): boolean {
  if (!KEY_TEXT.test(publicKey) || !KEY_TEXT.test(privateKey)) return false; // web-push refuses anything else when it sends
  try {
    const pair = createECDH("prime256v1"), priv = Buffer.from(privateKey, "base64url");
    if (priv.length !== 32) return false;
    pair.setPrivateKey(priv);
    return pair.getPublicKey().equals(Buffer.from(publicKey, "base64url"));
  } catch {
    return false;
  }
}

function reminders(): Item {
  const id = "reminders", label = "Daily reminders";
  // Written out in full, so the build puts in the value the browsers have too.
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY, privateKey = process.env.VAPID_PRIVATE_KEY;
  const fix = "Make a pair with npx web-push generate-vapid-keys, set NEXT_PUBLIC_VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY, then redeploy.";
  if (!publicKey && !privateKey) return { id, label, state: "off", says: "Not set up: learners aren’t offered any.", fix };
  if (!privateKey) return { id, label, state: "bad", says: "Learners can turn them on, but none are ever sent: VAPID_PRIVATE_KEY is missing.", fix };
  if (!publicKey) return { id, label, state: "bad", says: "NEXT_PUBLIC_VAPID_PUBLIC_KEY is missing, so learners aren’t offered any.", fix };
  if (!pushKeysMatch(publicKey, privateKey)) return { id, label, state: "bad", says: "The two VAPID keys don’t belong together, so every reminder fails.", fix };
  const host = env("VERCEL_PROJECT_PRODUCTION_URL"), subject = process.env.VAPID_SUBJECT || (host ? `https://${host}` : "");
  if (!URL.canParse(subject) || !/^(https|mailto):/.test(subject)) return { id, label, state: "bad", says: "VAPID_SUBJECT is missing or isn’t a proper contact, so no reminders are sent.", fix: "Set it to mailto: and an email address, then redeploy." };
  return { id, label, state: "ok", says: "The keys belong together, and the hourly job is allowed to run." };
}

/* ---------- payments ---------- */

const POLAR_NAMES = ["POLAR_ACCESS_TOKEN", "POLAR_WEBHOOK_SECRET", "POLAR_PRODUCT_MONTHLY", "POLAR_PRODUCT_YEARLY"];
type Product = { is_archived?: boolean; recurring_interval?: string; prices?: { is_archived?: boolean; price_amount?: number; price_currency?: string }[] };
type Hook = { url?: string; secret?: unknown; enabled?: boolean; api_version?: string; format?: string; events?: string[] };

async function payments(site: string): Promise<Item> {
  const id = "payments", label = "Payments (Polar)", bad = (says: string, fix: string): Item => ({ id, label, state: "bad", says, fix });
  const setup = `In .env.local, set POLAR_ACCESS_TOKEN and POLAR_SERVER to the ones for the live site. Run npm run polar:setup -- --url ${site}, copy the values it prints to Vercel, then redeploy (README, “Payments”).`;
  const missing = POLAR_NAMES.filter((n) => !env(n)), c = polarConfig();
  if (missing.length === POLAR_NAMES.length) return { id, label, state: "off", says: "Not set up: Premium can’t be bought, and the plan page says so.", fix: "To sell Premium, see README, “Payments”." };
  if (!c) return bad(`${list(missing)} ${missing.length === 1 ? "is" : "are"} missing, so Premium can’t be bought.`, setup);
  const ask = <T>(path: string) => polarGet<T>(path).then((data) => ({ status: 200, data }), (e: unknown) => ({ status: e instanceof PolarError ? e.status : 0, data: null }));
  const [hooks, ...products] = await Promise.all([ask<{ items?: Hook[] }>("/webhooks/endpoints?limit=100"), ...prices.plans.map((p) => ask<Product>(`/products/${encodeURIComponent(c.products[p.id as keyof typeof c.products])}`))]);
  const server = c.live ? "Polar" : "Polar’s test site";
  if (products.some((p) => p.status === 401 || p.status === 403)) return bad(`${server} doesn’t accept the token.`, "Tokens and plans belong either to the test site or to the real one. Check POLAR_ACCESS_TOKEN and POLAR_SERVER, then redeploy.");
  const unanswered = products.find((p) => noVerdict(p.status));
  if (unanswered) return { id, label, state: "unknown", says: didNotSay("Polar", unanswered.status) };
  for (const [i, plan] of prices.plans.entries()) {
    const p = products[i].data, price = p?.prices?.find((x) => !x.is_archived);
    if (!p || p.is_archived) return bad(`${server} doesn’t have the ${plan.id} plan.`, setup);
    if (p.recurring_interval !== plan.interval || price?.price_amount !== Math.round(plan.price * 100) || price.price_currency?.toLowerCase() !== prices.currency.toLowerCase()) return bad(`The ${plan.id} plan costs something else in Polar than on our plan page ($${plan.price} a ${plan.interval}).`, "Change the price in Polar, or the one on our page.");
  }
  if (!c.live) return bad("Only test cards work: Polar’s test site is on. Nobody can pay, and a test card gets Premium for free.", "Before launch, set up the real one (README, “Payments”) and set POLAR_SERVER to production. Then redeploy.");
  if (env("POLAR_API_URL")) return bad("POLAR_API_URL is set, which is only for tests: payments go to another address than Polar’s.", "Remove it, then redeploy.");
  const url = `${site}/api/polar/webhook`, hook = hooks.data?.items?.find((h) => h.url === url);
  if (hooks.status !== 200) return { id, label, state: "unknown", says: "The token and both plans work. Whether Polar tells us about payments couldn’t be seen.", fix: `In Polar, Settings, Webhooks, look for ${url}.` };
  if (!hook) return bad("Polar doesn’t tell this site when someone pays, renews or cancels.", setup);
  if (!hook.enabled || hook.api_version !== VERSION || hook.format !== "raw" || !hook.events?.includes("customer.state_changed")) return bad("Polar’s messages to this site are off or set up differently.", `In Polar, Settings, Webhooks: on, raw, version ${VERSION}, with customer.state_changed.`);
  const secret = `In Polar, Settings, Webhooks, copy the secret of ${url} to POLAR_WEBHOOK_SECRET in Vercel, then redeploy.`;
  if (typeof hook.secret !== "string" || !hook.secret || /\*|…|\.\.\./.test(hook.secret)) return { id, label, state: "unknown", says: "Real money. The token, both plans and their prices are right. Whether POLAR_WEBHOOK_SECRET is the right one couldn’t be seen.", fix: `${secret} Then buy Premium once yourself.` };
  if (hook.secret !== c.secret) return bad("POLAR_WEBHOOK_SECRET isn’t the one Polar uses, so the site ignores its messages about renewals and cancellations.", secret);
  return { id, label, state: "ok", says: "Real money. The token, both plans and their prices are right, and Polar reports to this site.", fix: "Check in Polar that the account is approved to take payments, then buy Premium once yourself." };
}

/* ---------- all of it ---------- */

/** Everything the server can tell about being ready to launch. `site` is the address being checked, with no slash at the end. */
export async function launchReport(site: string, open: () => Promise<Database> = openDatabase): Promise<LaunchReport> {
  const db = await open(), query = "query" in db ? db.query : null;
  try {
    const saved = query ? await query(`select "key", "value" from "appSetting"`).then((rows) => Object.fromEntries(rows.map((r) => [String(r.key), r.value])), () => ({})) : {};
    const config = resolveSettings(saved, process.env), log = await lately(query);
    const tables = query ? await database(query).catch(() => [noDatabase("timeout")]) : [noDatabase("code" in db ? db.code : "timeout")];
    const people = await admins(query, config.values.extraAdmins);
    const keys = { gemini: !!(env("GEMINI_API_KEY") || env("GOOGLE_API_KEY")), claude: !!env("ANTHROPIC_API_KEY") };
    const recipients = env("ALERT_EMAILS")?.split(",").filter((s) => s.trim()).length ?? new Set([...ownerEmails(), ...config.values.extraAdmins]).size;
    const [listening, partner, mail, money, sounds] = await Promise.all([gemini(log), claude(keys.gemini, log), email(), payments(site), azure()]);
    return {
      version: { commit: env("VERCEL_GIT_COMMIT_SHA")?.slice(0, 9) ?? null, env: env("VERCEL_ENV") ?? null },
      items: [secret(), address(site), ...tables, people, google(site), listening, partner, ...spending(config, keys, log !== null), freeTalk(config.values), mail, money, reminders(), sounds, alerts(recipients), ...tidy()],
    };
  } finally {
    if ("close" in db) await db.close();
  }
}
