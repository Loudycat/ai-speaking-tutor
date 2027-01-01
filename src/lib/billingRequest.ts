import { headers } from "next/headers";
import { auth } from "@/lib/auth";

/** The signed-in learner, for the payment routes. */
export async function buyer() {
  const session = await auth.api.getSession({ headers: await headers() });
  return session ? { id: session.user.id, email: session.user.email, name: session.user.name } : null;
}

/** The address Polar sends people back to. */
export const siteOrigin = (request: Request) => new URL(process.env.BETTER_AUTH_URL?.trim() || request.url).origin;

export const refuse = (error: "sign-in" | "not-ready" | "already" | "failed", status: number) => Response.json({ error }, { status });
