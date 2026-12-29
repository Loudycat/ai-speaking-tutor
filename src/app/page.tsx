import type { Metadata } from "next";
import { LandingPage } from "@/components/landing/LandingPage";
import { APP_NAME, SITE_URL } from "@/lib/site";

// Written out in full: the layout's "%s · name" doesn't apply to the page next to it.
export const metadata: Metadata = { title: `Learn a language by speaking it out loud · ${APP_NAME}` };

/** Tells search engines the site's name and logo, so results show the name and not the bare address. */
const siteFacts = JSON.stringify({
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "WebSite", name: APP_NAME, url: `${SITE_URL}/` },
    { "@type": "Organization", name: APP_NAME, url: `${SITE_URL}/`, logo: `${SITE_URL}/icons/icon-512.png` },
  ],
});

/** The main address shows the landing page; "Start" goes to /welcome. */
export default function IndexPage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: siteFacts }} />
      <LandingPage />
    </>
  );
}
