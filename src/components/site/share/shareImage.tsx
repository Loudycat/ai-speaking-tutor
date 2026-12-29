import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { Flag } from "@/components/learn/FlagTile";

/*
 * The picture chat apps and social sites show next to a link: the purple hero of the site, with Maya saying hello.
 * It leaves the app's name out until there is a final one: those apps keep old pictures for a while.
 * Used by the opengraph-image files in src/app. It is drawn without our stylesheet, so every style is written here.
 * Baloo2-Bold.ttf holds Latin letters only (Baloo2-OFL.txt is its license); maya.png is public/cast/maya-talk.webp,
 * in a format the drawing tool can read.
 */

export const shareSize = { width: 1200, height: 630 };

const font = readFileSync(join(process.cwd(), "src/components/site/share/Baloo2-Bold.ttf"));
const maya = `data:image/png;base64,${readFileSync(join(process.cwd(), "src/components/site/share/maya.png"), "base64")}`;

/** `hello` is what Maya says; the `flags` sit under the headline, with an optional `note` after them. */
export function shareImage({ title, accent, hello, flags, note }: { title: string; accent: string; hello: string; flags: string[]; note?: string }) {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", overflow: "hidden", background: "#5230d2", color: "#ffffff", fontFamily: "Baloo 2" }}>
        <div style={{ width: 790, height: "100%", paddingLeft: 72, display: "flex", flexDirection: "column", justifyContent: "center" }}>
          <div style={{ display: "flex", flexDirection: "column", fontSize: 92, lineHeight: 1, letterSpacing: -2.5 }}>
            <div>{title}</div>
            <div style={{ color: "#e0d5ff" }}>{accent}</div>
          </div>
          <div style={{ display: "flex", alignItems: "center", marginTop: 56 }}>
            {flags.map((id) => (
              <div key={id} style={{ display: "flex", marginRight: 14, borderRadius: 7, overflow: "hidden" }}>
                <Flag course={id} width={60} height={40} />
              </div>
            ))}
            {note && <div style={{ marginLeft: 6, paddingTop: 5, fontSize: 38, lineHeight: 1, color: "#f0eaff" }}>{note}</div>}
          </div>
        </div>

        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- this draws a picture, not a page */}
        <img src={maya} width={540} height={540} style={{ position: "absolute", right: -10, bottom: -96 }} />
        <div style={{ position: "absolute", top: 52, left: 740, width: 420, display: "flex", flexDirection: "column", alignItems: "center" }}>
          <div style={{ display: "flex", padding: "14px 36px 4px", borderRadius: 30, background: "#ffffff", color: "#252525", fontSize: 64, lineHeight: 1.2 }}>{hello}</div>
          <div style={{ width: 30, height: 30, marginTop: -17, borderRadius: 5, background: "#ffffff", transform: "rotate(45deg)" }} />
        </div>
      </div>
    ),
    { ...shareSize, fonts: [{ name: "Baloo 2", data: font, weight: 700 }] },
  );
}
