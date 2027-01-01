import { randomUUID } from "node:crypto";
import { pool } from "@/lib/db";
import { confirmNewEmail, emailChangeAsked, passwordChanged, resetEmail } from "@/lib/emails";
import { emailConfig, sendMail, type Mail } from "@/lib/mailer";

/* The emails about signing in, sent when Better Auth says so (see auth.ts). */

const AN_HOUR = 5; // links one account can have sent in an hour

/** One more link for this account, or false when it has had enough for now, so nobody can flood an inbox with them. */
async function mayAsk(userId: string): Promise<boolean> {
  const about = `emailed:${userId}`;
  const { rows } = await pool.query<{ n: number }>(`select count(*)::int as n from "verification" where "identifier" = $1 and "expiresAt" > now()`, [about]);
  if (rows[0].n >= AN_HOUR) return false;
  await pool.query(`insert into "verification" ("id", "identifier", "value", "expiresAt", "createdAt", "updatedAt") values ($1, $2, $3, now() + interval '1 hour', now(), now())`, [randomUUID(), about, userId]);
  return true;
}

async function send(to: string, words: (origin: string) => Omit<Mail, "to">) {
  const c = emailConfig();
  if (c) await sendMail(c.from, { to, ...words(c.origin) });
}

export async function sendReset(user: { id: string; email: string }, token: string) {
  if (await mayAsk(user.id)) await send(user.email, (o) => resetEmail(o, token));
}

/** What Better Auth put in the token of a change of email: the address now, and the one asked for. */
export function changeIn(token: string): { from: string; to: string } | null {
  try {
    const p = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()) as { email?: unknown; updateTo?: unknown };
    return typeof p.email === "string" && typeof p.updateTo === "string" ? { from: p.email, to: p.updateTo } : null;
  } catch { return null; }
}

/** A link to the new address, and a word to the old one. Better Auth also calls this to verify an address as it is; we don't do that. */
export async function sendEmailChange(userId: string, token: string) {
  const change = changeIn(token);
  if (!change || !(await mayAsk(userId))) return;
  await send(change.to, (o) => confirmNewEmail(o, token));
  await send(change.from, (o) => emailChangeAsked(o, change.to));
}

export const sendPasswordChanged = (email: string) => send(email, passwordChanged);
