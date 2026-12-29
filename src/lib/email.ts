/*
 * Emails to learners, sent with Resend. Until RESEND_API_KEY is set, nothing is
 * sent: development prints the email in the terminal, and production says that
 * password reset isn't available yet.
 */

export type Delivery = "email" | "terminal" | "off";

export const delivery: Delivery = process.env.RESEND_API_KEY ? "email" : process.env.NODE_ENV === "production" ? "off" : "terminal";

/** Send a plain-text email. Failures are logged, not thrown, so that a reply never gives away whether an address has an account. */
async function sendEmail(to: string, subject: string, text: string) {
  if (delivery === "terminal") {
    console.log(`\n[email not sent: no RESEND_API_KEY]\n${subject}\n${text}\n`);
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.EMAIL_FROM || "Loudycat <onboarding@resend.dev>", to: [to], subject, text }),
  }).catch(() => null);
  if (!res?.ok) console.error(`Email "${subject}" wasn’t sent: ${res ? `Resend answered ${res.status}` : "couldn’t reach Resend"}`);
}

export const sendPasswordReset = (to: string, url: string) =>
  sendEmail(to, "Reset your Loudycat password", `Someone asked to reset the password for your Loudycat account.\n\nChoose a new password here. The link works for one hour:\n${url}\n\nIf this wasn’t you, ignore this email. Your password stays the same.`);
