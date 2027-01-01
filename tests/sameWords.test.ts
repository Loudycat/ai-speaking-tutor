import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { heardAny, scoreSpeech } from "../src/lib/speechMatch";

/** What Google's speech engine wrote for every recording of each course: [the line, what it wrote]. A few it misheard. */
const real = JSON.parse(readFileSync("tests/data/linesHeard.json", "utf8")) as Record<string, [string, string][]>;
const score = (id: string, line: string, heard: string) => scoreSpeech(line, [heard], id).score;

test("the courses' own recordings pass as the lines they are", () => {
  // Of a hundred recordings, how many get full marks. The rest the engine misheard.
  for (const [id, least] of Object.entries({ es: 99, fr: 98, it: 95, de: 99, "pt-br": 96, "pt-pt": 92, en: 98 })) {
    const full = real[id].filter(([line, heard]) => score(id, line, heard) === 100).length;
    assert.ok(real[id].length > 1000 && full / real[id].length >= least / 100, `${id}: ${full} of ${real[id].length}`);
  }
});

test("the same words written another way count in full", () => {
  for (const [id, line, heard] of [
    ["es", "¿Adónde fuiste?", "¿A dónde fuiste?"], ["es", "¿Hay wifi?", "¿Hay Wi-Fi?"], ["es", "Es ana arroba gmail punto com", "Es ana@gmail.com."],
    ["fr", "Le week-end dernier", "Le weekend dernier"], ["fr", "Je suis fatiguée.", "Je suis fatigué."], ["fr", "Je suis marié / mariée", "Je suis marié."], ["fr", "Tournez à droite", "Tourner à droite"], ["fr", "C'est paul arobase gmail point com", "C'est paul@gmail.com"],
    ["it", "Buonanotte", "Buona notte."], ["it", "È l'una", "È luna."], ["it", "Quant'è in tutto?", "Quanto è in tutto?"],
    ["de", "Am Sonntagmorgen", "Am Sonntag Morgen"], ["de", "Anna at web Punkt de", "Anna@web.de"],
    ["pt-br", "Estou com fome", "Tô com fome"], ["pt-br", "Como ela está?", "Como ela tá?"], ["pt-pt", "Olá, Tiago!", "Olá, Thiago."],
    ["en", "Where's the station?", "Where is the station?"], ["en", "Are you OK?", "Are you okay?"], ["en", "What did you use to do?", "What did you used to do?"], ["en", "My email is sam at gmail dot com", "My email is sam@gmail.com."],
  ]) assert.equal(score(id, line, heard), 100, `${id}: ${line} ← ${heard}`);
  assert.ok(heardAny(["Tô com fome"], ["estou com fome"], "pt-br"));
});

test("a mistake is still a mistake", () => {
  for (const [id, line, heard] of [
    ["en", "What's he like?", "What's she like?"], ["en", "I cooked dinner", "I cook dinner"], ["en", "I've found a new job", "I found a new job"], ["it", "Di dov'è?", "Di dove sei?"], ["it", "nono", "nonno"], ["it", "Ha i capelli corti", "Hai i capelli corti"],
    ["de", "Einen Kaffee, bitte", "Ein Kaffee, bitte"], ["fr", "Tournez à droite", "Tourne à droite"], ["fr", "Je suis petit", "Je suis petite"], ["es", "Tengo un perro", "Tengo un pero"], ["pt-br", "Muito obrigado", "Muito obrigada"], ["pt-br", "Fui de avião", "Foi de avião"],
  ]) assert.ok(score(id, line, heard) < 100, `${id}: ${line} ← ${heard}`);
});
