import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { knowsKanji } from "../src/lib/jaKanji";
import { fitsPattern, heardAny, scoreSpeech } from "../src/lib/speechMatch";
import { heardWord } from "../src/lib/soundRound";

/** What Google's speech engine wrote for the recordings of the Japanese course: [the line, what it wrote]. A few it misheard. */
const real = JSON.parse(readFileSync("tests/data/japaneseHeard.json", "utf8")) as [string, string][];
const score = (line: string, heard: string) => scoreSpeech(line, [heard], "ja").score;

test("the course's own recordings pass as the lines they are", () => {
  const failed = real.filter(([line, heard]) => score(line, heard) < 80);
  assert.ok(real.length > 1200);
  assert.ok(failed.length <= 30, failed.map(([line, heard]) => `${line} → ${heard}`).join("\n"));
});

test("every kanji the engine wrote can be read", () => {
  // Not real words: a name it made up.
  const unread = real.filter(([, heard]) => !knowsKanji(heard.replace("渡郎", "")));
  assert.deepEqual(unread.map(([, heard]) => heard), []);
});

test("a kanji with several readings is read the way the line needs", () => {
  for (const [line, heard] of [["Nan desu ka?", "何ですか?"], ["Nani o taberu?", "何を食べる?"], ["Kyō wa nangatsu nannichi desu ka?", "今日は何月何日ですか?"], ["Amerikajin desu.", "アメリカ人です。"], ["Ii hito desu.", "いい人です。"], ["Uchi e kaerimasu.", "家へ帰ります。"], ["Ie wa hiroi desu.", "家は広いです。"], ["Aka no hō ga ii desu.", "赤の方がいいです。"], ["Konnichiwa.", "今日は。"], ["Dewa, mata.", "ではまた。"], ["Koko de wa tabete wa ikemasen.", "ここでは食べてはいけません。"]])
    assert.equal(score(line, heard), 100, `${line} ← ${heard}`);
});

test("another word is still another word", () => {
  for (const [line, heard] of [["Itsu ikimasu ka?", "何時に行きますか?"], ["Hima desu.", "お願いします。"], ["Ima desu.", "すみませんです。"], ["Rokuji ni nemasu.", "6時に起きます。"], ["Ocha o nomimasu.", "お茶を買います。"], ["Haha desu.", "父です。"], ["Migi desu.", "左です。"]])
    assert.ok(score(line, heard) < 100, `${line} ← ${heard}`);
  for (const [word, heard] of [["kite", "切手"], ["kitte", "来て"], ["tori", "通り"], ["toori", "鳥"], ["saka", "作家"], ["sakka", "坂"], ["kinen", "禁煙"], ["kin'en", "記念"]])
    assert.ok(!heardWord([heard], word, false, {}, "ja"), `${word} ← ${heard}`);
  for (const [word, heard] of [["kite", "来て"], ["kitte", "切手"], ["tori", "鳥"], ["toori", "通り"], ["kin'en", "禁煙"]])
    assert.ok(heardWord([heard], word, false, {}, "ja"), `${word} ← ${heard}`);
});

test("free answers are read too, and quickly", () => {
  assert.ok(heardAny(["アメリカ人です"], ["amerikajin"], "ja"));
  assert.ok(fitsPattern(["私は6時に起きます"], ["_ ni okimasu"], "ja"));
  assert.ok(!heardAny(["何時に行きますか"], ["itsu"], "ja"));
  const keys = Array.from({ length: 180 }, (_, i) => `nihongo o benkyō shimasu x${i}`), began = performance.now();
  heardAny(["私は毎日6時に起きます", "私は毎日日本語を勉強します", "今日は暑いです", "友達と映画を見ました"], keys, "ja");
  assert.ok(performance.now() - began < 1500);
});
