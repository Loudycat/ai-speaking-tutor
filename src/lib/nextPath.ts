/**
 * The page to open after signing in, from the address's ?next=. Only pages of this app: anything a browser
 * would read as another website ("//site", "/\site", a hidden tab) gives the course instead.
 */
export function safeNext(next: string | null, origin: string): string {
  if (!next?.startsWith("/")) return "/course";
  let url: URL;
  try { url = new URL(next, origin); } catch { return "/course"; }
  const path = url.pathname + url.search + url.hash;
  return url.origin === origin && !path.startsWith("//") ? path : "/course";
}
