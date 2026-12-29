import type { Metadata } from "next";
import { Suspense } from "react";
import { ResetPasswordScreen } from "@/components/learn/PasswordScreens";

export const metadata: Metadata = { title: "Choose a new password", referrer: "no-referrer" };

type Props = { searchParams: Promise<{ token?: string | string[] }> };

/** The email's link lands here with ?token=, or ?error= when it has expired or was already used. */
async function Reset({ searchParams }: Props) {
  const { token } = await searchParams;
  return <ResetPasswordScreen token={typeof token === "string" ? token : null} />;
}

export default function Page(props: Props) {
  return <Suspense fallback={null}><Reset {...props} /></Suspense>;
}
