import type { Metadata } from "next";
import { ConfirmEmailScreen } from "@/components/learn/PasswordHelp";

export const metadata: Metadata = { title: "Confirm your new email" };

export default function Page() {
  return <ConfirmEmailScreen />;
}
