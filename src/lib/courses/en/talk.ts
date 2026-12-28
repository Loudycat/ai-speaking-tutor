/** Role-play scenarios for free talk: Emma plays a role, the learner has goals to reach. */
import type { Scenario, TasteLine } from "@/lib/course/types";

/** The example chat shown before free talk opens. */
export const taste: TasteLine[] = [
  { who: "partner", es: "Hi! What's your name?", en: "Hi! What's your name?" },
  { who: "you", es: "My name is Sam. I'm from Madrid." },
  { who: "partner", es: "Nice to meet you, Sam! Do you like Madrid?", en: "Nice to meet you, Sam! Do you like Madrid?" },
];

export const scenarios: Scenario[] = [
  { id: "taxi", title: "Take a taxi", blurb: "Tell the driver where to go", icon: "plane", tint: "var(--tint-blue)", role: "a friendly taxi driver", setting: "The learner gets into your taxi in an American city.",
    goals: [{ id: "where", label: "Say where you want to go" }, { id: "price", label: "Ask how much it costs" }, { id: "thanks", label: "Say thank you and goodbye" }],
    starters: [
      { es: "To the airport, please", en: "You want to go to the airport", goal: "where" },
      { es: "How much is it?", en: "You ask the price", goal: "price" },
      { es: "Could you stop here, please?", en: "You want to get out here" },
      { es: "Thank you, goodbye", en: "You say thanks and leave", goal: "thanks" },
    ] },
  { id: "restaurant", title: "Dinner for two", blurb: "Get a table, order, pay", icon: "coffee", tint: "var(--tint-peach)", role: "a waiter in a small restaurant", setting: "The learner arrives at your restaurant in the evening.",
    goals: [{ id: "table", label: "Ask for a table" }, { id: "order", label: "Order something to eat or drink" }, { id: "bill", label: "Ask for the check" }],
    starters: [
      { es: "A table for two, please", en: "There are two of you", goal: "table" },
      { es: "Could I see the menu?", en: "You want to see what there is" },
      { es: "I'd like some soup", en: "You want soup", goal: "order" },
      { es: "The check, please", en: "You want to pay", goal: "bill" },
    ] },
  { id: "hotel", title: "Hotel check-in", blurb: "Reservation, breakfast, wifi", icon: "key", tint: "var(--tint-lilac)", role: "a hotel receptionist", setting: "The learner arrives at the hotel desk after a long trip.",
    goals: [{ id: "booking", label: "Say you have a reservation" }, { id: "breakfast", label: "Ask what time breakfast is" }, { id: "wifi", label: "Ask for the wifi password" }],
    starters: [
      { es: "I have a reservation", en: "You booked a room before", goal: "booking" },
      { es: "My name is...", en: "You say who you are" },
      { es: "What time is breakfast?", en: "You ask when you can eat", goal: "breakfast" },
      { es: "What's the wifi password?", en: "You want to go online", goal: "wifi" },
    ] },
  { id: "pharmacy", title: "At the pharmacy", blurb: "Say what hurts, ask for help", icon: "target", tint: "var(--tint-green)", role: "a kind pharmacist", setting: "The learner comes into your pharmacy feeling unwell.",
    goals: [{ id: "problem", label: "Say what is wrong" }, { id: "medicine", label: "Ask for something to help" }, { id: "price", label: "Ask how much it is" }],
    starters: [
      { es: "I have a headache", en: "Your head hurts", goal: "problem" },
      { es: "Do you have something for a sore throat?", en: "You want medicine for your throat", goal: "medicine" },
      { es: "How much is it?", en: "You ask the price", goal: "price" },
      { es: "Thank you", en: "You say thanks" },
    ] },
  { id: "colleague", title: "Meet a colleague", blurb: "Introduce yourself at work", icon: "briefcase", tint: "var(--tint-blue)", role: "a new colleague on the learner's first day at work", setting: "The learner meets you for the first time.",
    goals: [{ id: "name", label: "Say your name" }, { id: "from", label: "Say where you are from or live" }, { id: "ask", label: "Ask the other person a question" }],
    starters: [
      { es: "My name is...", en: "You say who you are", goal: "name" },
      { es: "I'm from...", en: "You say your country or city", goal: "from" },
      { es: "I live in...", en: "You say where your home is", goal: "from" },
      { es: "And you?", en: "You ask the same question back", goal: "ask" },
    ] },
  { id: "way", title: "Ask the way", blurb: "Find a place in the city", icon: "chat", tint: "var(--tint-peach)", role: "a helpful passer-by", setting: "The learner stops you on the street, looking lost.",
    goals: [{ id: "ask", label: "Ask where a place is" }, { id: "far", label: "Ask if it is far" }, { id: "thanks", label: "Say thank you" }],
    starters: [
      { es: "Excuse me, where's the station?", en: "You are looking for the station", goal: "ask" },
      { es: "Is it far?", en: "You ask if it is a long way", goal: "far" },
      { es: "Turn right", en: "Go to the right side" },
      { es: "Thank you very much", en: "You say a big thank you", goal: "thanks" },
    ] },
];
