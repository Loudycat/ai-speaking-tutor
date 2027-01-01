import type { Metadata } from "next";
import { billingReady } from "@/lib/polar";
import { PricingPage } from "@/components/site/PricingPage";

export const metadata: Metadata = {
  title: "Pricing: start free, upgrade when you want more",
  description: "Try your first lesson free. Premium opens the whole course, the translator and free talk with Maya.",
};

export default function Page() {
  return <PricingPage trial={billingReady()} />;
}
