/*
 * Uploads the course recordings (public/audio) to the R2 bucket the live site plays them from.
 * A file the bucket already has is not sent again; one recorded again under the same name is, and replaces the old one: run it after every `npm run audio`, and again if it was interrupted.
 * Nothing in the bucket is deleted.
 *
 *   npm run audio:upload -- --status     count what is missing (sends nothing)
 *   npm run audio:upload                 send what is missing
 *   npm run audio:upload -- --limit 20   send at most 20 files
 *
 * Needs R2_ENDPOINT, R2_BUCKET, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY (the npm script loads .env).
 */
import { createHash, createHmac } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const { R2_ENDPOINT, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY } = process.env;
if (!R2_ENDPOINT || !R2_BUCKET || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY) {
  console.error("Set R2_ENDPOINT, R2_BUCKET, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY in .env.");
  process.exit(1);
}
const args = process.argv.slice(2);
const statusOnly = args.includes("--status");
const limit = args.includes("--limit") ? Number(args[args.indexOf("--limit") + 1]) : Infinity;
if (Number.isNaN(limit)) { console.error("--limit needs a number."); process.exit(1); }

const AT_ONCE = 128; // small files: most of the time is waiting for the bucket to answer
const TRIES = 5;
const HEADERS = { "cache-control": "public, max-age=31536000, immutable", "content-type": "audio/mpeg" };
const host = new URL(R2_ENDPOINT).host;
const publicDir = join(dirname(fileURLToPath(import.meta.url)), "..", "public");

const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const hmac = (key, text) => createHmac("sha256", key).update(text).digest();

/** One request to the bucket, signed the way S3 wants it (AWS Signature Version 4). */
function request(method, key, { query = "", body, headers = {} } = {}) {
  const stamp = new Date().toISOString().replace(/[-:]|\.\d{3}/g, "");
  const day = stamp.slice(0, 8);
  const path = `/${R2_BUCKET}${key ? `/${key.split("/").map(encodeURIComponent).join("/")}` : ""}`;
  const hash = sha256(body ?? "");
  const all = { ...headers, host, "x-amz-content-sha256": hash, "x-amz-date": stamp };
  const names = Object.keys(all).sort();
  const signed = names.join(";");
  const canonical = [method, path, query, ...names.map((n) => `${n}:${all[n]}`), "", signed, hash].join("\n");
  const scope = `${day}/auto/s3/aws4_request`;
  const signingKey = ["auto", "s3", "aws4_request"].reduce(hmac, hmac(`AWS4${R2_SECRET_ACCESS_KEY}`, day));
  const signature = hmac(signingKey, ["AWS4-HMAC-SHA256", stamp, scope, sha256(canonical)].join("\n")).toString("hex");
  const sent = { ...all };
  delete sent.host; // fetch sets it itself
  return fetch(`https://${host}${path}${query ? `?${query}` : ""}`, {
    method, body, signal: AbortSignal.timeout(60_000),
    headers: { ...sent, authorization: `AWS4-HMAC-SHA256 Credential=${R2_ACCESS_KEY_ID}/${scope}, SignedHeaders=${signed}, Signature=${signature}` },
  });
}

/** Tries again when the network or the bucket has a bad moment. A refusal (wrong key, no permission) fails at once. */
async function patiently(run) {
  for (let attempt = 1; ; attempt++) {
    let problem;
    try {
      const res = await run();
      if (res.ok) return res;
      problem = new Error(`HTTP ${res.status} ${(await res.text()).match(/<Code>([^<]*)/)?.[1] ?? ""}`.trim());
      if (res.status < 500 && res.status !== 429 && res.status !== 408) problem.final = true;
    } catch (e) {
      problem = e;
    }
    if (problem.final || attempt === TRIES) throw problem;
    await new Promise((r) => setTimeout(r, 300 * 2 ** attempt * (0.5 + Math.random())));
  }
}

/** Every recording of one course already in the bucket, with the MD5 of its contents (its ETag). */
async function listed(prefix) {
  const found = new Map();
  for (let token = ""; ;) {
    const query = [token && `continuation-token=${encodeURIComponent(token)}`, "list-type=2", `prefix=${encodeURIComponent(prefix)}`].filter(Boolean).join("&");
    const xml = await (await patiently(() => request("GET", "", { query }))).text();
    for (const [, item] of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) found.set(item.match(/<Key>([^<]*)/)[1], item.match(/<ETag>[^<]*?([0-9a-f]{32})/)?.[1]);
    token = xml.match(/<NextContinuationToken>([^<]*)/)?.[1] ?? "";
    if (!token) return found;
  }
}

const courses = readdirSync(join(publicDir, "audio"), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
const remote = new Map((await Promise.all(courses.map((c) => listed(`audio/${c}/`)))).flatMap((m) => [...m]));
const local = courses.flatMap((c) => readdirSync(join(publicDir, "audio", c)).filter((f) => f.endsWith(".mp3")).map((f) => {
  const key = `audio/${c}/${f}`;
  const body = readFileSync(join(publicDir, key));
  return { key, size: body.length, md5: createHash("md5").update(body).digest("hex") };
}));
const missing = local.filter((f) => remote.get(f.key) !== f.md5);
const mb = (files) => `${(files.reduce((sum, f) => sum + f.size, 0) / 1e6).toFixed(0)} MB`;
console.log(`${local.length} recordings here (${mb(local)}), ${local.length - missing.length} already in ${R2_BUCKET}, ${missing.length} to send (${mb(missing)}).`);
if (statusOnly || !missing.length) process.exit(0);

const queue = missing.slice(0, limit);
const failed = [];
let sent = 0, next = 0, stop = false;
const started = Date.now();
const report = setInterval(() => console.log(`  ${sent}/${queue.length} sent, ${Math.round(sent / ((Date.now() - started) / 1000))} a second`), 10_000);
await Promise.all(Array.from({ length: Math.min(AT_ONCE, queue.length) }, async () => {
  while (!stop && next < queue.length) {
    const { key } = queue[next++];
    try {
      const body = await readFile(join(publicDir, key));
      await patiently(() => request("PUT", key, { body, headers: HEADERS }));
      sent++;
    } catch (e) {
      failed.push(`${key}: ${e.message}`);
      if (e.final || failed.length >= 50) stop = true; // something is wrong with all of them
    }
  }
}));
clearInterval(report);
console.log(`Sent ${sent} of ${queue.length} in ${Math.round((Date.now() - started) / 1000)} s.`);
if (failed.length) {
  console.error(`${failed.length} failed, e.g. ${failed[0]}\nRun it again to send the rest.`);
  process.exitCode = 1;
}
