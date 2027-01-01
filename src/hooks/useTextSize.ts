"use client";

import { useSyncExternalStore } from "react";
import { createHtmlAttributeStore, STORAGE_KEYS, TEXT_SIZES, type TextSize } from "@/lib/htmlAttributeStore";

const store = createHtmlAttributeStore<TextSize>({
  attribute: "data-text",
  storageKey: STORAGE_KEYS.textSize,
  fallback: "normal",
  isValid: (v): v is TextSize => TEXT_SIZES.includes(v as TextSize),
});

/**
 * How big the text is, on top of the size set in the browser. Kept on this device only: a phone and a
 * computer are read from different distances. <html data-text="large"> does the work (globals.css).
 */
export function useTextSize() {
  return { size: useSyncExternalStore(store.subscribe, store.get, store.getServerSnapshot), setSize: store.set };
}
