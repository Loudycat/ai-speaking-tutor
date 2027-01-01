import { betterAuth } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";
import { after } from "next/server";
import { sendEmailChange, sendPasswordChanged, sendReset } from "./authEmail";
import { pool } from "./db";
import { emailReady } from "./mailer";

/*
 * Better Auth rejects sign-in/sign-up from any origin it doesn't trust ("Invalid origin").
 * BETTER_AUTH_URL is trusted automatically; add others (LAN IP for phone testing, a custom
 * domain) as a comma-separated BETTER_AUTH_TRUSTED_ORIGINS. Vercel deployment URLs are added too.
 */
const trustedOrigins = [
  ...(process.env.BETTER_AUTH_TRUSTED_ORIGINS ?? "").split(",").map((o) => o.trim()).filter(Boolean),
  ...[process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL]
    .filter(Boolean)
    .map((host) => `https://${host}`),
];
if (process.env.NODE_ENV !== "production") {
  // Local dev: any port on localhost/127.0.0.1, and private-network IPs so a phone on the same Wi-Fi can sign in.
  trustedOrigins.push("http://localhost:*", "http://127.0.0.1:*", "http://192.168.*.*:*", "http://10.*.*.*:*");
}

/** Google sign-in is on when both Google OAuth values are set (see README: "Google sign-in"). */
export const googleEnabled = !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

/** Forgotten passwords and changing the address need email (see README: "Email"). */
const canEmail = emailReady();

export const auth = betterAuth({
  database: pool,
  emailAndPassword: {
    enabled: true,
    revokeSessionsOnPasswordReset: true, // whoever knew the old password is out
    resetPasswordTokenExpiresIn: 3600,
    ...(canEmail && {
      sendResetPassword: ({ user, token }) => sendReset(user, token),
      onPasswordReset: async ({ user }) => {
        // The link was in their inbox, so the address is theirs. Google sign-in and the admin console ask for that.
        await pool.query(`update "user" set "emailVerified" = true where "id" = $1 and "email" = $2`, [user.id, user.email]);
        after(() => sendPasswordChanged(user.email).catch((e: Error) => console.error("password changed email:", e.message))); },
    }),
  },
  ...(canEmail && { emailVerification: { sendVerificationEmail: ({ user, token }) => sendEmailChange(user.id, token) } }),
  user: { changeEmail: { enabled: canEmail } },
  verification: { storeIdentifier: "hashed" }, // the secrets in reset links can't be read from the database
  rateLimit: { customRules: { "/request-password-reset": { window: 900, max: 10 }, "/reset-password": { window: 900, max: 10 }, "/change-email": { window: 900, max: 5 } } },
  // Emails go out after the answer: it is quicker, and how long it takes doesn't give away whether an address has an account.
  advanced: { backgroundTasks: { handler: (work) => after(() => work) } },
  hooks: {
    after: createAuthMiddleware(async (ctx) => {
      if (!canEmail || ctx.path !== "/change-password") return;
      const user = ctx.context.newSession?.user; // only there when the change went through
      if (user) after(() => sendPasswordChanged(user.email).catch((e: Error) => console.error("password changed email:", e.message)));
    }),
  },
  socialProviders: googleEnabled
    ? {
        google: {
          clientId: process.env.GOOGLE_CLIENT_ID!,
          clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
          prompt: "select_account", // let people pick which Google account, instead of silently reusing the last one
        },
      }
    : {},
  // Someone who signed up with email can later use "Continue with Google" for the same address, once it is confirmed (by a password reset).
  account: { accountLinking: { enabled: true, trustedProviders: ["google"] } },
  trustedOrigins,
});
