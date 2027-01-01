import type { ComponentProps } from "react";
import type { SettingsSectionId } from "@/lib/settingsRoutes";
import type { SideIcon } from "../ui";

/** The picture of each section, in the sidebar and in the phone's list. */
export const SECTION_ICONS: Record<SettingsSectionId, ComponentProps<typeof SideIcon>["name"]> = { account: "profile", learning: "book", reminders: "bell", sound: "headphones", appearance: "settings", memory: "smalltalk", progress: "chart" };
