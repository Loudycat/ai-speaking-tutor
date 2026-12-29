import type { Metadata } from "next";
import { AboutPage } from "@/components/site/AboutPage";
import { APP_NAME } from "@/lib/site";

export const metadata: Metadata = {
  title: { absolute: `About ${APP_NAME}` },
  description: "A calm place to practice a new language out loud, made for people who are nervous to speak.",
};

export default function Page() {
  return <AboutPage />;
}
