import { test } from "node:test";
import assert from "node:assert/strict";
import { joinHeard, listenUntilStopped, type ContinuousRecognizer } from "../src/lib/listenUntilStopped";

function fake() {
  let starts = 0;
  const r: ContinuousRecognizer = {
    lang: "", interimResults: false, maxAlternatives: 1, continuous: false, onresult: null, onerror: null, onend: null,
    start: () => { starts++; }, stop: () => {}, abort: () => {},
  };
  const hear = (...stretches: string[][]) => r.onresult?.({ results: stretches.map((s) => s.map((transcript) => ({ transcript }))) });
  return { r, hear, starts: () => starts };
}

test("stretches are joined, with each guess kept", () => {
  assert.deepEqual(joinHeard([["quiero", "quiere"], [" un café"]]), ["quiero un café", "quiere un café"]);
  assert.deepEqual(joinHeard([]), []);
});

test("a stretch repeated and grown (Android) counts once", () => {
  assert.deepEqual(joinHeard([["quiero"], ["quiero un"], ["quiero un café"]]), ["quiero un café"]);
  assert.deepEqual(joinHeard([["no"], ["nosotros"]]), ["no nosotros"]);
});

test("a pause doesn't end the answer: it listens on until stop()", async () => {
  const { r, hear, starts } = fake();
  const l = listenUntilStopped(r, "es-ES", 30_000);
  hear(["hola"]);
  r.onend?.(); // the browser gave up at a pause
  assert.equal(starts(), 2);
  r.onerror?.({ error: "no-speech" });
  r.onend?.();
  assert.equal(starts(), 3);
  hear(["me llamo Ana"]);
  l.stop();
  hear(["me llamo Ana García"]); // the last words arrive after the tap
  r.onend?.();
  assert.deepEqual(await l.done, { heard: ["hola me llamo Ana García"] });
  assert.equal(starts(), 3);
});

test("stop() still finishes if the browser never reports the end", async () => {
  const { r, hear } = fake();
  const l = listenUntilStopped(r, "es-ES", 30_000);
  hear(["hola"]);
  l.stop();
  assert.deepEqual(await l.done, { heard: ["hola"] });
});

test("it ends by itself at the longest length", async () => {
  const { r, hear } = fake();
  const l = listenUntilStopped(r, "es-ES", 20);
  hear(["hola"]);
  r.stop = () => r.onend?.();
  assert.deepEqual(await l.done, { heard: ["hola"] });
});

test("a blocked microphone, leaving, and a recogniser that won't stay on all end it", async () => {
  const a = fake();
  const blocked = listenUntilStopped(a.r, "es-ES", 30_000);
  a.r.onerror?.({ error: "not-allowed" });
  a.r.onend?.();
  assert.deepEqual(await blocked.done, { error: "not-allowed" });
  assert.equal(a.starts(), 1);

  const b = fake();
  const left = listenUntilStopped(b.r, "es-ES", 30_000);
  b.hear(["hola"]);
  left.abort();
  b.r.onend?.();
  assert.deepEqual(await left.done, { error: "aborted" });
  assert.equal(b.starts(), 1);

  const c = fake();
  const dead = listenUntilStopped(c.r, "es-ES", 30_000);
  for (let i = 0; i < 3; i++) c.r.onend?.();
  assert.deepEqual(await dead.done, { error: "start-failed" });
});
