import { after, test } from "node:test";
import assert from "node:assert/strict";
import { POST } from "../src/app/api/transcribe/route";
import { COURSES } from "../src/lib/course";

/* Safari, Firefox and iPhones send spoken answers to /api/transcribe, so it has to take every course's language. */
const savedKey = process.env.GEMINI_API_KEY;
process.env.GEMINI_API_KEY = "test"; // never used: the audio below is turned away before anything is sent
after(() => { if (savedKey === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = savedKey; });

const send = async (lang: string) => {
  const res = await POST(new Request(`http://localhost/api/transcribe?lang=${lang}`, { method: "POST", headers: { "Content-Type": "audio/wav" }, body: "x" }));
  return { status: res.status, error: ((await res.json()) as { error: string }).error };
};

test("speech to text takes the language of every open course", async () => {
  for (const { meta } of COURSES) {
    const { status, error } = await send(meta.locale);
    assert.equal(status, 400);
    assert.match(error, /isn’t an audio recording/, `${meta.language} (${meta.locale}) got past the language check`);
  }
});

test("speech to text still turns away a language with no course", async () => {
  assert.match((await send("xx-XX")).error, /language isn’t supported/);
});
