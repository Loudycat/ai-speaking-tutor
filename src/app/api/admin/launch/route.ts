import { timingSafeEqual } from "node:crypto";
import { launchReport } from "@/lib/admin/launch";
import { clientAddress, rateLimiter } from "@/lib/rateLimit";

/*
 * The inside half of `npm run launch:check`: which settings are there and whether each key works. It needs
 * "Authorization: Bearer <CRON_SECRET>", and not an admin who is signed in, because it has to answer while sign-in is broken.
 *
 *   POST { site: "https://your-site.com" } -> { version, items }
 *
 * POST, so Next never answers it from a copy made while building.
 */
const allowed = rateLimiter(60);
const answer = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

function right(given: string | null, secret: string) {
  const a = Buffer.from(given ?? ""), b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return answer({ error: "no-secret" }, 503);
  if (!allowed(clientAddress(request))) return answer({ error: "too-many" }, 429);
  if (!right(request.headers.get("authorization"), secret)) return answer({ error: "wrong-secret" }, 401);
  const { site } = ((await request.json().catch(() => null)) ?? {}) as { site?: unknown };
  const url = typeof site === "string" && URL.canParse(site) ? new URL(site) : null;
  if (!url || !/^https?:$/.test(url.protocol)) return answer({ error: "no-site" }, 400);
  try {
    return answer(await launchReport(url.origin));
  } catch (e) {
    console.error("launch check:", e instanceof Error ? e.name : "failed"); // the message could hold an address
    return answer({ error: "failed" }, 500);
  }
}
