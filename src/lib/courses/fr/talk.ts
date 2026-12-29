/** Role-play scenarios for free talk: Maya plays a role, the learner has goals to reach. */
import type { Scenario, TasteLine } from "@/lib/course/types";

/** The example chat shown before free talk opens. */
export const taste: TasteLine[] = [
  { who: "partner", es: "Bonjour! Comment tu t'appelles?", en: "Hi! What’s your name?" },
  { who: "you", es: "Je m'appelle Sam. Je viens de Londres." },
  { who: "partner", es: "Enchantée, Sam! Tu aimes Londres?", en: "Nice to meet you, Sam! Do you like London?" },
];

export const scenarios: Scenario[] = [
  { id: "taxi", title: "Take a taxi", blurb: "Tell the driver where to go", icon: "plane", tint: "var(--tint-blue)", role: "a friendly taxi driver", setting: "The learner gets into your taxi in a French city.",
    goals: [{ id: "where", label: "Say where you want to go" }, { id: "price", label: "Ask how much it costs" }, { id: "thanks", label: "Say thank you and goodbye" }],
    starters: [
      { es: "À l'hôtel, s'il vous plaît", en: "To the hotel, please", goal: "where" },
      { es: "C'est combien?", en: "How much is it?", goal: "price" },
      { es: "Vous pouvez vous arrêter ici, s'il vous plaît?", en: "Can you stop here, please?" },
      { es: "Merci, au revoir", en: "Thank you, goodbye", goal: "thanks" },
    ] },
  { id: "restaurant", title: "Dinner for two", blurb: "Get a table, order, pay", icon: "coffee", tint: "var(--tint-peach)", role: "a waiter in a small bistro", setting: "The learner arrives at your bistro in the evening.",
    goals: [{ id: "table", label: "Ask for a table" }, { id: "order", label: "Order something to eat or drink" }, { id: "bill", label: "Ask for the bill" }],
    starters: [
      { es: "Une table pour deux, s'il vous plaît", en: "A table for two, please", goal: "table" },
      { es: "La carte, s'il vous plaît", en: "The menu, please" },
      { es: "Je voudrais une omelette", en: "I’d like an omelette", goal: "order" },
      { es: "L'addition, s'il vous plaît", en: "The bill, please", goal: "bill" },
    ] },
  { id: "hotel", title: "Hotel check-in", blurb: "Reservation, breakfast, wifi", icon: "key", tint: "var(--tint-lilac)", role: "a hotel receptionist", setting: "The learner arrives at the hotel desk after a long trip.",
    goals: [{ id: "booking", label: "Say you have a reservation" }, { id: "breakfast", label: "Ask what time breakfast is" }, { id: "wifi", label: "Ask for the wifi password" }],
    starters: [
      { es: "J'ai une réservation", en: "I have a reservation", goal: "booking" },
      { es: "Je m'appelle…", en: "My name is…" },
      { es: "Le petit-déjeuner est à quelle heure?", en: "What time is breakfast?", goal: "breakfast" },
      { es: "Quel est le mot de passe du wifi?", en: "What’s the wifi password?", goal: "wifi" },
    ] },
  { id: "pharmacy", title: "At the pharmacy", blurb: "Say what hurts, ask for help", icon: "target", tint: "var(--tint-green)", role: "a kind pharmacist", setting: "The learner comes into your pharmacy feeling unwell.",
    goals: [{ id: "problem", label: "Say what is wrong" }, { id: "medicine", label: "Ask for something to help" }, { id: "price", label: "Ask how much it is" }],
    starters: [
      { es: "J'ai mal à la tête", en: "My head hurts", goal: "problem" },
      { es: "Vous avez quelque chose contre la douleur?", en: "Do you have something for the pain?", goal: "medicine" },
      { es: "C'est combien?", en: "How much is it?", goal: "price" },
      { es: "Merci", en: "Thank you" },
    ] },
  { id: "colleague", title: "Meet a colleague", blurb: "Introduce yourself at work", icon: "briefcase", tint: "var(--tint-blue)", role: "a new colleague on the learner's first day at work", setting: "The learner meets you for the first time.",
    goals: [{ id: "name", label: "Say your name" }, { id: "from", label: "Say where you are from or live" }, { id: "ask", label: "Ask the other person a question" }],
    starters: [
      { es: "Je m'appelle…", en: "My name is…", goal: "name" },
      { es: "Je viens de…", en: "I’m from…", goal: "from" },
      { es: "J'habite à…", en: "I live in…", goal: "from" },
      { es: "Et vous?", en: "And you?", goal: "ask" },
    ] },
  { id: "way", title: "Ask the way", blurb: "Find a place in the city", icon: "chat", tint: "var(--tint-peach)", role: "a helpful passer-by", setting: "The learner stops you on the street, looking lost.",
    goals: [{ id: "ask", label: "Ask where a place is" }, { id: "far", label: "Ask if it is far" }, { id: "thanks", label: "Say thank you" }],
    starters: [
      { es: "Excusez-moi, où est la gare?", en: "Excuse me, where’s the station?", goal: "ask" },
      { es: "C'est loin?", en: "Is it far?", goal: "far" },
      { es: "À droite", en: "To the right" },
      { es: "Merci beaucoup", en: "Thank you very much", goal: "thanks" },
    ] },
];
