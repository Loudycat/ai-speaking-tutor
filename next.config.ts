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
        // Course recordings are named after their content (scripts/make-audio.mjs), so they never change.
        source: "/audio/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      { source: `/:screen(${appScreens.join("|")})/:path*`, headers: [{ key: "X-Robots-Tag", value: "noindex" }] },
    ];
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
