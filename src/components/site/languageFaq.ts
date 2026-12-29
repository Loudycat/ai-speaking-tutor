import { courseName, type Course } from "@/lib/course";
import type { QA } from "./Site";

/** What people ask before starting a language, answered from the course itself, so an answer can't go out of date. */
export function languageFaq(course: Course): QA[] {
  const { meta, units, drills } = course;
  const name = courseName(meta), lessons = units.reduce((n, u) => n + u.lessons.length, 0);
  const sounds = drills.filter((d) => d.level !== "Challenge").map((d) => d.title);
  const list = (items: string[]) => new Intl.ListFormat("en-GB").format(items);
  return [
    meta.id === "ja"
      ? ["Do I have to learn to read Japanese first?", "No. The lessons are written in our letters (romaji), so you can speak from the first day. A chart with every kana and its sound runs beside the units, for when you want it."]
      : [`Which ${meta.language.replace(/ \(.*/, "")} will I learn?`, `The one spoken in ${meta.variety}. Each unit’s guidebook also shows what you’ll hear differently in ${meta.teach.otherVariety}.`],
    ["How long does the course take?", `It has ${lessons} lessons in ${units.length} units. With one lesson a day, that is about ${Math.round(lessons / 30.4)} months.`],
    ["How far will I get?", `To about level A2: you can get by in everyday talk, on subjects such as ${list([units[1], units[6], units[10]].map((u) => `“${u.title}”`))}. No app makes you fluent on its own, so talk to people as soon as you dare.`],
    [`What is hard to say in ${name}?`, `These sounds get extra practice: ${sounds.join("; ")}. The Sound clinic trains one sound at a time: you hear the difference, say the word, and compare your voice with the recording.`],
    ...(meta.id === "en" ? [["Are the explanations in my language?", "Not yet. They are in simple English."] as QA] : []),
    ["Is it free?", "Yes. Try 2 lessons without an account, then create a free account for the whole course. No card needed. Premium adds free talk with an AI partner."],
  ];
}
