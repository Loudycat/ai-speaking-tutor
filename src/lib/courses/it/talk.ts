/** Role-play scenarios for free talk: Giulia plays a role, the learner has goals to reach. */
import type { Scenario, TasteLine } from "@/lib/course/types";

/** The example chat shown before free talk opens. */
export const taste: TasteLine[] = [
  { who: "partner", es: "Ciao! Come ti chiami?", en: "Hi! What's your name?" },
  { who: "you", es: "Mi chiamo Sam. Sono di Londra." },
  { who: "partner", es: "Piacere, Sam! Ti piace Londra?", en: "Nice to meet you, Sam! Do you like London?" },
];

export const scenarios: Scenario[] = [
  { id: "taxi", title: "Take a taxi", blurb: "Tell the driver where to go", icon: "plane", tint: "var(--tint-blue)", role: "a friendly taxi driver", setting: "The learner gets into your taxi in an Italian city.",
    goals: [{ id: "where", label: "Say where you want to go" }, { id: "price", label: "Ask how much it costs" }, { id: "thanks", label: "Say thank you and goodbye" }],
    starters: [
      { es: "In albergo, per favore", en: "To the hotel, please", goal: "where" },
      { es: "Quanto costa?", en: "How much does it cost?", goal: "price" },
      { es: "Si può fermare qui, per favore?", en: "Can you stop here, please?" },
      { es: "Grazie, arrivederci", en: "Thank you, goodbye", goal: "thanks" },
    ] },
  { id: "restaurant", title: "Dinner for two", blurb: "Get a table, order, pay", icon: "coffee", tint: "var(--tint-peach)", role: "a waiter in a small trattoria", setting: "The learner arrives at your trattoria in the evening.",
    goals: [{ id: "table", label: "Ask for a table" }, { id: "order", label: "Order something to eat or drink" }, { id: "bill", label: "Ask for the bill" }],
    starters: [
      { es: "Un tavolo per due, per favore", en: "A table for two, please", goal: "table" },
      { es: "Il menù, per favore", en: "The menu, please" },
      { es: "Vorrei una pizza margherita", en: "I’d like a margherita pizza", goal: "order" },
      { es: "Il conto, per favore", en: "The bill, please", goal: "bill" },
    ] },
  { id: "hotel", title: "Hotel check-in", blurb: "Reservation, breakfast, wifi", icon: "key", tint: "var(--tint-lilac)", role: "a hotel receptionist", setting: "The learner arrives at the hotel desk after a long trip.",
    goals: [{ id: "booking", label: "Say you have a reservation" }, { id: "breakfast", label: "Ask what time breakfast is" }, { id: "wifi", label: "Ask for the wifi password" }],
    starters: [
      { es: "Ho una prenotazione", en: "I have a reservation", goal: "booking" },
      { es: "Mi chiamo…", en: "My name is…" },
      { es: "A che ora è la colazione?", en: "What time is breakfast?", goal: "breakfast" },
      { es: "Qual è la password del wifi?", en: "What’s the wifi password?", goal: "wifi" },
    ] },
  { id: "pharmacy", title: "At the pharmacy", blurb: "Say what hurts, ask for help", icon: "target", tint: "var(--tint-green)", role: "a kind pharmacist", setting: "The learner comes into your pharmacy feeling unwell.",
    goals: [{ id: "problem", label: "Say what is wrong" }, { id: "medicine", label: "Ask for something to help" }, { id: "price", label: "Ask how much it is" }],
    starters: [
      { es: "Ho mal di testa", en: "I have a headache", goal: "problem" },
      { es: "Avete qualcosa per il mal di gola?", en: "Do you have something for a sore throat?", goal: "medicine" },
      { es: "Quanto costa?", en: "How much does it cost?", goal: "price" },
      { es: "Grazie", en: "Thank you" },
    ] },
  { id: "colleague", title: "Meet a colleague", blurb: "Introduce yourself at work", icon: "briefcase", tint: "var(--tint-blue)", role: "a new colleague on the learner's first day at work", setting: "The learner meets you for the first time.",
    goals: [{ id: "name", label: "Say your name" }, { id: "from", label: "Say where you are from or live" }, { id: "ask", label: "Ask the other person a question" }],
    starters: [
      { es: "Mi chiamo…", en: "My name is…", goal: "name" },
      { es: "Sono di…", en: "I’m from…", goal: "from" },
      { es: "Abito a…", en: "I live in…", goal: "from" },
      { es: "E Lei?", en: "And you?", goal: "ask" },
    ] },
  { id: "way", title: "Ask the way", blurb: "Find a place in the city", icon: "chat", tint: "var(--tint-peach)", role: "a helpful passer-by", setting: "The learner stops you on the street, looking lost.",
    goals: [{ id: "ask", label: "Ask where a place is" }, { id: "far", label: "Ask if it is far" }, { id: "thanks", label: "Say thank you" }],
    starters: [
      { es: "Scusi, dov'è la stazione?", en: "Excuse me, where’s the station?", goal: "ask" },
      { es: "È lontano?", en: "Is it far?", goal: "far" },
      { es: "A destra", en: "To the right" },
      { es: "Grazie mille", en: "Thank you very much", goal: "thanks" },
    ] },
];
