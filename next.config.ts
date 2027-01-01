import type { NextConfig } from "next";

/**
 * The app's own screens: a learner's course, practice, account and settings. Search engines may open them but are
 * told not to list them. Pages meant to be found are in src/lib/site.ts; tests/site.test.ts checks every page is in one of the two.
 */
const appScreens = [
  "achievements", "admin", "api", "checkpoint", "confirm-admin", "confirm-email", "conversation", "course", "forgot-password", "free-talk", "friends", "gallery", "guide", "home", "install",
  "kana", "lesson", "level-test", "onboarding", "open-in-browser", "paywall", "practice", "profile", "progress", "report", "reset-password", "review", "settings",
  "sign-in", "sign-up", "sound-clinic", "story", "translate", "welcome",
];

/** Where the course recordings are: the public address of the R2 bucket (scripts/upload-audio.mjs fills it). */
const RECORDINGS = "https://pub-5d7f9a627bac45fa9aa60d3a161a4786.r2.dev";

const nextConfig: NextConfig = {
  // Let phones on the same Wi-Fi open the dev server via its LAN IP
  // (e.g. http://192.168.1.20:3000). Next 16 blocks dev assets for any
  // hostname other than localhost unless it's listed here. Dev-only setting.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*"],
  // Hide the idle "N" badge: on a phone it sits on top of the mic dock.
  // Compile and runtime errors still show up.
  devIndicators: false,
  cacheComponents: true,
  partialPrefetching: true,
  async headers() {
    return [
      {
        // The offline service worker: always fetch the latest, only run our own code.
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
      {
        // Course recordings come from R2 (rewrites, below), which says how long to keep each one: for good, as a name
        // stands for one line in one voice. This has Vercel keep them too, so R2 is asked once per region, not once per learner.
        source: "/audio/:path*",
        headers: [{ key: "x-vercel-enable-rewrite-caching", value: "1" }],
      },
      { source: `/:screen(${appScreens.join("|")})/:path*`, headers: [{ key: "X-Robots-Tag", value: "noindex" }] },
    ];
  },
  async rewrites() {
    // The recordings keep their own address on our site, so the offline service worker can save them. A file in
    // public/audio wins, so new recordings play on your machine before they are uploaded; the live site has none
    // (.vercelignore), and plays them all from R2.
    return [{ source: "/audio/:path*", destination: `${RECORDINGS}/audio/:path*` }];
  },
  async redirects() {
    // Spanish used to have two addresses; one page is easier to find than two copies of it.
    return [{ source: "/spanish", destination: "/languages/es", permanent: true }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
