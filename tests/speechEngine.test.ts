import { after, test } from "node:test";
import assert from "node:assert/strict";
import { setSpeechEngine, speechEngine } from "../src/lib/listen";
import { savePlan } from "../src/lib/plan";

/* Which way each browser listens. The browsers are made up here from what they tell a page about themselves. */
const saved = ["window", "navigator", "localStorage"].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)] as const);
after(() => { for (const [k, d] of saved) { if (d) Object.defineProperty(globalThis, k, d); else delete (globalThis as Record<string, unknown>)[k]; } });

type Browser = { brands?: string[]; ua?: string; recogniser?: boolean; records?: boolean; standalone?: boolean; free?: boolean };
function visit({ brands, ua = "", recogniser = true, records = true, standalone, free }: Browser) {
  const store = new Map<string, string>();
  const put = (k: string, value: unknown) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  class Fake {}
  put("window", { ...(recogniser ? { webkitSpeechRecognition: Fake } : {}), MediaRecorder: Fake, AudioContext: Fake });
  put("navigator", { userAgent: ua, maxTouchPoints: 0, standalone, ...(records ? { mediaDevices: { getUserMedia() {} } } : {}), ...(brands ? { userAgentData: { brands: brands.map((brand) => ({ brand })) } } : {}) });
  put("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) });
  savePlan(free ? { for: "u", premium: false } : { for: "u", premium: true });
}

test("Chrome and Edge listen with their own recogniser", () => {
  visit({ brands: ["Not A Brand", "Chromium", "Google Chrome"] });
  assert.equal(speechEngine(), "browser");
  visit({ brands: ["Chromium", "Microsoft Edge"] });
  assert.equal(speechEngine(), "browser");
});

test("other browsers use Gemini, even when they have a recogniser", () => {
  for (const b of [{ brands: ["Chromium", "Brave"] }, { brands: ["Chromium", "Android WebView"] }, { ua: "Macintosh Safari" }, { ua: "Firefox" }, { ua: "iPhone CriOS" }, { ua: "iPhone", standalone: true }]) {
    visit(b);
    assert.equal(speechEngine(), "server", JSON.stringify(b));
  }
});

test("once Chrome's recogniser has failed on a device, Gemini listens there", () => {
  visit({ brands: ["Google Chrome"] });
  setSpeechEngine("server");
  assert.equal(speechEngine(), "server");
});

test("whichever way is missing, the other is used, and with neither it says so", () => {
  visit({ brands: ["Google Chrome"], recogniser: false });
  assert.equal(speechEngine(), "server");
  visit({ ua: "Macintosh Safari", records: false });
  assert.equal(speechEngine(), "browser");
  visit({ recogniser: false, records: false });
  assert.equal(speechEngine(), null);
});

test("on an iPhone or iPad the browser never listens, not even where we can't record", () => {
  visit({ ua: "iPhone Safari" });
  assert.equal(speechEngine(), "server");
  visit({ ua: "iPhone Safari", records: false });
  assert.equal(speechEngine(), null);
  visit({ ua: "iPhone", standalone: true, records: false });
  assert.equal(speechEngine(), null);
});

test("free learners never use Gemini: the browser listens, or nothing does", () => {
  for (const brands of [["Google Chrome"], ["Microsoft Edge"]]) {
    visit({ brands, free: true });
    assert.equal(speechEngine(), "browser");
    setSpeechEngine("server"); // left over from when they had Premium
    assert.equal(speechEngine(), "browser");
  }
  for (const b of [{ brands: ["Chromium", "Brave"] }, { ua: "Macintosh Safari" }, { ua: "Firefox", recogniser: false }, { ua: "iPhone CriOS" }, { ua: "iPhone", standalone: true }, { brands: ["Google Chrome"], recogniser: false }]) {
    visit({ ...b, free: true });
    assert.equal(speechEngine(), null, JSON.stringify(b));
  }
});

test("someone whose plan isn't known yet counts as free", () => {
  visit({ ua: "iPhone" });
  savePlan(null);
  assert.equal(speechEngine(), null);
});
