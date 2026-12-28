/** Role-play scenarios for free talk: Mio plays a role, the learner has goals to reach. */
import type { Scenario, TasteLine } from "@/lib/course/types";

/** The example chat shown before free talk opens. */
export const taste: TasteLine[] = [
  { who: "partner", es: "Konnichiwa! Onamae wa nan desu ka", en: "Hello! What's your name?" },
  { who: "you", es: "Watashi wa Sam desu. Rondon kara kimashita." },
  { who: "partner", es: "Hajimemashite, Sam-san! Rondon wa dō desu ka", en: "Nice to meet you, Sam! How is London?" },
];

export const scenarios: Scenario[] = [
  { id: "taxi", title: "Take a taxi", blurb: "Tell the driver where to go", icon: "plane", tint: "var(--tint-blue)", role: "a friendly taxi driver", setting: "The learner gets into your taxi in a Japanese city.",
    goals: [{ id: "where", label: "Say where you want to go" }, { id: "price", label: "Ask how much it costs" }, { id: "thanks", label: "Say thank you and goodbye" }],
    starters: [
      { es: "Hoteru made onegaishimasu", en: "To the hotel, please", goal: "where" },
      { es: "Ikura desu ka", en: "How much is it?", goal: "price" },
      { es: "Koko de ii desu", en: "Here is fine" },
      { es: "Arigatō gozaimasu", en: "Thank you", goal: "thanks" },
    ] },
  { id: "restaurant", title: "Dinner for two", blurb: "Get a table, order, pay", icon: "coffee", tint: "var(--tint-peach)", role: "a waiter in a small izakaya", setting: "The learner arrives at your restaurant in the evening.",
    goals: [{ id: "table", label: "Ask for a table" }, { id: "order", label: "Order something to eat or drink" }, { id: "bill", label: "Ask for the bill" }],
    starters: [
      { es: "Futari desu", en: "There are two of us", goal: "table" },
      { es: "Osusume wa nan desu ka", en: "What do you recommend?" },
      { es: "Biiru o kudasai", en: "A beer, please", goal: "order" },
      { es: "Okaikei o onegaishimasu", en: "The bill, please", goal: "bill" },
    ] },
  { id: "hotel", title: "Hotel check-in", blurb: "Reservation, breakfast, wifi", icon: "key", tint: "var(--tint-lilac)", role: "a hotel receptionist", setting: "The learner arrives at the hotel desk after a long trip.",
    goals: [{ id: "booking", label: "Say you have a reservation" }, { id: "breakfast", label: "Ask what time breakfast is" }, { id: "wifi", label: "Ask for the wifi password" }],
    starters: [
      { es: "Yoyaku shite imasu", en: "I have a reservation", goal: "booking" },
      { es: "Watashi wa ... desu", en: "I’m…" },
      { es: "Asagohan wa nanji desu ka", en: "What time is breakfast?", goal: "breakfast" },
      { es: "Wai-fai no pasuwaado wa nan desu ka", en: "What’s the wifi password?", goal: "wifi" },
    ] },
  { id: "pharmacy", title: "At the pharmacy", blurb: "Say what hurts, ask for help", icon: "target", tint: "var(--tint-green)", role: "a kind pharmacist", setting: "The learner comes into your pharmacy feeling unwell.",
    goals: [{ id: "problem", label: "Say what is wrong" }, { id: "medicine", label: "Ask for something to help" }, { id: "price", label: "Ask how much it is" }],
    starters: [
      { es: "Atama ga itai desu", en: "My head hurts", goal: "problem" },
      { es: "Nodo ga itai desu", en: "My throat hurts", goal: "problem" },
      { es: "Kusuri o kudasai", en: "Some medicine, please", goal: "medicine" },
      { es: "Ikura desu ka", en: "How much is it?", goal: "price" },
    ] },
  { id: "colleague", title: "Meet a colleague", blurb: "Introduce yourself at work", icon: "briefcase", tint: "var(--tint-blue)", role: "a new colleague on the learner's first day at work", setting: "The learner meets you for the first time.",
    goals: [{ id: "name", label: "Say your name" }, { id: "from", label: "Say where you are from or live" }, { id: "ask", label: "Ask the other person a question" }],
    starters: [
      { es: "Hajimemashite", en: "Nice to meet you" },
      { es: "Watashi wa ... desu", en: "I’m…", goal: "name" },
      { es: "Igirisu kara kimashita", en: "I’m from the UK", goal: "from" },
      { es: "Onamae wa nan desu ka", en: "What’s your name?", goal: "ask" },
    ] },
  { id: "way", title: "Ask the way", blurb: "Find a place in the city", icon: "chat", tint: "var(--tint-peach)", role: "a helpful passer-by", setting: "The learner stops you on the street, looking lost.",
    goals: [{ id: "ask", label: "Ask where a place is" }, { id: "far", label: "Ask if it is far" }, { id: "thanks", label: "Say thank you" }],
    starters: [
      { es: "Sumimasen, eki wa doko desu ka", en: "Excuse me, where’s the station?", goal: "ask" },
      { es: "Tōi desu ka", en: "Is it far?", goal: "far" },
      { es: "Migi desu ka", en: "Is it to the right?" },
      { es: "Arigatō gozaimasu", en: "Thank you", goal: "thanks" },
    ] },
];
