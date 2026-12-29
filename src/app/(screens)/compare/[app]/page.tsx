import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ComparePage } from "@/components/site/ComparePage";
import { COMPARISONS } from "@/lib/comparisons";
import { APP_NAME } from "@/lib/site";

type Props = PageProps<"/compare/[app]">;

export const generateStaticParams = () => COMPARISONS.map((c) => ({ app: c.id }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { app } = await params;
  const c = COMPARISONS.find((x) => x.id === app);
  if (!c) return { title: "Compare" };
  return { title: `An alternative to ${c.name} for speaking`, description: `${APP_NAME} or ${c.name}? An honest look at which one fits you if you want to speak a new language, with sources.` };
}

/** Waits for its page instead of showing an empty shell first, so the text is in the HTML for search engines (as the language pages do). */
export const instant = false;

export default async function Page({ params }: Props) {
  const { app } = await params;
  const c = COMPARISONS.find((x) => x.id === app);
  if (!c) notFound();
  return <ComparePage c={c} />;
}
