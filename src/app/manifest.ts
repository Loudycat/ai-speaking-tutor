import type { MetadataRoute } from "next";
import { APP_NAME } from "@/lib/site";
import { pwaColors } from "@/styles/pwaColors";

// The installed app. Its service worker (public/sw.js, registered by
// AppServices) keeps lessons working offline and shows the daily reminder.
// On iPhone and iPad, push reminders and the badge work only once it's installed.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: APP_NAME,
    short_name: APP_NAME,
    description: "Practise speaking out loud with an AI tutor.",
    start_url: "/home",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: pwaColors.light,
    theme_color: pwaColors.light,
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
