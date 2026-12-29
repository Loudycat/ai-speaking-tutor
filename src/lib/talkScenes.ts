import type { Scenario, Starter, Voice } from "@/lib/course";
import { scoreSpeech } from "@/lib/speechMatch";
import type { Fix } from "@/lib/talkStore";

/* What a talk looks like: the place and the person of each role-play (every course has the same six), and the subjects of an open chat. */

export type TalkScene = { picture: { src: string; w: number; h: number }; voice: Voice; /** Where the learner is. */ place: string; /** Who they talk to. */ them: string; /** The offer to play it again. */ again: string };

const pic = (id: string, w: number, h: number) => ({ src: `/talk/${id}.webp`, w, h });
export const talkScenes: Record<string, TalkScene> = {
  taxi: { picture: pic("taxi", 477, 400), voice: "sunny", place: "You get into a taxi", them: "The driver", again: "Same taxi, once more?" },
  restaurant: { picture: pic("restaurant", 480, 360), voice: "pip", place: "You walk into a restaurant", them: "The waiter", again: "Same restaurant, once more?" },
  hotel: { picture: pic("hotel", 395, 400), voice: "momo", place: "You arrive at your hotel", them: "The receptionist", again: "Same hotel, once more?" },
  pharmacy: { picture: pic("pharmacy", 407, 400), voice: "maya", place: "You walk into a pharmacy", them: "The pharmacist", again: "Same pharmacy, once more?" },
  colleague: { picture: pic("colleague", 480, 356), voice: "momo", place: "You meet a new colleague", them: "Your colleague", again: "Meet them once more?" },
  way: { picture: pic("way", 480, 349), voice: "pip", place: "You’re lost in the city", them: "The passer-by", again: "Same street, once more?" },
};

/** `about` is what the AI partner is told. */
export type Topic = { id: string; about: string; label: string; blurb: string; picture: string };
export const topicsWith = (partner: string): Topic[] => [
  { id: "yourself", about: "Introduce yourself", label: "Introduce yourself", blurb: "Name, where you’re from, what you do", picture: "/illustrations/unit-hello.webp" },
  { id: "food", about: "Order food and drinks", label: "Café and food", blurb: "Order, pay, say what you like", picture: "/illustrations/unit-cafe.webp" },
  { id: "day", about: "My day", label: "My day", blurb: "Your routine and work", picture: "/illustrations/unit-11.webp" },
  { id: "family", about: "Family and friends", label: "Family and friends", blurb: "Talk about the people in your life", picture: "/illustrations/unit-7.webp" },
  { id: "travel", about: "Travel", label: "Travel", blurb: "Directions, hotels, plans for a trip", picture: "/illustrations/unit-20.webp" },
  { id: "surprise", about: "Anything you like", label: "Surprise me", blurb: `${partner} picks something easy`, picture: "/illustrations/unit-25.webp" },
];

type Say = Pick<Starter, "es" | "en">;
/** Two things to say when stuck: an answer to what was just asked, and a way to the next goal. Never the same thing twice. */
export function helpFor(scenario: Scenario | null, reached: string[], hint: Say | null): Say[] {
  const next = (scenario?.goals ?? []).filter((g) => !reached.includes(g.id)).flatMap((g) => scenario!.starters.filter((s) => s.goal === g.id));
  const out: Say[] = [];
  for (const s of [...(hint ? [hint] : []), ...next]) if (!out.some((o) => scoreSpeech(o.es, [s.es]).score >= 60 || scoreSpeech(s.es, [o.es]).score >= 60)) out.push(s);
  return out.slice(0, 2);
}

/** At most this many corrections after a talk: more than that and none of them sticks. */
export const MAX_FIXES = 3;
/** The corrections to work on after a talk, first the ones that came up in earlier talks too. */
export function worthFixing(now: Fix[], before: Fix[]): Fix[] {
  const key = (f: Fix) => f.tryInstead.toLowerCase();
  const seen = (f: Fix) => before.filter((b) => key(b) === key(f)).length;
  return now.filter((f, i) => now.findIndex((x) => key(x) === key(f)) === i).sort((a, b) => seen(b) - seen(a)).slice(0, MAX_FIXES);
}
