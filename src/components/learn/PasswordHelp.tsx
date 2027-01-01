"use client";

import Link from "next/link";
import { useState, useSyncExternalStore, type FormEvent } from "react";
import { Button, buttonClasses } from "@/components/ui/Button";
import { authClient } from "@/lib/auth-client";
import { cx } from "@/lib/cx";
import { AuthCard, AuthError, authField } from "./AuthCard";

/* The pages around a forgotten password and a changed email. The links in the emails (src/lib/emails.ts) open the last two. */

const OFFLINE = "That didn’t work. Check your connection and try again.";
const BUSY = "Too many tries. Wait a few minutes, then try again.";

const noop = () => () => {};
/** The secret after "#" in the address: null until the browser has it, "" when there is none. */
const useToken = () => useSyncExternalStore(noop, () => new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "", () => null);

/** Asks for a link. The answer is the same whether or not the address has an account, so nobody can find out who learns here. */
export function ForgotScreen({ ready }: { ready: boolean }) {
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const to = email.trim();
    const res = await authClient.requestPasswordReset({ email: to }).catch(() => null);
    setBusy(false);
    if (!res || res.error) setError(res?.error?.status === 429 ? BUSY : OFFLINE); else setSentTo(to);
  };

  if (!ready) {
    return (
      <AuthCard title="Forgot your password?" note="We can’t send reset emails yet. If you’re still signed in on another device, you can keep learning there.">
        <Link href="/sign-in" className={cx(buttonClasses("primary", "xl", true), "mt-6")}>Back to sign in</Link>
      </AuthCard>
    );
  }
  if (sentTo) {
    return (
      <AuthCard title="Check your email" note={<>If <strong className="break-words text-ink">{sentTo}</strong> has an account, a link is on its way. It works for one hour.</>}>
        <p className="mt-4 text-center text-ink-muted">Nothing after a few minutes? Look in your spam folder, or check the address.</p>
        <div className="mt-6 grid gap-2">
          <Link href="/sign-in" className={buttonClasses("primary", "xl", true)}>Back to sign in</Link>
          <Button variant="ghost" size="lg" fullWidth onClick={() => setSentTo(null)}>Try another address</Button>
        </div>
      </AuthCard>
    );
  }
  return (
    <AuthCard title="Forgot your password?" note="Type your email and we’ll send you a link to choose a new one.">
      <form onSubmit={submit} className="mt-6 grid gap-3">
        <label className="grid gap-1.5">
          <span className="text-sm font-bold">Email</span>
          <input required autoFocus type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={authField} />
        </label>
        {error && <AuthError>{error}</AuthError>}
        <Button type="submit" size="xl" fullWidth disabled={busy} className="mt-2">{busy ? "One moment…" : "Send the link"}</Button>
      </form>
      <p className="mt-5 text-center"><Link href="/sign-in" className="inline-flex min-h-11 items-center font-bold text-accent-ink">Back to sign in</Link></p>
    </AuthCard>
  );
}

const oldLink = (again: { href: string; label: string }) => (
  <AuthCard title="This link has ended" note="Links work once, and for one hour. Ask for a new one.">
    <Link href={again.href} className={cx(buttonClasses("primary", "xl", true), "mt-6")}>{again.label}</Link>
  </AuthCard>
);

export function ResetScreen() {
  const token = useToken();
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [state, setState] = useState<"form" | "busy" | "done" | "ended">("form");
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setState("busy");
    setError(null);
    const res = await authClient.resetPassword({ newPassword: password, token: token ?? "" }).catch(() => null);
    if (res && !res.error) { setState("done"); return; }
    if (res?.error?.code === "INVALID_TOKEN") { setState("ended"); return; }
    setState("form");
    setError(!res ? OFFLINE : res.error?.status === 429 ? BUSY : (res.error?.message ?? OFFLINE));
  };

  if (state === "ended" || token === "") return oldLink({ href: "/forgot-password", label: "Get a new link" });
  if (state === "done") {
    return (
      <AuthCard title="Your password is new" note="We logged you out everywhere. Sign in with your new password.">
        <Link href="/sign-in" className={cx(buttonClasses("primary", "xl", true), "mt-6")}>Sign in</Link>
      </AuthCard>
    );
  }
  return (
    <AuthCard title="Choose a new password">
      <form onSubmit={submit} className="mt-6 grid gap-3">
        <label className="grid gap-1.5">
          <span className="text-sm font-bold">New password</span>
          <input required autoFocus type={show ? "text" : "password"} minLength={8} maxLength={128} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={authField} />
          <span className="text-sm text-ink-muted">At least 8 characters.</span>
        </label>
        <label className="flex min-h-11 items-center gap-2.5"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} className="size-5 accent-[var(--color-primary)]" /> Show password</label>
        {error && <AuthError>{error}</AuthError>}
        <Button type="submit" size="xl" fullWidth disabled={state === "busy" || !token}>{state === "busy" ? "Saving…" : "Save password"}</Button>
      </form>
    </AuthCard>
  );
}

/** The new address in the link, to show what will change. The server checks the link itself. */
function addressIn(token: string): string | null {
  try { return (JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))) as { updateTo?: string }).updateTo ?? null; } catch { return null; }
}

/** A button, and not the link itself, does the change: mail programs open links on their own to check them. */
export function ConfirmEmailScreen() {
  const token = useToken();
  const [state, setState] = useState<"ask" | "busy" | "done" | "ended">("ask");
  const [error, setError] = useState<string | null>(null);
  const address = token ? addressIn(token) : null;

  const confirm = async () => {
    setState("busy");
    setError(null);
    const res = await authClient.verifyEmail({ query: { token: token ?? "" } }).catch(() => null);
    if (res && !res.error) { setState("done"); return; }
    if (res?.error?.code === "INVALID_USER") { setState("ask"); setError("This browser is signed in to another account. Log out there first, then open the link again."); return; }
    if (res?.error && res.error.status < 429) { setState("ended"); return; }
    setState("ask");
    setError(res?.error?.status === 429 ? BUSY : OFFLINE);
  };

  if (token === "" || state === "ended") return oldLink({ href: "/settings/account", label: "Open your account" });
  if (state === "done") {
    return (
      <AuthCard title="Your email is changed" note={<>From now on, sign in with <strong className="break-words text-ink">{address}</strong>.</>}>
        {/* A full page load, so the account on screen is read again. */}
        <a href="/settings/account" className={cx(buttonClasses("primary", "xl", true), "mt-6")}>Open your account</a>
      </AuthCard>
    );
  }
  return (
    <AuthCard title="Use this email?" note={address ? <><strong className="break-words text-ink">{address}</strong> becomes the email you sign in with.</> : undefined}>
      <div className="mt-6 grid gap-3">
        {error && <AuthError>{error}</AuthError>}
        <Button size="xl" fullWidth disabled={state === "busy" || !token} onClick={() => void confirm()}>{state === "busy" ? "One moment…" : "Yes, use this email"}</Button>
      </div>
    </AuthCard>
  );
}
