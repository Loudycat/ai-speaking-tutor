"use client";

import { useState, type ComponentProps } from "react";
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/lib/cx";
import { field } from "./AuthCard";

/** A password box with an eye button that shows or hides what was typed. Label it with htmlFor: a wrapping label would take in the button too. */
export function PasswordInput({ wrong = false, ...props }: { id: string; wrong?: boolean } & Omit<ComponentProps<"input">, "type" | "className">) {
  const [shown, setShown] = useState(false);
  return (
    <span className="relative block">
      <input {...props} type={shown ? "text" : "password"} autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-invalid={wrong} className={cx(field(wrong), "pr-14 [&::-ms-reveal]:hidden")} />
      <button type="button" aria-label={shown ? "Hide password" : "Show password"} aria-controls={props.id} onClick={() => setShown(!shown)} className="absolute top-1/2 right-1.5 grid size-11 -translate-y-1/2 place-items-center rounded-full text-ink-muted hover:text-ink">
        <Icon name={shown ? "eyeOff" : "eye"} size={22} />
      </button>
    </span>
  );
}
