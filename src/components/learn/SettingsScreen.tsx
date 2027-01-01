"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { useTextSize } from "@/hooks/useTextSize";
import { useAccount } from "@/lib/account";
import { useActiveCourse } from "@/lib/courseStore";
import { useFacts } from "@/lib/memory";
import { useSaved } from "@/lib/progressStore";
import { hourLabel, useReminder } from "@/lib/reminders";
import { routeForHash, SETTINGS_SECTIONS, settingsHref, type SettingsSectionId } from "@/lib/settingsRoutes";
import { useSpeakingPause } from "@/lib/speakingPause";
import { SECTION_ICONS } from "./settings/icons";
import { SideIcon } from "./ui";

/**
 * /settings itself. Old links like /settings#reminders go to the page that
 * section now lives on. Otherwise desktop (where the section list is shown
 * beside the page) goes to Account, and a phone stays here, on the list.
 */
function SettingsRedirect() {
  const router = useRouter();
  useEffect(() => {
    const target = routeForHash(window.location.hash) ?? (window.matchMedia("(min-width: 1024px)").matches ? settingsHref("account") : null);
    if (target) router.replace(target);
  }, [router]);
  return null;
}

/** What each section is set to now, so the list answers most questions without opening anything. */
function useValues(): Partial<Record<SettingsSectionId, string>> {
  const { user, pending } = useAccount();
  const { meta } = useActiveCourse();
  const saved = useSaved();
  const { state } = useReminder();
  const { paused } = useSpeakingPause();
  const { size } = useTextSize();
  const facts = useFacts().length;
  const speed = { normal: "Normal voice speed", slower: "Slower voices", slowest: "Slowest voices" }[saved.voiceSpeed];
  return {
    account: user ? user.email : pending ? "" : "Not signed in",
    learning: `${meta.language}, ${saved.dailyGoal} minutes a day`,
    reminders: state.status === "on" ? `Every day around ${hourLabel(state.hour)}` : state.status === "unknown" ? "" : "Off",
    sound: paused ? `${speed}, speaking off` : speed,
    appearance: { normal: "Normal text", large: "Large text", larger: "Larger text" }[size],
    memory: !saved.remember ? "Off" : facts === 0 ? "Nothing yet" : facts === 1 ? "1 thing" : `${facts} things`,
    progress: "Start the course again",
  };
}

export function SettingsScreen() {
  const values = useValues();
  return (
    <>
      <SettingsRedirect />
      <nav aria-label="Settings sections" className="lg:hidden">
        <ul className="-mx-3 grid gap-1">
          {SETTINGS_SECTIONS.map((s) => (
            <li key={s.id}>
              <Link href={settingsHref(s.id)} className="flex min-h-16 items-center gap-3 rounded-xl px-3 py-2 hover:bg-surface-2">
                <SideIcon name={SECTION_ICONS[s.id]} />
                <span className="min-w-0 flex-1">
                  <span className="block text-lg leading-snug">{s.label}</span>
                  <span className="block min-h-[1.4rem] truncate text-sm text-ink-muted">{values[s.id]}</span>
                </span>
                <Icon name="chevron" size={20} className="shrink-0 text-ink-muted" />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
