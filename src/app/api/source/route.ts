import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { pool } from "@/lib/db";
import { isSource } from "@/lib/source";

/** Keeps where a new learner came from (src/lib/source.ts). Once per account, and only in its first day: later it would say where they were last, not first. */
export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return Response.json({ error: "Not signed in" }, { status: 401 });
  const { source } = (await request.json().catch(() => ({}))) as { source?: unknown };
  if (!isSource(source)) return Response.json({ error: "Unknown source" }, { status: 400 });
  try {
    await pool.query(
      `insert into "signupSource" ("userId", "source")
         select "id", $2 from "user" where "id" = $1 and "createdAt" > now() - interval '1 day' on conflict do nothing`, [session.user.id, source]);
    return Response.json({ ok: true });
  } catch (e) {
    console.error("source:", e instanceof Error ? e.message : e);
    return Response.json({ error: "not-ready" }, { status: 503 });
  }
}
