import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { COURSES, getCourse } from "../src/lib/course";
import { helpFor, talkScenes, worthFixing, topicsWith } from "../src/lib/talkScenes";
import { askPartner } from "../src/lib/talkClient";

const file = (src: string) => existsSync(new URL(`../public${src}`, import.meta.url));

for (const { meta, scenarios } of COURSES) {
  test(`${meta.language}: every role-play has a scene, and a phrase with its meaning for each goal`, () => {
    for (const s of scenarios) {
      assert.ok(talkScenes[s.id], `${s.id} has no scene in talkScenes.ts`);
      assert.ok(file(talkScenes[s.id].picture.src), `${s.id} has no picture`);
      for (const g of s.goals) assert.ok(s.starters.some((p) => p.goal === g.id), `${s.id}: no phrase for “${g.label}”`);
      for (const p of s.starters) {
        assert.ok(p.es.trim() && p.en.trim(), `${s.id}: a phrase without its meaning`);
        assert.ok(!p.goal || s.goals.some((g) => g.id === p.goal), `${s.id}: “${p.es}” is for a goal that doesn’t exist`);
      }
    }
  });
}

test("open chat: every subject has a picture and an address of its own", () => {
  const topics = topicsWith("Maya");
  assert.equal(new Set(topics.map((t) => t.id)).size, topics.length);
  for (const t of topics) assert.ok(file(t.picture), t.picture);
});

test("stuck: an answer to the question first, then the next goal, never the same thing twice", () => {
  const taxi = getCourse("es").scenarios.find((s) => s.id === "taxi")!;
  const es = (reached: string[], hint: string | null) => helpFor(taxi, reached, hint ? { es: hint, en: "…" } : null).map((x) => x.es);
  assert.deepEqual(es([], null), ["Voy al hotel, por favor", "¿Cuánto cuesta?"]);
  assert.deepEqual(es(["where"], "Sí, está en el centro"), ["Sí, está en el centro", "¿Cuánto cuesta?"]);
  assert.deepEqual(es([], "Al hotel, por favor"), ["Al hotel, por favor", "¿Cuánto cuesta?"]);
  assert.deepEqual(es(["where", "price", "thanks"], null), []);
  assert.deepEqual(helpFor(null, [], { es: "Soy de Londres", en: "I’m from London" }).length, 1);
});

test("after a talk: at most three corrections, each once, old habits first", () => {
  const fix = (tryInstead: string) => ({ youSaid: "x", tryInstead, en: "x", why: "x" });
  const now = ["Uno", "Dos", "uno", "Tres", "Cuatro"].map(fix);
  assert.deepEqual(worthFixing(now, []).map((f) => f.tryInstead), ["Uno", "Dos", "Tres"]);
  assert.deepEqual(worthFixing(now, [fix("cuatro")]).map((f) => f.tryInstead), ["Cuatro", "Uno", "Dos"]);
  assert.deepEqual(worthFixing([], [fix("Uno")]), []);
});

test("asking the partner: words as they come, however the answer is cut up, and what went wrong if not", async (t) => {
  const ask = { course: "es", history: [], said: null, spoken: false, facts: [], topic: "Taxi", done: [] };
  const answer = (body: string | null, status = 200, size = 7) => t.mock.method(globalThis, "fetch", async () => {
    const bytes = new TextEncoder().encode(body ?? "");
    return new Response(new ReadableStream({ start(c) { for (let i = 0; i < bytes.length; i += size) c.enqueue(bytes.slice(i, i + size)); c.close(); } }), { status });
  });
  const go = async () => { const seen: string[] = []; return { seen, r: await askPartner(ask, { signal: new AbortController().signal, onWords: (w) => seen.push(w) }) }; };
  const done = { t: "done", reply: { es: "¿A dónde vamos?", en: "Where are we going?" }, goalsMet: ["where"] };

  answer(`{"t":"es","es":"¿A dónde"}\n${JSON.stringify(done)}\n`);
  const a = await go();
  assert.deepEqual(a.seen, ["¿A dónde"]);
  assert.ok(a.r.ok && a.r.reply.reply.es === "¿A dónde vamos?" && a.r.reply.goalsMet?.[0] === "where");
  answer(JSON.stringify(done)); // the last line has no line break
  assert.ok((await go()).r.ok);
  answer(`{"t":"es","es":"¿A"}\n`); // it broke off
  assert.deepEqual((await go()).r, { ok: false, why: "lost" });
  answer(`{"t":"error","error":"busy"}\n`);
  assert.deepEqual((await go()).r, { ok: false, why: "busy" });
  answer(`{"message":"That is all for today."}`, 429);
  assert.deepEqual((await go()).r, { ok: false, why: "busy", message: "That is all for today." });
  for (const [status, why] of [[401, "sign-in"], [402, "premium"], [503, "down"], [500, "lost"]] as const) { answer("{}", status); assert.equal(((await go()).r as { why?: string }).why, why); }
});
