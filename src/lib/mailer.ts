/*
 * Sending email, through Resend (https://resend.com). Only the server uses it. Learners' email is on once RESEND_API_KEY,
 * EMAIL_FROM and BETTER_AUTH_URL are set (README, "Email"); until then the app doesn't offer what needs it.
 */

export type Mail = { to: string | string[]; subject: string; text: string; html?: string };

const env = (k: string) => process.env[k]?.trim() || undefined;

/** Who learners' email comes from, and the site its links open. The address is never taken from the request: that could be forged. */
export function emailConfig() {
  const from = env("EMAIL_FROM"), site = env("BETTER_AUTH_URL");
  if (!env("RESEND_API_KEY") || !from || !site || !URL.canParse(site)) return null;
  return { from, origin: new URL(site).origin };
}
export const emailReady = () => emailConfig() !== null;

/** Hands one email to Resend, or throws. Neither the address nor the content goes in the error: errors are logged. */
export async function sendMail(from: string, mail: Mail) {
  const key = env("RESEND_API_KEY");
  if (!key) throw new Error("email isn’t set up");
  const res = await fetch(`${env("RESEND_API_URL") ?? "https://api.resend.com"}/emails`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, ...mail }),
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Resend answered ${res.status} to “${mail.subject}”`);
}
