import { test } from "node:test";
import assert from "node:assert/strict";
import { POST } from "../src/app/api/transcribe/route";
import { COURSES } from "../src/lib/course";

process.env.GEMINI_API_KEY ??= "not-used";
/** Sends something that isn't audio: a language we know is turned away for that (415), an unknown one for its language (400). */
const ask = async (lang: string) => (await POST(new Request(`http://localhost/api/transcribe?lang=${lang}`, { method: "POST", headers: { "Content-Type": "text/plain" }, body: "x" }))).status;

test("the server listens in every course's language", async () => {
  for (const { meta } of COURSES) assert.equal(await ask(meta.locale), 415, meta.locale);
  assert.equal(await ask("xx-XX"), 400);
});
