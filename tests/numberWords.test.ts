import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fitsPattern, heardAny, scoreSpeech, soundsSame } from "../src/lib/speechMatch";

const score = (target: string, heard: string) => scoreSpeech(target, [heard]).score;

/** What Google's speech engine wrote for our own recordings: [course, the line, what it wrote]. A few it misheard. */
const real = JSON.parse(readFileSync("tests/data/numbersHeard.json", "utf8")) as [string, string, string][];

test("real transcripts with digits pass as the lines they are", () => {
  const latin = real.filter(([id]) => id !== "ja"), failed = latin.filter(([id, line, heard]) => scoreSpeech(line, [heard], id).score < 80);
  assert.ok(latin.length > 350);
  assert.ok(failed.length <= 12, failed.map(([, line, heard]) => `${line} → ${heard} (${score(line, heard)})`).join("\n"));
});

test("a number counts however it is written", () => {
  for (const [line, heard] of [
    ["It's four forty-five", "It's 4:45."], ["It's a quarter to five", "It's 4:45"], ["Half past nine", "9:30"], ["My birthday is on March tenth", "My birthday is on March 10th."], ["My number is five five five, one two three four", "My number is 555-1234."],
    ["Son las cinco y media", "Son las 5:30."], ["Son las seis menos cuarto", "Son las 5:45"], ["Mi hermana tiene veintiún años", "Mi hermana tiene 21 años"],
    ["Il est huit heures et demie", "Il est 8h30"], ["Ma mère a soixante-douze ans", "Ma mère a 72 ans"], ["Quatre-vingt-dix", "90"],
    ["Sono le otto e mezza", "Sono le 8:30"], ["Due euro e cinquanta", "€2,50"], ["Tre tre sette, otto nove, dodici, venti.", "337891220"],
    ["Es ist halb vier", "Es ist 3:30 Uhr"], ["Drei Euro fünfzig", "3,50 €"], ["Die erste Straße links", "Die 1. Straße links"],
    ["São doze reais", "São R$ 12."], ["São três euros e vinte", "São 3,20 €."], ["Às sete e meia", "às 7:30"],
    ["Hyakugojuu en desu.", "150円です。"], ["Ima yoji han desu.", "今4時半です。"], ["Hitori desu.", "1人です。"], ["Futatsu kudasai.", "二つください。"], ["Gofun desu.", "5分です。"],
  ]) assert.equal(score(line, heard), 100, `${line} ← ${heard}`);
});

test("the other way round too: a line written with digits, heard in words", () => {
  assert.equal(score("Il est 8h30", "il est huit heures trente"), 100);
  assert.equal(score("Zimmer 12", "Zimmer zwölf"), 100);
});

test("a wrong number is still wrong", () => {
  for (const [line, heard, word] of [["It's four forty-five", "It's 4:50", "forty-five"], ["Son seis euros", "Son 7 €", "seis"], ["Ça fait douze euros", "Ça fait 2 €", "douze"], ["São duas horas", "São 3 horas", "duas"], ["Es ist halb vier", "Es ist 4:30", "halb"], ["Yoji desu.", "5時です。", "Yoji"], ["Gohyaku en desu.", "600円です。", "Gohyaku"]])
    assert.ok(scoreSpeech(line, [heard]).words.some((w) => w.word === word && !w.heard), `${line} ← ${heard}`);
});

test("free answers understand digits, and what was heard is shown as it was written", () => {
  assert.ok(heardAny(["Mesa para 4, por favor"], ["cuatro"]));
  assert.ok(!heardAny(["Mesa para 14"], ["cuatro"]));
  assert.ok(fitsPattern(["Tengo 2 hermanos"], ["tengo dos hermanos"]));
  assert.ok(soundsSame("I get up at 7", "I get up at seven", "en"));
  assert.equal(scoreSpeech("It's four dollars", ["It's $4."]).heard, "It's $4.");
});

/** Found by going through every course by hand: [course, the line, how it was written down]. */
const cases = JSON.parse(readFileSync("tests/data/numberCases.json", "utf8")) as Record<"right" | "wrong", [string, string, string][]>;

test("every way of writing a time, a price or an amount counts in its own course", () => {
  for (const [id, line, heard] of cases.right) assert.equal(scoreSpeech(line, [heard], id).score, 100, `${id}: ${line} ← ${heard}`);
});

test("another time, price or amount never counts in full", () => {
  for (const [id, line, heard] of cases.wrong) assert.ok(scoreSpeech(line, [heard], id).score < 100, `${id}: ${line} ← ${heard}`);
});

test("free answers open up times", () => {
  assert.ok(fitsPattern(["À 7h."], ["a _ heures"], "fr"));
  assert.ok(fitsPattern(["Il est 8h30"], ["il est _ heures"], "fr"));
  assert.ok(heardAny(["À 7h."], ["heures"], "fr"));
});

test("no text can break it, and a question with many answers is still quick", () => {
  for (const id of ["es", "fr", "it", "de", "pt-br", "en", "ja", undefined])
    for (const heard of ["1.500 personas", "3,000円です。", "Grazie 1,000", "$2,000", "1.000.000", "0,172", "R$ 1.500", "9".repeat(60), "25:99", "0:00", "½", "€", "12/", "2.000.000,55 €", "0.º"])
      for (const line of ["Un euro", "Ichi en", "It's one"]) { scoreSpeech(line, [heard], id); heardAny([heard], [line], id); }
  const keys = Array.from({ length: 180 }, (_, i) => `ich bin nummer x${i}`), began = performance.now();
  heardAny(["Ich bin 25 Jahre alt", "Ich bin 25", "Ich bin 25 Jahre", "Bin 25 Jahre alt"], keys, "de");
  assert.ok(performance.now() - began < 1000);
});
