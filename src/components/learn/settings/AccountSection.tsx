"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, buttonClasses } from "@/components/ui/Button";
import { useAccount } from "@/lib/account";
import { authClient } from "@/lib/auth-client";
import { clearDevice } from "@/lib/progressStore";
import { clearLearner } from "@/lib/learnerSync";
import { EmailRow, NameRow, PasswordRow } from "./SignIn";
import { PlanRow } from "./PlanRow";
import { Row, Section } from "./shared";

/** Download or delete the signed-in learner's account (the server does both; see /api/account). */
function YourData({ email }: { email: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const match = typed.trim().toLowerCase() === email.toLowerCase();

  const remove = async () => {
    setBusy(true);
    setProblem(null);
    const res = await fetch("/api/account", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirm: typed }) }).catch(() => null);
    if (!res?.ok) {
      const b = (await res?.json().catch(() => ({}))) as { error?: string } | undefined;
      setProblem(b?.error ?? "Couldn’t reach Loudycat. Check your connection and try again.");
      setBusy(false);
      return;
    }
    clearDevice();
    clearLearner();
    await authClient.signOut().catch(() => {});
    router.push("/?deleted=1");
  };

  return (
    <>
      <Row label="Download my data" hint="Everything Loudycat stores about you, as a file you can keep">
        <a href="/api/account" download className={buttonClasses("secondary", "lg")}>Download</a>
      </Row>
      <Row label="Delete my account" hint="Removes your account, progress, friends and Premium for good. This can’t be undone." stack={open}>
        {!open ? <Button variant="secondary" size="lg" onClick={() => setOpen(true)}>Delete account…</Button> : (
          <div className="grid w-full max-w-md gap-2">
            <label htmlFor="confirm-delete" className="text-ink-muted">Type your email, <strong className="text-ink">{email}</strong>, to confirm</label>
            <input id="confirm-delete" type="email" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} className="h-12 rounded-2xl border border-control bg-surface px-4 text-lg outline-none focus:border-primary" />
            {problem && <p role="alert" className="text-warning">{problem}</p>}
            <span className="flex gap-2">
              <Button variant="ghost" size="lg" disabled={busy} onClick={() => { setOpen(false); setTyped(""); setProblem(null); }}>Cancel</Button>
              <Button variant="danger" size="lg" disabled={!match || busy} onClick={() => void remove()}>{busy ? "Deleting…" : "Delete forever"}</Button>
            </span>
          </div>
        )}
      </Row>
    </>
  );
}

/** For a phone that was lost, or a computer that isn't theirs. */
function OtherDevicesRow() {
  const [state, setState] = useState<"idle" | "busy" | "done" | "failed">("idle");
  const run = async () => {
    setState("busy");
    const res = await authClient.revokeOtherSessions().catch(() => null);
    setState(res && !res.error ? "done" : "failed");
  };
  return (
    <Row label="Other devices" hint={state === "failed" ? "That didn’t work. Check your connection and try again." : "Lost a phone, or used a shared computer? Log out everywhere except here."}>
      {state === "done" ? <span role="status" className="font-bold text-success">Logged out everywhere else</span>
        : <Button variant="secondary" size="lg" disabled={state === "busy"} onClick={() => void run()}>{state === "busy" ? "One moment…" : "Log out other devices"}</Button>}
    </Row>
  );
}

/** `canEmail`: the server can send the emails that changing the address and a forgotten password need. */
export function AccountSection({ canEmail }: { canEmail: boolean }) {
  const { user, signedIn, pending } = useAccount();
  const router = useRouter();
  return (
    <>
    <Section id="account" title="Account">
      {pending ? <p className="text-ink-muted">Loading…</p> : signedIn && user ? (
        <>
          <NameRow name={user.name} />
          <PlanRow userId={user.id} />
          {canEmail ? <EmailRow email={user.email} /> : <Row label="Email" hint="Used to sign in"><span className="text-lg break-all">{user.email}</span></Row>}
          <Row label="Log out" hint="On this device. Your progress stays saved in your account."><Button variant="secondary" size="lg" onClick={async () => { await authClient.signOut(); router.push("/"); }}>Log out</Button></Row>
        </>
      ) : (
        <Row label="You’re learning as a guest" hint="Create a free account to save your progress and use it on any device">
          <span className="flex flex-wrap gap-2">
            <Link href="/sign-up?next=/settings/account" className={buttonClasses("primary", "lg")}>Create account</Link>
            <Link href="/sign-in?next=/settings/account" className={buttonClasses("secondary", "lg")}>Sign in</Link>
          </span>
        </Row>
      )}
    </Section>
    {signedIn && user && (
      <>
        <Section id="security" title="Security"><PasswordRow email={user.email} canReset={canEmail} /><OtherDevicesRow /></Section>
        <Section id="data" title="Your data"><YourData email={user.email} /></Section>
      </>
    )}
    </>
  );
}
