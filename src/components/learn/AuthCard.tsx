import Link from "next/link";
import type { ReactNode } from "react";
import { Cast } from "@/components/buddy/Cast";
import { pageClass } from "@/components/layout/AppNav";
import { cx } from "@/lib/cx";
import { panel } from "./ui";

export const authField = "h-14 w-full rounded-2xl border border-control bg-surface px-4 text-lg outline-none focus:border-primary";

/** The card every sign-in page is: the name, a title, a line under it, and the form. */
export function AuthCard({ title, note, children }: { title: string; note?: ReactNode; children?: ReactNode }) {
  return (
    <main className={cx(pageClass, "grid min-h-dvh place-items-center py-10")}>
      <section className={cx(panel, "w-full max-w-[440px]")}>
        <Link href="/" className="mx-auto mb-2 flex w-fit items-center gap-1.5">
          <Cast kind="maya" mood="talk" className="w-12" />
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
