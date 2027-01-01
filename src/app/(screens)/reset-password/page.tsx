import type { Metadata } from "next";
import { ResetScreen } from "@/components/learn/PasswordHelp";

export const metadata: Metadata = { title: "Choose a new password" };

export default function Page() {
  return <ResetScreen />;
}
