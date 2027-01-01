"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button, buttonClasses } from "@/components/ui/Button";
import { openPortal, refreshBilling, useBilling } from "@/lib/billingClient";
import { planLine } from "@/lib/planText";
import { Row } from "./shared";

/** The learner's plan, and the way to change or cancel it. Paying is done at Polar, so managing it is too. */
export function PlanRow({ userId }: { userId: string }) {
  const billing = useBilling();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(false);
  const paid = billing !== null && billing.plan !== null;

  // Back from Polar's page, or from another tab: something may have changed there.
  useEffect(() => {
    if (!paid || !billing.ready) return;
    const back = (e: PageTransitionEvent) => { if (e.persisted) { setBusy(false); void refreshBilling(userId); } };
    window.addEventListener("pageshow", back);
    return () => window.removeEventListener("pageshow", back);
  }, [paid, billing, userId]);

  const manage = async () => {
    setBusy(true);
    setProblem(false);
    await openPortal();
    setBusy(false);
    setProblem(true);
  };
  const hint = billing ? planLine(billing) : undefined;
  return (
    <Row label="Plan" hint={problem ? "That page didn’t open. Check your connection and try again." : hint}>
      <span className="flex flex-wrap items-center gap-3">
        <span className={billing?.premium ? "inline-flex items-center gap-1 rounded-full bg-warning-soft px-3 py-1 font-bold text-warning" : "text-lg text-ink-muted"}>{!billing ? "…" : billing.premium ? "★ Premium" : "Free"}</span>
        {billing && !billing.premium && <Link href="/paywall" className={buttonClasses("primary", "lg")}>{billing.status === "ended" ? "Get Premium again" : "See Premium"}</Link>}
        {paid && billing.ready && <Button variant="secondary" size="lg" disabled={busy} onClick={() => void manage()}>{busy ? "Opening…" : billing.status === "ended" ? "Payments and receipts" : "Manage or cancel"}</Button>}
      </span>
    </Row>
  );
}
