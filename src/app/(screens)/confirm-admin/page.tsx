import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthCard } from "@/components/learn/AuthCard";
import { buttonClasses } from "@/components/ui/Button";
import { accessNow } from "@/lib/admin/access";
import { cx } from "@/lib/cx";
import { emailReady } from "@/lib/mailer";

export const metadata: Metadata = { title: "Confirm your email" };

/** Where /admin sends an admin whose address isn't confirmed yet. Everyone else gets a 404, as they do there. */
export default function Page() {
  return <Suspense fallback={null}><Confirm /></Suspense>;
}

async function Confirm() {
  const { user, access } = await accessNow();
  if (access === "yes") redirect("/admin");
  if (access === "no" || !user) notFound();
  const email = <strong className="break-words text-ink">{user.email}</strong>;
  return emailReady() ? (
    <AuthCard title="Confirm it’s your email" note={<>The admin area opens once {email} is confirmed. Choose a new password with the link we email you, then sign in again.</>}>
      <Link href="/forgot-password" className={cx(buttonClasses("primary", "xl", true), "mt-6")}>Get the link</Link>
    </AuthCard>
  ) : (
    <AuthCard title="Confirm it’s your email" note={<>The admin area opens once {email} is confirmed. We can’t send emails yet, so it’s done on the computer that has the project.</>}>
      <p className="mt-4 text-center text-ink-muted">The command is in the README, under “Admins”.</p>
      <Link href="/course" className={cx(buttonClasses("primary", "xl", true), "mt-6")}>Back to the course</Link>
    </AuthCard>
  );
}
