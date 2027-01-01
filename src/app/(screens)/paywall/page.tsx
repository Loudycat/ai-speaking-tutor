import type { Metadata } from "next";
import { PaywallScreen } from "@/components/paywall/PaywallScreen";
import { billingReady } from "@/lib/polar";

export const metadata: Metadata = { title: "Plans & pricing" };

// Payments are switched on by the server's settings, and changing those means building again: this can be read here.
export default function PaywallPage() {
  return <PaywallScreen open={billingReady()} />;
}
