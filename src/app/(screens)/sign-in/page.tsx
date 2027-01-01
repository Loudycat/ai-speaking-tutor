import type { Metadata } from "next";
import { AuthScreen } from "@/components/learn/AuthScreen";
import { googleEnabled } from "@/lib/auth";
import { emailReady } from "@/lib/mailer";

export const metadata: Metadata = { title: "Sign in" };

export default function Page() {
  return <AuthScreen mode="sign-in" google={googleEnabled} canReset={emailReady()} />;
}
