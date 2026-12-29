import type { Metadata } from "next";
import { PricingPage } from "@/components/site/PricingPage";

export const metadata: Metadata = {
  title: "Pricing",
  description: "Try your first lesson free. Premium opens the whole course, the translator and free talk with Maya.",
};

export default function Page() {
  return <PricingPage />;
}
