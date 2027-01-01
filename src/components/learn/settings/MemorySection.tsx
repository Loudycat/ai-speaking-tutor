"use client";

import { Button } from "@/components/ui/Button";
import { useAccount } from "@/lib/account";
import { useActiveCourse } from "@/lib/courseStore";
import { forgetAll, forgetFact, useFacts } from "@/lib/memory";
import { setPrefs, useSaved } from "@/lib/progressStore";
import { Row, Section, Switch } from "./shared";

export function MemorySection() {
  const { meta } = useActiveCourse();
  const { signedIn } = useAccount();
  const { remember } = useSaved();
  const facts = useFacts();
  return (
    <Section id="memory" title={`What ${meta.partner} remembers`}>
      <Row label="Remember what I say" hint={remember ? `Small things you mention in a free talk or a checkpoint, so ${meta.partner} can ask about them next time.` : `Off. ${meta.partner} keeps nothing new, and isn’t told what’s below.`}>
        <Switch on={remember} onChange={(v) => setPrefs({ remember: v })} label="Remember what I say" />
      </Row>
      <Row label="Kept so far" hint={facts.length === 0 ? "Nothing yet." : signedIn ? "Saved in your account." : "Saved on this device."} stack>
        {facts.length > 0 && (
          <>
            <ul className="flex flex-wrap gap-2">
              {facts.map((f) => (
                <li key={f} className="flex items-center gap-1 rounded-full bg-surface-2 py-0.5 pl-4 pr-1">
                  {f}
                  <button type="button" aria-label={`Forget: ${f}`} onClick={() => forgetFact(f)} className="grid size-10 place-items-center rounded-full hover:bg-primary-soft">✕</button>
                </li>
              ))}
            </ul>
            <div><Button variant="secondary" size="lg" onClick={forgetAll}>Forget everything</Button></div>
          </>
        )}
      </Row>
    </Section>
  );
}
