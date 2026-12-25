import { COURSES } from "@/lib/course";

/*
 * What search engines and link previews need: the app's name, the site's address
 * and the pages meant to be found. Used by the root layout, sitemap.ts and robots.ts.
 */

/**
 * The name in page titles, search results and the installed app. Not decided yet: this is a working name, so the
 * share pictures leave it out. The app's own pages still have it written in their text (search for it to rename them).
 */
export const APP_NAME = "Voquilo";

const address = process.env.NEXT_PUBLIC_APP_URL || process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.BETTER_AUTH_URL || "http://localhost:3000";
/**
 * The live address, with no slash at the end. Unless NEXT_PUBLIC_APP_URL says otherwise, it is the project's own domain
 * on Vercel, and the address sign-in uses anywhere else.
 */
export const SITE_URL = new URL(address.includes("://") ? address : `https://${address}`).origin;

/** The pages someone might search for. Every other page is a screen of the app, kept out of search results in next.config.ts. */
export const PUBLIC_PAGES = ["/", "/languages", ...COURSES.map((c) => `/languages/${c.meta.id}`), "/pricing", "/about", "/help", "/privacy", "/terms"];
