import type { Metadata, Viewport } from "next";
import { AppServices } from "@/components/AppServices";
import { DevCorner } from "@/components/dev/DevCorner";
import { InlineScript } from "@/components/layout/InlineScript";
import { COURSE_STORAGE_KEY, COURSES, DEFAULT_COURSE } from "@/lib/course";
import { STORAGE_KEYS, TEXT_SIZES } from "@/lib/htmlAttributeStore";
import { locales } from "@/lib/i18n";
import { moveOldStorage } from "@/lib/oldName";
import { APP_NAME, SITE_URL } from "@/lib/site";
import { display, longVowels } from "@/styles/fonts";
import { pwaColors } from "@/styles/pwaColors";
import "./globals.css";

/** Every page starts from this. "./" is the page's own address, so each one names itself as the page to list and share. */
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: "Speak Spanish, French, Italian, German, Portuguese, English or Japanese out loud with a friendly AI tutor. Short lessons and clear corrections. Start free.",
  alternates: { canonical: "./" },
  openGraph: { type: "website", siteName: APP_NAME, url: "./" }, // the title, description and picture come from each page
  appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover", // let content go under the notch; tokens add safe-area padding
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: pwaColors.light },
    // Dark mode is switched off for now: the site is light only.
    // { media: "(prefers-color-scheme: dark)", color: pwaColors.dark },
  ],
};

/**
 * Runs before first paint: applies the saved (or system) theme
 * to <html> so there's no light→dark flash. React hooks then read
 * these attributes (see src/lib/htmlAttributeStore.ts). `?theme=dark` and
 * `?lang=vi` in the URL override them for that visit without saving, so a
 * link can open a page in a given theme or language (handy on a phone).
 * A chosen text size gets data-text (see src/hooks/useTextSize.ts).
 * A minimized sidebar gets data-sidebar="mini" (see src/hooks/useSidebar.ts).
 * A learner of a course other than the default gets data-course, which keeps
 * the page hidden until it is drawn in their course (see courseStore.ts),
 * for 3 seconds at most.
 */
const otherCourses = COURSES.map((c) => c.meta.id).filter((id) => id !== DEFAULT_COURSE);
const preHydrationScript = `(function(){try{
var d=document.documentElement;
/* Dark mode is switched off for now: always light. To bring it back, restore these lines:
var t=localStorage.getItem(${JSON.stringify(STORAGE_KEYS.theme)});
if(t!=="light"&&t!=="dark"){t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";}
if(q.get("theme")==="light"||q.get("theme")==="dark"){t=q.get("theme");}
d.setAttribute("data-theme",t);
*/
var q=new URLSearchParams(location.search);
d.setAttribute("data-theme","light");
/* The app is in English only for now, so a saved language isn't applied: it would make screen readers read English in another voice. To bring it back: var l=q.get("lang")||localStorage.getItem(${JSON.stringify(STORAGE_KEYS.locale)}); */
var l=q.get("lang");
var z=localStorage.getItem(${JSON.stringify(STORAGE_KEYS.textSize)});
if(${JSON.stringify(TEXT_SIZES)}.indexOf(z)>-1){d.setAttribute("data-text",z);}
if(${JSON.stringify(locales)}.indexOf(l)>-1){d.setAttribute("lang",l);}
if(localStorage.getItem(${JSON.stringify(STORAGE_KEYS.sidebar)})==="mini"){d.setAttribute("data-sidebar","mini");}
var c=localStorage.getItem(${JSON.stringify(COURSE_STORAGE_KEY)});
if(${JSON.stringify(otherCourses)}.indexOf(c)>-1){d.setAttribute("data-course",c);setTimeout(function(){d.setAttribute("data-course-ready","");},3000);}
}catch(e){}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" data-theme="light" className={`${display.variable} ${longVowels.variable}`} suppressHydrationWarning>
      <head>
        <InlineScript html={moveOldStorage + preHydrationScript} />
      </head>
      <body>
        {children}
        <AppServices />
        <DevCorner />
      </body>
    </html>
  );
}
