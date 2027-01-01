"use client";

import { useEffect, useRef, useState } from "react";
import { Button, type ButtonSize } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { BADGE_PATH, RING, RING_WIDTH, type Frame } from "@/lib/achievements";
import { APP_NAME } from "@/lib/site";

/** What a learner sends to a friend: a picture drawn in their browser, and a link that opens the site. */
export type Shared = {
  /** The big line, in the learner's own words: "I followed a whole story in Spanish". */
  title: string;
  /** A smaller line under it. */
  note?: string;
  /** Who stands at the bottom: names of pictures in public/cast. */
  people?: string[];
  /** A trophy in place of the people. */
  badge?: { frame: Frame; tier: number; maxTier: number; art: string };
};

const SIZE = 1080, PAD = 84;
const PURPLE = "#5230d2", LILAC = "#e0d5ff", HILL = "#6a49e4";
const BADGE_FILL: Record<Frame, string> = { round: "#fbeedd", shield: "#d9f1ef", leaf: "#ecf3d2", star: "#ece4ff" };

const picture = (name: string) => new Promise<HTMLImageElement>((yes, no) => { const i = new Image(); i.onload = () => yes(i); i.onerror = no; i.src = `/cast/${name}.webp`; });

/** The text in lines that fit, in the biggest size that leaves it within `height`. */
function fit(g: CanvasRenderingContext2D, text: string, font: (px: number) => string, from: number, height: number) {
  for (let px = from; ; px -= 4) {
    g.font = font(px);
    const lines: string[] = [];
    for (const word of text.split(" ")) {
      const longer = lines.length ? `${lines[lines.length - 1]} ${word}` : word;
      if (lines.length && g.measureText(longer).width <= SIZE - 2 * PAD) lines[lines.length - 1] = longer; else lines.push(word);
    }
    if (lines.length * px * 1.02 <= height || px <= 40) return { px, lines };
  }
}

async function draw(s: Shared): Promise<Blob | null> {
  const c = document.createElement("canvas");
  c.width = c.height = SIZE;
  const g = c.getContext("2d");
  if (!g) return null;
  const family = getComputedStyle(document.body).fontFamily;
  const font = (weight: number) => (px: number) => `${weight} ${px}px ${family}`;
  const [art] = await Promise.all([Promise.all((s.badge ? [s.badge.art] : s.people ?? ["maya-cheer"]).slice(0, 3).map(picture)), document.fonts.load(font(800)(90), s.title), document.fonts.load(font(600)(44), s.note ?? "")]);

  g.fillStyle = PURPLE;
  g.fillRect(0, 0, SIZE, SIZE);
  g.fillStyle = HILL; // the hill they stand on
  g.beginPath(); g.ellipse(SIZE / 2, SIZE + 150, 860, 400, 0, 0, Math.PI * 2); g.fill();

  g.textBaseline = "alphabetic";
  g.fillStyle = "#ffffff";
  g.font = font(700)(44);
  g.fillText(APP_NAME, PAD, 118);
  const { px, lines } = fit(g, s.title, font(800), 100, 330);
  let y = 178 + px * 0.8;
  for (const line of lines) { g.fillText(line, PAD, y); y += px * 1.02; }
  if (s.note) { const n = fit(g, s.note, font(600), 46, 100); g.fillStyle = LILAC; y += 4; for (const line of n.lines) { g.fillText(line, PAD, y); y += n.px * 1.1; } }

  if (s.badge) {
    const { frame, tier, maxTier } = s.badge, scale = 4.7;
    g.save();
    g.translate(SIZE / 2 - 50 * scale, SIZE - (maxTier > 1 ? 118 : 104) * scale);
    g.scale(scale, scale);
    const shape = new Path2D(BADGE_PATH[frame]);
    g.lineJoin = "round";
    g.strokeStyle = "#ffffff"; g.lineWidth = RING_WIDTH[tier] + 5; g.stroke(shape); // white around it, so every ring shows on the purple
    g.fillStyle = BADGE_FILL[frame]; g.fill(shape);
    g.strokeStyle = RING[tier]; g.lineWidth = RING_WIDTH[tier]; g.stroke(shape);
    g.drawImage(art[0], 22, 20, 56, 56);
    if (maxTier > 1) for (let k = 1; k <= maxTier; k++) { g.beginPath(); g.arc(50 + (k - (maxTier + 1) / 2) * 20, 109, 5, 0, Math.PI * 2); g.fillStyle = k <= tier ? RING[tier] : "#ffffff"; g.fill(); g.strokeStyle = "#ffffff"; g.lineWidth = 2; g.stroke(); }
    g.restore();
  } else {
    const w = art.length > 2 ? 400 : 470, step = art.length > 2 ? 310 : 400;
    art.forEach((a, i) => g.drawImage(a, SIZE / 2 - w / 2 + (i - (art.length - 1) / 2) * step, SIZE - w + 14, w, w));
  }
  return new Promise((r) => c.toBlob(r, "image/png"));
}

