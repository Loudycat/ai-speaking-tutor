import type { Metadata } from "next";
import { ForgotScreen } from "@/components/learn/PasswordHelp";
import { emailReady } from "@/lib/mailer";

export const metadata: Metadata = { title: "Forgot your password?" };

export default function Page() {
  return <ForgotScreen ready={emailReady()} />;
}
