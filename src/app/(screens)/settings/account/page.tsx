import type { Metadata } from "next";
import { AccountSection } from "@/components/learn/settings/AccountSection";
import { emailReady } from "@/lib/mailer";

export const metadata: Metadata = { title: "Account · Settings" };

export default function Page() {
  return <AccountSection canEmail={emailReady()} />;
}
