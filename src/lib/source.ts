/*
 * Where a new learner came from. On someone's first visit this device remembers one short word ("google", "friend"),
 * and sends it once when they make an account (AppServices). Only the word is kept, never the page they were on.
 *
 * Links of our own say it themselves with ?from=: "friend" for what learners share, or a creator's name
 * (loudycat.com/?from=ana shows up in the console as "Link: ana").
 */

/** The places we know, by the word we keep. */
const PLACES = {
  google: { name: "Google", hosts: /^google$|(^|\.)google\.[a-z.]+$|^com\.google\./ },
  search: { name: "Another search engine", hosts: /^bing$|(^|\.)(bing|duckduckgo|ecosia|qwant|baidu|naver|search\.brave)\.com$|(^|\.)ecosia\.org$|(^|\.)yahoo\.|(^|\.)yandex\./ },
  ai: { name: "ChatGPT or another AI", hosts: /(^|\.)(chatgpt|openai|perplexity|claude|gemini\.google|copilot\.microsoft)\.(com|ai)$/ },
  tiktok: { name: "TikTok", hosts: /^tiktok$|(^|\.)tiktok\.com$/ },
  instagram: { name: "Instagram", hosts: /^(instagram|ig)$|(^|\.)instagram\.com$/ },
  youtube: { name: "YouTube", hosts: /^youtube$|(^|\.)(youtube\.com|youtu\.be)$/ },
  facebook: { name: "Facebook", hosts: /^(facebook|fb)$|(^|\.)(facebook|messenger)\.com$/ },
  reddit: { name: "Reddit", hosts: /^reddit$|(^|\.)reddit\.com$|^com\.reddit\./ },
  x: { name: "X", hosts: /^(x|twitter)$|(^|\.)(x|twitter)\.com$|^t\.co$/ },
  friend: { name: "A friend", hosts: /^friend$/ },
  site: { name: "Another website", hosts: null },
  direct: { name: "Straight to us", hosts: null },
} satisfies Record<string, { name: string; hosts: RegExp | null }>;

type Place = keyof typeof PLACES;
/** AI first: Gemini and Copilot live on the addresses of Google and Microsoft. */
const ORDER: Place[] = ["ai", ...(Object.keys(PLACES) as Place[]).filter((p) => p !== "ai")];
const placeOf = (s: string) => ORDER.find((p) => PLACES[p].hosts?.test(s));

const LINK = /^link:[a-z0-9][a-z0-9-]{0,29}$/;
const tagOf = (s: string) => s.toLowerCase().replace(/[^a-z0-9.]+/g, "-").replace(/^-|-$/g, "");

/** The word for a visit, from the address opened and the page the link was on. */
export function sourceOf(address: string, referrer: string): string {
  const url = new URL(address), q = url.searchParams;
  for (const key of ["from", "utm_source"]) {
    const tag = tagOf(q.get(key) ?? "");
    if (!tag) continue;
    const link = `link:${tag.replaceAll(".", "-").slice(0, 30)}`;
    return placeOf(tag) ?? (LINK.test(link) ? link : "site");
  }
  let from: URL | null = null;
  try { from = new URL(referrer); } catch { /* none: typed in, or the app they came from doesn't say */ }
  // Signing in with Google comes back from Google, which isn't finding us there.
  if (from && from.host !== url.host && from.hostname !== "accounts.google.com") return placeOf(from.hostname) ?? "site";
  // Apps often leave out the page, but add a click number to the address.
  if (q.has("ttclid")) return "tiktok";
  if (q.has("gclid")) return "google";
  if (q.has("fbclid")) return "facebook";
  return "direct";
}

export const isSource = (s: unknown): s is string => typeof s === "string" && (Object.hasOwn(PLACES, s) || LINK.test(s));

/** What the console calls it. `null`: the account is older than this, or its first visit wasn't seen. */
export function sourceName(source: string | null) {
  if (source === null) return "Not known";
  return source.startsWith("link:") ? `Link: ${source.slice(5)}` : PLACES[source as Place]?.name ?? source;
}

const KEY = "loudycat-source";
/** In place of the word once it has been sent, so a second account on this device doesn't get the first one's. */
const SENT = "sent";

/** Keeps where this first visit came from. Later visits change nothing. */
export function rememberSource() {
  try {
    if (localStorage.getItem(KEY) === null) localStorage.setItem(KEY, sourceOf(location.href, document.referrer));
  } catch { /* private mode: it stays unknown */ }
}

/** Tells the server, once. It keeps the word only for an account made in the last day. */
export async function sendSource() {
  try {
    const source = localStorage.getItem(KEY);
    if (!isSource(source)) return;
    const res = await fetch("/api/source", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ source }) });
    if (res.ok) localStorage.setItem(KEY, SENT);
  } catch { /* offline: next time */ }
}
