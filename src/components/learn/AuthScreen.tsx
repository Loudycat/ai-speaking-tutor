"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/Button";
import { authClient } from "@/lib/auth-client";
import { cx } from "@/lib/cx";
import { safeNext } from "@/lib/nextPath";
import { AuthCard, field, formError } from "./AuthCard";
import { PasswordInput } from "./PasswordInput";

/** Where to go after signing in: the ?next= path, if it's one of ours. */
const nextPath = () => safeNext(new URLSearchParams(window.location.search).get("next"), window.location.origin);
/** This address's ?next=, to pass on to another page. Leaves out an old ?error=. */
function nextQuery() {
  const n = new URLSearchParams(window.location.search).get("next");
  return n ? `?next=${encodeURIComponent(n)}` : "";
}

/** Google sends people back here with ?error= when it didn't work. */
const googleErrorCode = () => new URLSearchParams(window.location.search).get("error");
const never = () => () => {};
function googleProblem(code: string): Problem {
  if (code === "account_not_linked") return { text: "This email already has a password. Sign in with that instead.", at: "form" };
  if (code === "access_denied") return { text: "Google sign-in was canceled. Try again, or use your email.", at: "form" };
  return { text: GOOGLE_FAILED, at: "form" };
}

/** The Google "G", in Google's own colours (their sign-in button rules ask for this mark unchanged). */
function GoogleG() {
  return (
    <svg aria-hidden="true" viewBox="0 0 48 48" className="size-6 shrink-0">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

type Problem = { text: string; at: "both" | "name" | "email" | "password" | "form" };
const GOOGLE_FAILED = "Google sign-in didn’t work. Try again, or use your email.";
const UNREACHABLE: Problem = { text: "We couldn’t reach Loudycat. Check your connection and try again.", at: "form" };

/** Which boxes to mark for an error from Better Auth. "form" is for problems that aren't about what was typed. */
function problemFrom(error: { code?: string; message?: string }, up: boolean): Problem {
  const code = error.code ?? "";
  if (code === "INVALID_EMAIL_OR_PASSWORD") return { text: "Wrong email or password.", at: "both" };
  if (code.startsWith("USER_ALREADY_EXISTS")) return { text: "This email already has an account. Sign in instead.", at: "email" };
  if (code === "INVALID_EMAIL") return { text: "Check your email address.", at: "email" };
  if (code.startsWith("PASSWORD_TOO_")) return { text: error.message ?? "Choose another password.", at: "password" };
  return { text: error.message ?? (up ? "We couldn’t create your account. Try again." : "We couldn’t sign you in. Try again."), at: "form" };
}

/** Sign up or sign in with email and password, or with Google. A guest's progress is kept and moves to the account. */
export function AuthScreen({ mode, google = false }: { mode: "sign-up" | "sign-in"; google?: boolean }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [problem, setProblem] = useState<Problem | null>(null);
  const [touched, setTouched] = useState(false); // once they type or try again, what Google said is old news
  const code = useSyncExternalStore(never, googleErrorCode, () => null);
  const error = problem ?? (code && !touched ? googleProblem(code) : null);
  const setError = (p: Problem | null) => { setTouched(true); setProblem(p); };
  const [busy, setBusy] = useState(false);
  const up = mode === "sign-up";
  const nameWrong = error?.at === "name";
  const emailWrong = error?.at === "email" || error?.at === "both";
  const passwordWrong = error?.at === "password" || error?.at === "both";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (up && !name.trim()) {
      setError({ text: "Enter your first name.", at: "name" });
      return;
    }
    setError(null);
    setBusy(true);
    // With no connection the auth client throws instead of answering.
    const res = await (up
      ? authClient.signUp.email({ name: name.trim(), email: email.trim(), password })
      : authClient.signIn.email({ email: email.trim(), password })).catch(() => null);
    setBusy(false);
    if (!res) {
      setError(UNREACHABLE);
      return;
    }
    if (res.error) {
      setError(problemFrom(res.error, up));
      return;
    }
    router.push(nextPath());
  };

  // Google leaves the page and comes back to callbackURL; same account either way, so one button serves sign-up and sign-in.
  const withGoogle = async () => {
    setError(null);
    setBusy(true);
    const res = await authClient.signIn.social({ provider: "google", callbackURL: nextPath(), errorCallbackURL: window.location.pathname + nextQuery() }).catch(() => null);
    if (!res || res.error) {
      setBusy(false);
      setError(res ? { text: res.error?.message ?? GOOGLE_FAILED, at: "form" } : UNREACHABLE);
    }
  };

  const other = up ? "/sign-in" : "/sign-up";
  return (
    <AuthCard title={up ? "Create your free account" : "Welcome back"} note={up ? "Your streak, phrases and place in the course are saved to it." : "Sign in to carry on where you left off."}>
        {google && (
          <>
            <button type="button" onClick={withGoogle} disabled={busy} className="mt-6 flex h-14 compact:mt-3 compact:h-12 w-full items-center justify-center gap-3 rounded-2xl border-2 border-line bg-surface text-lg font-bold shadow-[3px_3px_0_var(--color-line)] transition-[translate,box-shadow] enabled:hover:translate-x-[1.5px] enabled:hover:translate-y-[1.5px] enabled:hover:shadow-[1.5px_1.5px_0_var(--color-line)] enabled:active:translate-x-[3px] enabled:active:translate-y-[3px] enabled:active:shadow-none disabled:opacity-60">
              <GoogleG /> Continue with Google
            </button>
            <p aria-hidden="true" className="mt-5 flex items-center gap-3 compact:mt-3 text-sm text-ink-muted before:h-0.5 before:flex-1 before:bg-line after:h-0.5 after:flex-1 after:bg-line">or with email</p>
          </>
        )}
        <form onSubmit={submit} className={cx("grid gap-3 compact:gap-2", google ? "mt-4 compact:mt-1" : "mt-6 compact:mt-3")}>
          {up && (
            <label className="grid gap-1.5">
              <span className="text-sm font-bold">Your first name</span>
              <input required autoComplete="given-name" value={name} onChange={(e) => { setName(e.target.value); setError(null); }} aria-invalid={nameWrong} aria-describedby={nameWrong ? "auth-error" : undefined} className={field(nameWrong)} />
              {nameWrong && <span id="auth-error" role="alert" className={formError}>{error?.text}</span>}
            </label>
          )}
          <label className="grid gap-1.5">
            <span className="text-sm font-bold">Email</span>
            <input required type="email" autoComplete="email" value={email} onChange={(e) => { setEmail(e.target.value); setError(null); }} aria-invalid={emailWrong} aria-describedby={emailWrong ? "auth-error" : undefined} className={field(emailWrong)} />
            {error?.at === "email" && <span id="auth-error" role="alert" className={formError}>{error.text}</span>}
          </label>
          <div className="grid gap-1.5">
            <label htmlFor="password" className="text-sm font-bold">Password</label>
            <PasswordInput id="password" required minLength={8} autoComplete={up ? "new-password" : "current-password"} value={password} onChange={(e) => { setPassword(e.target.value); setError(null); }} wrong={passwordWrong} aria-describedby={passwordWrong ? "auth-error" : undefined} />
            <span className="flex items-center justify-between gap-3">
              {error && passwordWrong ? <span id="auth-error" role="alert" className={formError}>{error.text}</span> : up && <span className="text-sm text-ink-muted">At least 8 characters.</span>}
              {!up && <Link href="/forgot-password" className="ml-auto shrink-0 font-bold text-accent-ink underline-offset-4 hover:underline">Forgot password?</Link>}
            </span>
          </div>
          {error?.at === "form" && <p role="alert" className={formError}>{error.text}</p>}
          <Button type="submit" size="xl" fullWidth disabled={busy} className="mt-2 compact:mt-1">{busy ? "One moment…" : up ? "Create account" : "Sign in"}</Button>
        </form>
        <p className="mt-5 text-center text-ink-muted compact:mt-3">
          {up ? "Already have an account? " : "New here? "}
          <Link href={other} className="font-bold text-accent-ink" onClick={(e) => { e.preventDefault(); router.push(other + nextQuery()); }}>{up ? "Sign in" : "Create one"}</Link>
        </p>
        {up && (
          <p className="mt-3 text-center text-sm text-ink-muted compact:mt-1">
            By creating an account you agree to the <Link href="/terms" className="underline hover:text-ink">terms</Link> and <Link href="/privacy" className="underline hover:text-ink">privacy policy</Link>.
          </p>
        )}
    </AuthCard>
  );
}
