import type { MetadataRoute } from "next";
import { HOME_URL, PUBLIC_PAGES } from "@/lib/site";

/** The list of pages search engines read. No dates: a wrong "last changed" is worse than none. */
export default function sitemap(): MetadataRoute.Sitemap {
  return PUBLIC_PAGES.map((path) => ({ url: `${HOME_URL}${path}` }));
}
