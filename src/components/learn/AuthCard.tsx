import Link from "next/link";
import type { ReactNode } from "react";
import { Cast } from "@/components/buddy/Cast";
import { pageClass } from "@/components/layout/AppNav";
import { cx } from "@/lib/cx";
import { panel } from "./ui";

/** Text fields on the account pages: red when what was typed is the problem. They get a little shorter on a short screen. */
export const field = (wrong = false) => cx("h-14 w-full rounded-2xl border bg-surface px-4 text-lg outline-none compact:h-12", wrong ? "border-danger ring-1 ring-danger" : "border-control focus:border-primary");
/** What went wrong, as a line of text under the field it is about. */
export const formError = "text-sm font-bold text-danger";

/** The card on the sign-in, sign-up and password pages. The page is exactly as tall as the screen, and only scrolls if the card can't fit. */
export function AuthCard({ title, note, children }: { title: string; note?: ReactNode; children?: ReactNode }) {
  return (
    <main className={cx(pageClass, "grid min-h-dvh place-items-center py-4 compact:py-2")}>
      <section className={cx(panel, "w-full max-w-[440px] compact:py-4")}>
        <Link href="/" className="mx-auto mb-2 flex w-fit items-center gap-1.5 compact:mb-0">
          <Cast kind="maya" mood="talk" className="w-12 compact:w-9" />
          <span className="font-display text-2xl text-accent-ink">Loudycat</span>
        </Link>
        <h1 className="text-center font-display text-3xl">{title}</h1>
        {note && <p role="status" className="mt-1 text-center text-ink-muted">{note}</p>}
        {children}
      </section>
    </main>
  );
}

export const AuthError = ({ children }: { children: ReactNode }) => <p role="alert" className="rounded-xl bg-danger-soft px-4 py-2.5 text-danger">{children}</p>;
