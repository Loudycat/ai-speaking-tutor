"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { cx } from "@/lib/cx";

const ITEMS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/learners", label: "Learners" },
  { href: "/admin/ai", label: "AI & costs" },
  { href: "/admin/learning", label: "Learning quality" },
  { href: "/admin/alerts", label: "Alerts" },
  { href: "/admin/errors", label: "Errors" },
  { href: "/admin/settings", label: "Settings" },
];

/** Down the side on a wide screen; across the top on a phone, where the row of pages slides sideways. */
export function AdminNav({ email, alerts = 0 }: { email: string; alerts?: number }) {
  const path = usePathname();
  const range = useSearchParams().get("range");
  const q = range ? `?range=${range}` : "";
  const row = useRef<HTMLElement>(null);
  // The page you are on is in view in the row.
  useEffect(() => {
    const nav = row.current, here = nav?.querySelector<HTMLElement>("[aria-current=page]");
    if (nav && here) nav.scrollLeft = here.offsetLeft - (nav.clientWidth - here.offsetWidth) / 2;
  }, [path]);
  return (
    <aside className="sticky top-0 z-20 border-b-2 border-line bg-surface lg:flex lg:h-dvh lg:w-60 lg:shrink-0 lg:flex-col lg:border-r-2 lg:border-b-0 lg:px-4 lg:py-6">
      <div className="flex items-center justify-between gap-4 px-4 pt-3 lg:px-3 lg:pt-0">
        <Link href="/admin" className="font-display text-xl text-accent-ink lg:text-2xl">Loudycat <span className="text-ink-muted">admin</span></Link>
        <Link href="/course" className="py-2 text-sm text-ink-muted underline hover:text-ink lg:hidden">Back to the app</Link>
      </div>
      <nav ref={row} aria-label="Admin" className="relative flex gap-1 overflow-x-auto px-2 pt-1 pb-2 [scrollbar-width:none] lg:mt-8 lg:grid lg:overflow-visible lg:p-0">
        {ITEMS.map((it) => {
          const on = it.href === "/admin" ? path === "/admin" : path.startsWith(it.href);
          return (
            <Link key={it.href} href={it.href + q} aria-current={on ? "page" : undefined}
              className={cx("shrink-0 rounded-xl px-3 py-2.5 font-bold whitespace-nowrap transition-colors", on ? "bg-primary-soft text-accent-ink" : "text-ink-muted hover:bg-surface-2 hover:text-ink")}>
              <span className="flex items-center justify-between gap-2">
                {it.label}
                {it.href === "/admin/alerts" && alerts > 0 && <span className="rounded-full bg-warning px-2 py-0.5 text-xs text-on-primary tabular-nums" aria-label={`${alerts} open`}>{alerts}</span>}
              </span>
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto hidden px-3 text-sm text-ink-muted lg:block">
        <p className="truncate">{email}</p>
        <Link href="/course" className="mt-2 inline-block underline hover:text-ink">Back to the app</Link>
      </div>
    </aside>
  );
}

/** 7 / 30 / 90 days, kept in the URL so every page and link shares it. */
/** The page's URL with one search parameter changed, keeping the others (range, course, filters). */
function useHrefWith() {
  const path = usePathname();
  const params = useSearchParams();
  return (key: string, value: string) => {
    const q = new URLSearchParams(params.toString());
    q.set(key, value);
    q.delete("page");
    return `${path}?${q}`;
  };
}

/** Which course the page's numbers are for. Shown only when learners can choose between courses. */
export function CoursePicker({ value, courses }: { value: string; courses: { id: string; language: string }[] }) {
  const hrefWith = useHrefWith();
  if (courses.length < 2) return null;
  return (
    <div role="group" aria-label="Course" className="inline-flex max-w-full overflow-x-auto rounded-xl border-2 border-line bg-surface p-1">
      {courses.map((c) => (
        <Link key={c.id} href={hrefWith("course", c.id)} aria-current={c.id === value ? "true" : undefined}
          className={cx("shrink-0 rounded-lg px-3 py-1.5 text-sm font-bold whitespace-nowrap", c.id === value ? "bg-primary text-on-primary" : "text-ink-muted hover:text-ink")}>
          {c.language}
        </Link>
      ))}
    </div>
  );
}

export function RangePicker({ value }: { value: number }) {
  const hrefWith = useHrefWith();
  return (
    <div role="group" aria-label="Time range" className="inline-flex max-w-full overflow-x-auto rounded-xl border-2 border-line bg-surface p-1">
      {[7, 30, 90].map((d) => (
        <Link key={d} href={hrefWith("range", String(d))} aria-current={d === value ? "true" : undefined}
          className={cx("shrink-0 rounded-lg px-3 py-1.5 text-sm font-bold whitespace-nowrap", d === value ? "bg-primary text-on-primary" : "text-ink-muted hover:text-ink")}>
          {d} days
        </Link>
      ))}
    </div>
  );
}
