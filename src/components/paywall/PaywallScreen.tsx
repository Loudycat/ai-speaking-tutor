"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Button, buttonClasses, ledge } from "@/components/ui/Button";
import { AppPage } from "@/components/learn/ui";
import { Icon } from "@/components/ui/Icon";
import { useLocale } from "@/hooks/useLocale";
import { useAccount } from "@/lib/account";
import { openCheckout, openPortal, useBilling, type Trouble } from "@/lib/billingClient";
import { isPlan, REMINDER_DAYS, TRIAL_DAYS, type Billing, type PlanId } from "@/lib/billingRules";
import { useNow } from "@/lib/clock";
import { cx } from "@/lib/cx";
import { format } from "@/lib/i18n/format";
import { prices } from "@/lib/mock/data";
import { planLine } from "@/lib/planText";

/**
 * An honest paywall: Free and Premium side by side. What stays free is said first, both
 * prices show the full amount billed, nothing is preselected towards the
 * bigger charge, and the cancel terms sit under the button at body size.
 * The button leads to Polar's checkout, with 7 free days for whoever hasn't had them. `open`: payments are set up.
 * /paywall?plan=yearly opens with that plan chosen.
 */
export function PaywallScreen({ open }: { open: boolean }) {
  return <Suspense fallback={<Plans open={open} />}><FromAddress open={open} /></Suspense>;
}

function FromAddress({ open }: { open: boolean }) {
  const asked = useSearchParams().get("plan");
  return <Plans open={open} asked={isPlan(asked) ? asked : undefined} />;
}

