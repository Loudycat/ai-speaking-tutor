"use client";

// Dark mode is switched off for now.
// import { useThemePreference } from "@/hooks/useTheme";
import { useTextSize } from "@/hooks/useTextSize";
import { Row, Section, Segmented } from "./shared";

/* There is no "App language" here: the lessons, menus and settings are only in English so far. Bring it back (useLocale, and layout.tsx) once they are translated. */
export function AppearanceSection() {
  // const themePref = useThemePreference(); // dark mode switched off
  const { size, setSize } = useTextSize();
  return (
    <Section id="appearance" title="Appearance">
      {/* Dark mode is switched off for now.
      <Row label="Theme">
        <Segmented label="Theme" value={themePref.preference} onChange={themePref.setPreference} options={[{ v: "light", l: "Light" }, { v: "dark", l: "Dark" }, { v: "system", l: "System" }]} />
      </Row>
      */}
      <Row label="Text size" hint="For this device. The whole app changes as soon as you pick.">
        <Segmented label="Text size" value={size} onChange={setSize} options={[{ v: "normal", l: "Normal" }, { v: "large", l: "Large" }, { v: "larger", l: "Larger" }]} />
      </Row>
    </Section>
  );
}
