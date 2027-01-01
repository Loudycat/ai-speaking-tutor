import { APP_NAME } from "@/lib/site";
import type { Mail } from "@/lib/mailer";

/*
 * The words of the emails learners get. Plain on purpose: no pictures or tracking, and never the learner's name, since
 * anyone can sign up with someone else's address and any text as the name.
 *
 * The secret in a link comes after "#": browsers don't send that part anywhere, so it stays out of logs and saved pages.
 */

type Words = Omit<Mail, "to">;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function letter(subject: string, before: string[], button: { label: string; href: string } | null, after: string[]): Words {
  const p = (s: string) => `<p style="margin:0 0 16px">${esc(s)}</p>`;
  return {
    subject,
    text: [...before, ...(button ? [`${button.label}:\n${button.href}`] : []), ...after, APP_NAME].join("\n\n"),
    html: `<!doctype html><html lang="en"><body style="margin:0;padding:32px 20px;background:#ffffff;color:#23193f;font:17px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif"><div style="max-width:480px;margin:0 auto"><p style="margin:0 0 24px;font-size:22px;font-weight:700;color:#4a24a6">${APP_NAME}</p><h1 style="margin:0 0 16px;font-size:24px;line-height:1.25">${esc(subject)}</h1>${before.map(p).join("")}${
      button ? `<p style="margin:24px 0"><a href="${esc(button.href)}" style="display:inline-block;padding:14px 24px;border-radius:16px;background:#6a3fd6;color:#ffffff;font-weight:700;text-decoration:none">${esc(button.label)}</a></p>` : ""
    }${after.map(p).join("")}</div></body></html>`,
  };
}

const link = (origin: string, page: string, token: string) => `${origin}${page}#token=${encodeURIComponent(token)}`;

export const resetEmail = (origin: string, token: string) =>
  letter("Choose a new password", ["You asked to reset your password. The button works once, for one hour."], { label: "Choose a new password", href: link(origin, "/reset-password", token) },
    ["If you didn’t ask for this, you can ignore it. Your password stays the same."]);

export const confirmNewEmail = (origin: string, token: string) =>
  letter("Confirm your new email", ["You asked to use this address for your account. The button works for one hour."], { label: "Confirm this email", href: link(origin, "/confirm-email", token) },
    ["If you didn’t ask for this, you can ignore it. Nothing changes."]);

/** To the old address, so nobody can move an account away unnoticed. */
export const emailChangeAsked = (origin: string, to: string) =>
  letter("Your email is about to change", [`Someone signed in to your account asked to change its email to ${to}. It changes once they confirm it from there.`],
    { label: "Open your account", href: `${origin}/settings/account` }, ["If this was you, there is nothing to do. If not, change your password now: that logs out every other device."]);

export const passwordChanged = (origin: string) =>
  letter("Your password was changed", ["Your account has a new password, and your other devices were logged out."], null,
    [`If this wasn’t you, take your account back here: ${origin}/forgot-password`]);
