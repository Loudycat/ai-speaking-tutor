import { COURSES, getCourse, type CourseId } from "@/lib/course";
import { COMPARISONS } from "@/lib/comparisons";

/*
 * What search engines and link previews need: the app's name, the site's address
 * and the pages meant to be found. Used by the root layout, sitemap.ts and robots.ts.
 */

/**
 * The name in page titles, search results and the installed app. Chosen "for now", so the share
 * pictures and recordings leave it out. The app’s own pages have it written in their text (search for it to rename them).
 */
export const APP_NAME = "Loudycat";
/** Our own address, which the sitemap always lists. The rest of the site uses SITE_URL below, so it works wherever it runs. */
export const HOME_URL = "https://loudycat.com";

const address = process.env.NEXT_PUBLIC_APP_URL || process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.BETTER_AUTH_URL || "http://localhost:3000";
/**
 * The live address, with no slash at the end. Unless NEXT_PUBLIC_APP_URL says otherwise, it is the project's own domain
 * on Vercel, and the address sign-in uses anywhere else.
 */
export const SITE_URL = new URL(address.includes("://") ? address : `https://${address}`).origin;

/**
 * Courses whose unit guides are public pages (/languages/pt-pt/at-the-cafe). `read`: a native speaker has read them
 * (content/native-review). Until then the pages open, but nothing links to them and search engines are told to skip them.
 */
export const GUIDE_COURSES: { id: CourseId; read: boolean }[] = [{ id: "pt-pt", read: false }];

/** A unit's title as it is written in an address: "At the café" is "at-the-cafe". */
export const slug = (title: string) => title.normalize("NFD").replace(/[\u0300-\u036f’']/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
/** The units of a course that have a guide. */
export const guideUnits = (id: CourseId) => { const c = getCourse(id); return c.units.filter((u) => c.guideFor(u.id)); };
const guidePages = GUIDE_COURSES.filter((g) => g.read).flatMap((g) => guideUnits(g.id).map((u) => `/languages/${g.id}/${slug(u.title)}`));

/** The pages someone might search for. Every other page is a screen of the app, kept out of search results in next.config.ts. */
export const PUBLIC_PAGES = ["/", "/languages", ...COURSES.map((c) => `/languages/${c.meta.id}`), ...guidePages, ...COMPARISONS.map((c) => `/compare/${c.id}`), "/pricing", "/about", "/help", "/privacy", "/terms"];
