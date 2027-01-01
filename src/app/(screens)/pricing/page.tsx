import type { Metadata } from "next";
import { billingReady } from "@/lib/polar";
import { PricingPage } from "@/components/site/PricingPage";
import { COURSES } from "@/lib/course";

export const metadata: Metadata = {
  title: "Pricing: start free, upgrade when you want more",
  description: `Try 2 lessons without an account, then any of our ${COURSES.length} language courses in full with a free one. Premium adds free talk with Maya and much more AI practice.`,
};

export default function Page() {
  return <PricingPage trial={billingReady()} />;
}
