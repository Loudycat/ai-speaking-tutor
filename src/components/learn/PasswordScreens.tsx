"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, buttonClasses } from "@/components/ui/Button";
import { authClient } from "@/lib/auth-client";
import { cx } from "@/lib/cx";
import type { Delivery } from "@/lib/email";
import { AuthCard, field, formError } from "./AuthCard";
import { PasswordInput } from "./PasswordInput";

const back = <p className="mt-5 text-center"><Link href="/sign-in" className="font-bold text-accent-ink">Back to sign in</Link></p>;

/** Asks for an email address and sends a reset link to it. */
export function ForgotPasswordScreen({ delivery }: { delivery: Delivery }) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const res = await authClient.requestPasswordReset({ email: email.trim(), redirectTo: "/reset-password" }).catch(() => null);
    setBusy(false);
    if (!res || res.error) {
      setError(res?.error?.status === 429 ? "Too many tries. Wait a minute, then try again." : "We couldn’t send the link. Check your connection and try again.");
      return;
    }
    setSent(true);
  };

  if (delivery === "off") return <AuthCard title="Forgot your password?" note="Password reset by email isn’t available yet.">{back}</AuthCard>;
  // The same answer whether or not the address has an account, so nobody can use this page to find out.
  if (sent) return (
    <AuthCard title="Check your email" note={<>If <strong className="text-ink">{email.trim()}</strong> has a Loudycat account, we’ve sent it a link to choose a new password. The link works for one hour.</>}>
      {delivery === "terminal" && <p className="mt-4 rounded-xl bg-warning-soft px-4 py-2.5 text-warning">Development: no email is sent. The link is in the dev server’s terminal.</p>}
      {back}
    </AuthCard>
  );
  return (
    <AuthCard title="Forgot your password?" note="Enter your email and we’ll send you a link to choose a new one.">
      <form onSubmit={submit} className="mt-6 grid gap-3">
        <label className="grid gap-1.5">
          <span className="text-sm font-bold">Email</span>
          <input required type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={field()} />
        </label>
        {error && <p role="alert" className={formError}>{error}</p>}
        <Button type="submit" size="xl" fullWidth disabled={busy} className="mt-2">{busy ? "One moment…" : "Send the link"}</Button>
      </form>
      {back}
    </AuthCard>
  );
}

/** Chooses a new password, from the link in the email. */
export function ResetPasswordScreen({ token }: { token: string | null }) {
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [wrong, setWrong] = useState<"password" | "again" | null>(null); // the box to mark, when what was typed is the problem
  const [state, setState] = useState<"form" | "done" | "expired">(token ? "form" : "expired");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    if (password !== again) {
      setWrong("again");
      setError("The passwords don’t match.");
      return;
    }
    setError(null);
    setWrong(null);
    setBusy(true);
    const res = await authClient.resetPassword({ newPassword: password, token }).catch(() => null);
    setBusy(false);
    if (res && !res.error) setState("done");
    else if (res?.error?.code === "INVALID_TOKEN") setState("expired");
    else {
      setWrong(res?.error?.code?.startsWith("PASSWORD_TOO_") ? "password" : null);
      setError(res?.error?.message ?? "We couldn’t save your password. Check your connection and try again.");
    }
  };

  if (state === "expired") return (
    <AuthCard title="This link doesn’t work" note="It has expired or was already used. Ask for a new one.">
      <Link href="/forgot-password" className={cx(buttonClasses("primary", "xl", true), "mt-6")}>Get a new link</Link>
      {back}
    </AuthCard>
  );
  if (state === "done") return (
    <AuthCard title="Password changed" note="Sign in with your new password. You’ve been signed out on your other devices.">
      <Link href="/sign-in" className={cx(buttonClasses("primary", "xl", true), "mt-6")}>Sign in</Link>
    </AuthCard>
  );
  return (
    <AuthCard title="Choose a new password" note="You’ll use it the next time you sign in.">
      <form onSubmit={submit} className="mt-6 grid gap-3">
        <div className="grid gap-1.5">
          <label htmlFor="new-password" className="text-sm font-bold">New password</label>
          <PasswordInput id="new-password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => { setPassword(e.target.value); setError(null); setWrong(null); }} wrong={wrong === "password"} aria-describedby={wrong === "password" ? "password-error" : undefined} />
          {wrong === "password" ? <span id="password-error" role="alert" className={formError}>{error}</span> : <span className="text-sm text-ink-muted">At least 8 characters.</span>}
        </div>
        <div className="grid gap-1.5">
          <label htmlFor="confirm-password" className="text-sm font-bold">Confirm new password</label>
          <PasswordInput id="confirm-password" required autoComplete="new-password" value={again} onChange={(e) => { setAgain(e.target.value); setError(null); setWrong(null); }} wrong={wrong === "again"} aria-describedby={wrong === "again" ? "again-error" : undefined} />
          {wrong === "again" && <span id="again-error" role="alert" className={formError}>{error}</span>}
        </div>
        {error && !wrong && <p role="alert" className={formError}>{error}</p>}
        <Button type="submit" size="xl" fullWidth disabled={busy} className="mt-2">{busy ? "One moment…" : "Save password"}</Button>
      </form>
    </AuthCard>
  );
}