/** A button that shows the picture, then sends it: to an app on a phone, or as a file on a computer. */
export function ShareButton({ label = "Share", size = "md", className, ...shared }: Shared & { label?: string; size?: ButtonSize; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" size={size} className={className} onClick={() => setOpen(true)}><Icon name="share" size={18} /> {label}</Button>
      {open && <SharePicture shared={shared} onClose={() => setOpen(false)} />}
    </>
  );
}

function SharePicture({ shared, onClose }: { shared: Shared; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const [shot, setShot] = useState<{ file: File; src: string } | "failed" | null>(null);
  const [said, setSaid] = useState("");
  const link = `${location.origin}/?from=friend`;

  useEffect(() => {
    box.current?.showModal();
    let src: string | null = null, gone = false;
    draw(shared).then((blob) => {
      if (gone) return;
      if (!blob) { setShot("failed"); return; }
      src = URL.createObjectURL(blob);
      setShot({ file: new File([blob], "speaking.png", { type: "image/png" }), src });
    }, () => { if (!gone) setShot("failed"); });
    return () => { gone = true; if (src) URL.revokeObjectURL(src); };
  // It is drawn once, when it opens.
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const ready = shot && shot !== "failed" ? shot : null;
  const canSend = !!ready && !!navigator.canShare?.({ files: [ready.file] });
  const send = () => { if (ready) navigator.share({ files: [ready.file], text: `${shared.title}. ${link}` }).then(() => setSaid("Sent."), (e: Error) => { if (e.name !== "AbortError") setSaid("That didn’t work. Save the picture and send it yourself."); }); };
  const save = () => { if (!ready) return; const a = document.createElement("a"); a.href = ready.src; a.download = ready.file.name; a.click(); setSaid("Picture saved."); };
  const copy = () => { navigator.clipboard.writeText(link).then(() => setSaid("Link copied."), () => setSaid(`The link is ${link}`)); };

  return (
    <dialog ref={box} aria-label="Share this" onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
      className="m-auto max-h-[calc(100dvh-1.5rem)] w-[min(27rem,calc(100vw-1.5rem))] overflow-y-auto rounded-[28px] border-2 border-line bg-surface p-0 text-left text-ink backdrop:bg-[rgb(20_12_50/0.55)]">
      <div className="p-4 sm:p-5">
        {shot === "failed" ? <p className="py-6 text-center">The picture couldn’t be made. You can still send the link.</p> : (
          <div className="mx-auto aspect-square w-full max-w-[min(100%,calc(100dvh-15rem))] overflow-hidden rounded-[20px]" style={{ background: PURPLE }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- made in the browser a moment ago */}
            {ready && <img src={ready.src} alt={`${shared.title}. ${shared.note ?? ""}`} className="size-full" />}
          </div>
        )}
        <div className="mt-4 grid gap-3">
          {canSend && <Button size="lg" fullWidth onClick={send}><Icon name="share" size={18} /> Send it</Button>}
          <div className="grid grid-cols-2 gap-3">
            <Button variant={canSend || !ready ? "secondary" : "primary"} size="lg" disabled={!ready} onClick={save}>Save picture</Button>
            <Button variant="secondary" size="lg" onClick={copy}>Copy link</Button>
          </div>
        </div>
        <div className="mt-2 flex min-h-11 items-center justify-between gap-3">
          <p role="status" className="text-ink-muted">{said}</p>
          <button type="button" onClick={() => box.current?.close()} className="min-h-11 px-2 font-bold text-accent-ink underline underline-offset-4">Close</button>
        </div>
      </div>
    </dialog>
  );
}
