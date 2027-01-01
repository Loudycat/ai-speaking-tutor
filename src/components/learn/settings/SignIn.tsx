"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { authClient } from "@/lib/auth-client";
import { Row, field } from "./shared";

const OFFLINE = "That didn’t work. Check your connection and try again.";

/** Couldn't ask how they sign in: offer the form, and the server answers. */
const UNKNOWN = ["credential"];

/** The learner's name: friends and the tutor see the first word of it. */
export function NameRow({ name }: { name: string }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const clean = typed.trim().replace(/\s+/g, " ");

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!clean) { setProblem("Type a name first."); return; }
    if (clean === name) { setOpen(false); return; }
    setBusy(true);
    setProblem(null);
    const res = await authClient.updateUser({ name: clean }).catch(() => null);
    setBusy(false);
    if (!res || res.error) setProblem(OFFLINE); else setOpen(false);
  };

  if (!open) {
    return (
      <Row label="Name" hint={name}>
        <Button variant="secondary" size="lg" aria-label="Change your name" onClick={() => { setTyped(name); setProblem(null); setOpen(true); }}>Change</Button>
      </Row>
    );
  }
  return (
    <Row label="Name" hint="What friends and your tutor call you" stack>
      <form onSubmit={save} className="grid w-full max-w-md gap-3">
        <input autoFocus aria-label="Your name" autoComplete="given-name" maxLength={40} value={typed} onChange={(e) => setTyped(e.target.value)} className={field} />
        {problem && <p role="alert" className="text-warning">{problem}</p>}
        <span className="flex gap-2">
          <Button type="submit" size="lg" disabled={busy}>{busy ? "Saving…" : "Save name"}</Button>
          <Button type="button" variant="ghost" size="lg" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button>
        </span>
      </form>
    </Row>
  );
}

/** Change the address. It only changes once the link we send to the new one is used. */
export function EmailRow({ email }: { email: string }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const to = typed.trim();
    if (to.toLowerCase() === email.toLowerCase()) { setProblem("That’s already your email."); return; }
    setBusy(true);
    setProblem(null);
    const res = await authClient.changeEmail({ newEmail: to }).catch(() => null);
    setBusy(false);
    if (!res || res.error) setProblem(res?.error?.status === 429 ? "Too many tries. Wait a few minutes, then try again." : OFFLINE);
    else { setSentTo(to); setOpen(false); }
  };

  if (!open) {
    return (
      <Row label="Email" live hint={sentTo ? `${email} for now. Open the link we sent to ${sentTo} to change it. Nothing there? Check the spam folder. An address that already has an account gets no link.` : email}>
        <Button variant="secondary" size="lg" aria-label="Change your email" onClick={() => { setTyped(""); setProblem(null); setOpen(true); }}>Change</Button>
      </Row>
    );
  }
  return (
    <Row label="Email" hint={`Now ${email}. We’ll send a link to the new address, and it changes when you open it.`} stack>
      <form onSubmit={save} className="grid w-full max-w-md gap-3">
        <label className="grid gap-1.5"><span className="font-bold">New email</span><input autoFocus required type="email" autoComplete="email" value={typed} onChange={(e) => setTyped(e.target.value)} className={field} /></label>
        {problem && <p role="alert" className="text-warning">{problem}</p>}
        <span className="flex gap-2">
          <Button type="submit" size="lg" disabled={busy}>{busy ? "Sending…" : "Send the link"}</Button>
          <Button type="button" variant="ghost" size="lg" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button>
        </span>
      </form>
    </Row>
  );
}

/** Change the password. Someone who only ever used Google has none here, so they are told how they sign in instead. */
export function PasswordRow({ email, canReset }: { email: string; canReset: boolean }) {
  const [ways, setWays] = useState<string[] | null>(null);
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState("");
  const [next, setNext] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let gone = false;
    void authClient.listAccounts().then((r) => { if (!gone) setWays(r.data ? r.data.map((a) => a.providerId) : UNKNOWN); }, () => { if (!gone) setWays(UNKNOWN); });
    return () => { gone = true; };
  }, []);

  const close = () => { setOpen(false); setNow(""); setNext(""); setShow(false); setProblem(null); };
  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setProblem(null);
    const res = await authClient.changePassword({ currentPassword: now, newPassword: next, revokeOtherSessions: true }).catch(() => null);
    setBusy(false);
    if (!res) setProblem(OFFLINE);
    else if (res.error) setProblem(res.error.code === "INVALID_PASSWORD" ? "That isn’t your current password." : res.error.status === 429 ? "Too many tries. Wait a minute, then try again." : (res.error.message ?? OFFLINE));
    else { close(); setDone(true); }
  };

  if (ways && !ways.includes("credential")) return <Row label="Sign-in" hint="You sign in with Google, so there’s no password to look after here." />;
  if (!open) {
    return (
      <Row label="Password" hint={done ? "Changed. Your other devices were logged out." : undefined}>
        <Button variant="secondary" size="lg" disabled={!ways} aria-label="Change your password" onClick={() => { setDone(false); setOpen(true); }}>Change</Button>
      </Row>
    );
  }
  const type = show ? "text" : "password";
  return (
    <Row label="Password" hint="Saving logs out your other devices." stack>
      <form onSubmit={save} className="grid w-full max-w-md gap-3">
        <input type="hidden" name="username" autoComplete="username" value={email} readOnly />
        <label className="grid gap-1.5"><span className="font-bold">Current password</span><input autoFocus required type={type} autoComplete="current-password" value={now} onChange={(e) => setNow(e.target.value)} className={field} />{canReset && <Link href="/forgot-password" className="inline-flex min-h-11 w-fit items-center font-bold text-accent-ink">Forgot it?</Link>}</label>
        <label className="grid gap-1.5"><span className="font-bold">New password</span><input required minLength={8} maxLength={128} type={type} autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} className={field} /><span className="text-ink-muted">At least 8 characters.</span></label>
        <label className="flex min-h-11 items-center gap-2.5"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} className="size-5 accent-[var(--color-primary)]" /> Show passwords</label>
        {problem && <p role="alert" className="text-warning">{problem}</p>}
        <span className="flex gap-2">
          <Button type="submit" size="lg" disabled={busy}>{busy ? "Saving…" : "Save password"}</Button>
          <Button type="button" variant="ghost" size="lg" disabled={busy} onClick={close}>Cancel</Button>
        </span>
      </form>
    </Row>
  );
}
