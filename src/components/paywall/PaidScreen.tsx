"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Stage, StagePage, StageTitle } from "@/components/learn/ui";
import { Button, buttonClasses } from "@/components/ui/Button";
import { useAccount } from "@/lib/account";
import { refreshBilling, useBilling } from "@/lib/billingClient";
import { planLine } from "@/lib/planText";

/** A payment is usually known at once. Ask this often before saying it takes longer. */
const TRIES = 8, WAIT_MS = 2000;

/** Where Polar sends people after the checkout. Being here proves nothing: Premium opens once Polar itself says so. */
export function PaidScreen() {
  const { user, pending } = useAccount();
  const id = user?.id ?? null;
  const billing = useBilling();
  const [slow, setSlow] = useState(false);
  const [round, setRound] = useState(0);
  const premium = !!billing?.premium;

  useEffect(() => {
    if (!id || premium) return;
    let live = true, timer: ReturnType<typeof setTimeout> | undefined;
    const ask = async (n: number) => {
      const now = await refreshBilling(id);
      if (!live || now?.premium) return;
      if (n >= TRIES) { setSlow(true); return; }
      timer = setTimeout(() => void ask(n + 1), WAIT_MS);
    };
    void ask(1);
    return () => { live = false; clearTimeout(timer); };
  }, [id, premium, round]);

  const signedOut = !pending && !id;
  return (
    <StagePage current="talk" stage={<Stage art={premium ? "momo-trophy" : slow || signedOut ? "maya-think" : "maya-listen"}><StageTitle title={premium ? "You have Premium" : "Your Premium"} note={premium ? "Thank you. It helps us make more lessons." : undefined} /></Stage>}>
      <div aria-live="polite">
        {premium ? (
          <>
            <h2 className={heading}>Free talk is open</h2>
            <p className={lead}>Talk with Maya about anything, in any of the 6 role-plays, with a recap after each one.</p>
            <p className="mt-5 rounded-[20px] bg-surface-2 px-5 py-4">{planLine(billing)} You can change or cancel it in <Link href="/settings/account" className="font-bold text-primary underline underline-offset-4">Settings</Link>.</p>
            <Link href="/free-talk" className={`${buttonClasses("primary", "xl")} mt-6`}>Talk with Maya</Link>
          </>
        ) : signedOut ? (
          <>
            <h2 className={heading}>Sign in to see your plan</h2>
            <p className={lead}>Use the account you started the checkout with.</p>
            <Link href="/sign-in?next=/paywall/done" className={`${buttonClasses("primary", "xl")} mt-6`}>Sign in</Link>
          </>
        ) : slow ? (
          <>
            <h2 className={heading}>This takes longer than usual</h2>
            <p className={lead}>We can’t see your subscription yet. If you finished the checkout, you don’t need to pay again: Premium opens by itself as soon as it’s confirmed.</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button size="xl" onClick={() => { setSlow(false); setRound(round + 1); }}>Check again</Button>
              <Link href="/course" className={buttonClasses("secondary", "xl")}>Back to my lessons</Link>
            </div>
          </>
        ) : (
          <>
            <h2 className={heading}>Opening Premium…</h2>
            <p className={lead}>We’re waiting for Polar to confirm it. This takes a few seconds.</p>
          </>
        )}
      </div>
    </StagePage>
  );
}

const heading = "font-display text-4xl text-balance lg:text-5xl";
const lead = "mt-2 text-lg text-pretty text-ink-muted";
