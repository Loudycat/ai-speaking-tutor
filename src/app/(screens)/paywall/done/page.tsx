import type { Metadata } from "next";
import { PaidScreen } from "@/components/paywall/PaidScreen";

export const metadata: Metadata = { title: "Premium" };

export default function Page() {
  return <PaidScreen />;
}