function Plans({ open, asked }: { open: boolean; asked?: PlanId }) {
  const { locale, t } = useLocale();
  const p = t.paywall;
  const router = useRouter();
  const { user, pending } = useAccount();
  const billing = useBilling();
  const [plan, setPlan] = useState<PlanId>(asked ?? "monthly");
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState<Trouble | null>(null);
  const now = useNow();
  const money = (n: number) => new Intl.NumberFormat(locale, { style: "currency", currency: prices.currency }).format(n);
  const monthly = prices.plans.find((x) => x.id === "monthly")!;
  const yearly = prices.plans.find((x) => x.id === "yearly")!;
  const plans = [
    { id: "monthly" as const, name: p.monthly, big: format(p.perMonth, { price: money(monthly.price) }), billed: format(p.billedMonthly, { price: money(monthly.price) }), cancel: p.cancelMonthly },
    {
      id: "yearly" as const,
      name: p.yearly,
      big: format(p.perMonth, { price: money(yearly.pricePerMonth ?? yearly.price / 12) }),
      billed: format(p.billedYearly, { price: money(yearly.price) }),
      cancel: p.cancelYearly,
      badge: format(p.save, { n: yearly.savingsPercent ?? 0 }),
    },
  ];
  const chosen = plans.find((x) => x.id === plan)!;
  const trial = open && billing?.canTry !== false, guest = !pending && !user;
  const dayIn = (days: number) => (now === null ? "…" : new Intl.DateTimeFormat(locale, { day: "numeric", month: "long" }).format(new Date(now + days * 86400000)));

  const start = async () => {
    if (!open) { setTrouble("not-ready"); return; }
    const signUp = () => router.push(`/sign-up?next=${encodeURIComponent(`/paywall?plan=${plan}`)}`);
    if (guest) { signUp(); return; }
    setBusy(true);
    setTrouble(null);
    const why = await openCheckout(plan, locale);
    if (why === "sign-in") signUp();
    else if (why === "already") router.push("/paywall/done");
    else setTrouble(why);
    setBusy(false);
  };

  if (billing?.premium) return <Have billing={billing} />;
  return (
    <AppPage current="talk" wide>
      <h1 className="font-display text-4xl leading-[1.08] text-balance lg:text-5xl">{p.title}</h1>
      <p className="mt-2 text-pretty lg:text-xl">{p.intro}</p>

      {/* Premium comes first on a phone, and sits to the right of Free on a computer. */}
      <div className="mt-7 grid gap-5 lg:grid-cols-5 short:lg:mt-5">
        <section aria-labelledby="premium-title" className="relative flex flex-col gap-5 overflow-hidden rounded-[24px] bg-[#6a3fd8] p-5 text-[#ffffff] shadow-[4px_4px_0_#4a24a6] sm:p-7 lg:col-span-3 short:lg:gap-4 short:lg:p-6" style={{ backgroundImage: "radial-gradient(circle at 92% 62%, #9a7bf0 0%, transparent 52%)" }}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="premium-title" className="font-display text-2xl">{p.premium}</h2>
            <fieldset className="min-w-0 max-sm:w-full">
              <legend className="sr-only">{p.plansLabel}</legend>
              <div className="flex rounded-[16px] bg-[#4a24a6] p-1">
                {plans.map((x) => (
                  <label key={x.id} className={cx("relative flex min-h-11 flex-1 cursor-pointer flex-wrap items-center justify-center gap-x-1.5 rounded-[12px] px-3.5 py-1 text-center leading-tight font-bold transition-colors duration-fast has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[#ffffff]", x.id === plan && "bg-[#ffffff] text-[#4a24a6]")}>
                    <input type="radio" name="plan" value={x.id} checked={x.id === plan} onChange={() => setPlan(x.id)} className="sr-only" />
                    <span>{x.name}</span>
                    {x.badge && <span className="text-[15px]">{x.badge}</span>}
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
          <div aria-live="polite">
            <p className="font-display text-4xl leading-none">{chosen.big}</p>
            <p className="mt-1.5">{trial ? format(p.trialThen, { n: TRIAL_DAYS, price: chosen.billed }) : chosen.billed}</p>
          </div>
          <div className="flex items-end justify-between gap-3">
            <Perks items={[p.premiumFree, p.premiumPractice, p.premiumScenarios, p.premiumReports]} />
            <Image src="/cast/momo-trophy.webp" alt="" width={512} height={512} unoptimized loading="eager" draggable={false} className="-mt-10 -mr-2 h-auto w-24 shrink-0 select-none sm:w-36" />
          </div>
          <button type="button" disabled={busy} onClick={() => void start()} className={cx("min-h-14 w-full rounded-[16px] bg-[#ffffff] px-5 py-2 text-[17px] font-bold text-[#4a24a6] [--ledge:#4a24a6] transition-[translate,box-shadow] duration-fast focus-visible:outline-[#ffffff] active:translate-x-[3px] active:translate-y-[3px] active:shadow-none disabled:opacity-70", ledge)}>{busy ? p.opening : trial ? format(p.trialCta, { n: TRIAL_DAYS }) : format(p.cta, { plan: chosen.name })}</button>
          <p>{open && guest && <>{p.accountFirst} </>}{trial ? format(p.trialNote, { date: dayIn(TRIAL_DAYS) }) : `${chosen.billed}.`} {chosen.cancel}{open && <> {p.seller}</>}</p>
          <p aria-live="polite" className={cx("font-bold", trouble ? "rounded-2xl bg-[#4a24a6] px-4 py-3" : "sr-only")}>{trouble ? (trouble === "not-ready" ? p.notOpen : p.failed) : ""}</p>
        </section>

        <section aria-labelledby="free-title" className="flex flex-col gap-5 rounded-[24px] border-2 border-line bg-surface p-5 shadow-[4px_4px_0_var(--color-line)] sm:p-7 lg:order-first lg:col-span-2 short:lg:p-6">
          <h2 id="free-title" className="font-display text-2xl">{p.free}</h2>
          <Perks items={[p.freeCourse, p.freePractice]} className="text-accent-ink" />
          <Link href="/course" className={cx(buttonClasses("secondary", "xl", true), "mt-auto")}>{p.notNow}</Link>
        </section>
      </div>

      {trial && (
        <section aria-labelledby="trial-title" className="mt-9">
          <h2 id="trial-title" className="font-display text-2xl">{p.trialTitle}</h2>
          <ol className="mt-4 grid gap-4 sm:grid-cols-3">
            {[[p.trialToday, p.trialTodayText], [dayIn(TRIAL_DAYS - REMINDER_DAYS), p.trialReminderText], [dayIn(TRIAL_DAYS), format(p.trialEndText, { price: money(plan === "yearly" ? yearly.price : monthly.price) })]].map(([when, what], i) => (
              <li key={i} className="border-t-4 border-primary pt-3"><h3 className="text-lg font-bold">{when}</h3><p className="mt-0.5 text-pretty">{what}</p></li>
            ))}
          </ol>
        </section>
      )}
    </AppPage>
  );
}

/** Nothing to sell to someone who has it. */
function Have({ billing }: { billing: Billing }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(false);
  const manage = async () => { setBusy(true); setProblem(false); await openPortal(); setBusy(false); setProblem(true); };
  return (
    <AppPage current="talk" wide>
      <section className="flex flex-wrap items-end justify-between gap-6 rounded-[24px] bg-[var(--color-pastel-lilac)] p-6 sm:p-8">
        <div className="min-w-0 flex-1 basis-72">
          <h1 className="font-display text-4xl leading-[1.08] text-balance lg:text-5xl">You have Premium</h1>
          <p className="mt-2 text-lg text-pretty">{planLine(billing)}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/free-talk" className={buttonClasses("primary", "xl")}>Talk with Maya</Link>
            {billing.plan && billing.ready && <Button variant="secondary" size="xl" disabled={busy} onClick={() => void manage()}>{busy ? "Opening…" : "Manage or cancel"}</Button>}
          </div>
          {problem && <p role="alert" className="mt-4 font-bold">That page didn’t open. Check your connection and try again.</p>}
        </div>
        <Image src="/cast/momo-trophy.webp" alt="" width={512} height={512} unoptimized loading="eager" draggable={false} className="-mb-6 h-auto w-40 shrink-0 select-none sm:-mb-8 sm:w-56" />
      </section>
    </AppPage>
  );
}

/** What a plan includes. `className` colors the checks. */
function Perks({ items, className }: { items: string[]; className?: string }) {
  return (
    <ul className="grid min-w-0 gap-2.5 text-lg leading-snug font-bold">
      {items.map((x) => (
        <li key={x} className="flex items-start gap-2.5"><Icon name="check" size={20} strokeWidth={3} className={cx("mt-0.5 shrink-0", className)} />{x}</li>
      ))}
    </ul>
  );
}
