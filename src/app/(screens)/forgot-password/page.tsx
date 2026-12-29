import type { Metadata } from "next";
import { ForgotPasswordScreen } from "@/components/learn/PasswordScreens";
import { delivery } from "@/lib/email";

export const metadata: Metadata = { title: "Forgot password" };

export default function Page() {
  return <ForgotPasswordScreen delivery={delivery} />;
}
