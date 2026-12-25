import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/**
 * Search engines may read everything. The app's own screens are kept out of results by a "noindex" header
 * (next.config.ts), which only works on pages they are allowed to read, so nothing is blocked here.
 */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/" }, sitemap: `${SITE_URL}/sitemap.xml` };
}
