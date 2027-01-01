import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createECDH } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { launchReport, pushKeysMatch, type Database, type Item } from "@/lib/admin/launch";
import { TABLES } from "@/lib/admin/tables";
import { POST } from "@/app/api/admin/launch/route";
import { check, firstClips, merge, show, siteFrom } from "../scripts/launch-check.mjs";
import { migrationFiles } from "../scripts/migrationFiles.mjs";

const SITE = "https://app.example";

/* ---------- pretend settings, database and services ---------- */

const pair = () => { const e = createECDH("prime256v1"); e.generateKeys(); return { pub: e.getPublicKey("base64url"), priv: e.getPrivateKey().toString("base64url").padStart(43, "A") }; };
const keys = pair();
const GOOD: Record<string, string> = {
  DATABASE_URL: "postgresql://pretend", BETTER_AUTH_SECRET: "s".repeat(40), BETTER_AUTH_URL: SITE, ADMIN_EMAILS: "owner@app.example", CRON_SECRET: "cron-secret",
  GEMINI_API_KEY: "gem-KEY", ANTHROPIC_API_KEY: "ant-KEY", GEMINI_PRICE_IN: "1", GEMINI_PRICE_OUT: "2",
  GOOGLE_CLIENT_ID: "1.apps.googleusercontent.com", GOOGLE_CLIENT_SECRET: "goo-KEY", AZURE_SPEECH_KEY: "az-KEY", AZURE_SPEECH_REGION: "westeurope",
  RESEND_API_KEY: "re_KEY", EMAIL_FROM: "Loudycat <hello@mail.example>", NEXT_PUBLIC_VAPID_PUBLIC_KEY: keys.pub, VAPID_PRIVATE_KEY: keys.priv, VAPID_SUBJECT: "mailto:a@app.example",
  POLAR_ACCESS_TOKEN: "pol-KEY", POLAR_WEBHOOK_SECRET: "hook-KEY", POLAR_PRODUCT_MONTHLY: "m", POLAR_PRODUCT_YEARLY: "y", POLAR_SERVER: "production",
};
const TOUCHED = [...Object.keys(GOOD), "GOOGLE_API_KEY", "AUTH_SECRET", "BETTER_AUTH_SECRETS", "CLAUDE_MODEL", "GEMINI_MODEL", "AI_PROVIDER", "AI_LIMIT_GUEST", "AI_LIMIT_FREE", "FREE_TALK_OPEN", "ALERT_EMAILS", "ALERT_FROM", "POLAR_API_URL", "RESEND_API_URL", "VERCEL_PROJECT_PRODUCTION_URL", "AI_DAILY_BUDGET_USD", "AI_BUDGET_STOP_PERCENT"];
const before = Object.fromEntries(TOUCHED.map((k) => [k, process.env[k]])), realFetch = globalThis.fetch;

type Answer = [status: number, body?: unknown];
/** What each service answers. A test changes the one it is about. */
let services: Record<string, (path: string) => Answer>;
const product = (interval: string, price_amount: number) => ({ is_archived: false, recurring_interval: interval, prices: [{ price_amount, price_currency: "usd" }] });
const hook = { url: `${SITE}/api/polar/webhook`, enabled: true, api_version: "2027-01", format: "raw", secret: "hook-KEY", events: ["customer.state_changed"] };

const columns = (without: string[] = []) => [...TABLES.filter((t) => !without.includes(t.name)).map((t) => ({ table: t.name, column: "id" })), { table: "reminder", column: "course" }];
type Pretend = { columns?: unknown[]; users?: unknown[]; log?: unknown[]; saved?: unknown[] };
const db = (o: Pretend = {}): (() => Promise<Database>) => async () => ({
  query: async (sql) => (/information_schema/.test(sql) ? o.columns ?? columns() : /from "user"/.test(sql) ? o.users ?? [{ confirmed: true }] : /from\s+"aiCall"/.test(sql) ? o.log ?? [] : o.saved ?? []) as Record<string, unknown>[],
  close: async () => {},
});

beforeEach(() => {
  for (const k of TOUCHED) delete process.env[k];
  Object.assign(process.env, GOOD);
  services = {
    "generativelanguage.googleapis.com": () => [200, {}],
    "api.anthropic.com": (p) => [200, { id: p.split("/").at(-1), lifecycle: "active" }],
    "api.resend.com": () => [200, { data: [{ name: "mail.example", status: "verified" }], has_more: false }],
    "api.polar.sh": (p) => [200, p.includes("webhooks") ? { items: [hook] } : p.endsWith("/m") ? product("month", 999) : product("year", 5999)],
    "westeurope.api.cognitive.microsoft.com": () => [200, "token"],
  };
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input)), service = services[url.hostname];
    if (!service) return realFetch(input, init);
    const [status, body] = service(url.pathname + url.search);
    if (!status) throw new TypeError("no answer");
    return Response.json(body ?? {}, { status });
  }) as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = realFetch;
  for (const [k, v] of Object.entries(before)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
});

const report = async (o?: Pretend, open = db(o)) => Object.fromEntries((await launchReport(SITE, open)).items.map((i) => [i.id, i])) as Record<string, Item>;
const states = (r: Record<string, Item>, ...ids: string[]) => ids.map((i) => r[i]?.state);

/* ---------- from inside ---------- */

test("with everything set up, nothing has to be fixed", async () => {
  const r = await report();
  assert.deepEqual(Object.values(r).filter((i) => i.state === "bad"), []);
  assert.deepEqual(states(r, "secret", "address", "database", "tables", "admins", "gemini", "claude", "spend", "email", "payments", "reminders", "azure"), Array(12).fill("ok"));
  assert.equal(r.google.state, "unknown", "only a real sign-in can prove it");
});

test("with nothing set up, it still answers, and says what matters", async () => {
  for (const k of Object.keys(GOOD)) delete process.env[k];
  const r = await report(undefined, async () => ({ code: "missing" }));
  assert.deepEqual(states(r, "secret", "address", "database", "admins", "gemini", "claude"), Array(6).fill("bad"));
  assert.deepEqual(states(r, "google", "email", "payments", "reminders", "azure"), Array(5).fill("off"));
});

test("the report never holds a key or a person's address", async () => {
  const good = JSON.stringify(await report());
  services = Object.fromEntries(Object.keys(services).map((h) => [h, () => [401, { message: "bad key gem-KEY of owner@app.example" }] as Answer]));
  for (const text of [good, JSON.stringify(await report())]) for (const secret of [...Object.entries(GOOD).filter(([k]) => /KEY|SECRET|TOKEN/.test(k) && k !== "NEXT_PUBLIC_VAPID_PUBLIC_KEY").map(([, v]) => v), "owner@app.example", "postgresql://"]) assert.ok(!text.includes(secret), `holds ${secret.slice(0, 8)}…`);
});

test("a refused key is told apart from a service that is busy", async () => {
  const hosts = { gemini: "generativelanguage.googleapis.com", claude: "api.anthropic.com", email: "api.resend.com", payments: "api.polar.sh", azure: "westeurope.api.cognitive.microsoft.com" };
  for (const [id, host] of Object.entries(hosts)) {
    const normal = services[host];
    for (const [status, want] of [[401, "bad"], [429, "unknown"], [503, "unknown"], [0, "unknown"]] as const) {
      services[host] = () => [status, {}];
      assert.equal((await report())[id].state, want, `${id} on ${status}`);
    }
    services[host] = normal;
  }
});

test("a model that is gone is named", async () => {
  services["generativelanguage.googleapis.com"] = (p) => (p.includes("tts") ? [404] : [200]);
  services["api.anthropic.com"] = (p) => [200, { lifecycle: p.includes("haiku") ? "retired" : "active" }];
  const r = await report();
  assert.deepEqual(states(r, "gemini", "claude"), ["bad", "bad"]);
  assert.match(r.gemini.says, /tts/);
  assert.match(r.claude.says, /haiku/);
});

test("the log of real calls counts for more than an accepted key", async () => {
  const at = (h: number) => new Date(Date.UTC(2027, 0, 1, h));
  const r = await report({ log: [{ model: "gemini-transcribe-1", good: at(3), failed: at(2) }, { model: "claude-haiku-5-5", good: null, failed: at(2) }] });
  assert.deepEqual(states(r, "gemini", "claude"), ["ok", "warn"]);
  assert.match(r.gemini.says, /past week/);
  assert.match(r.claude.says, /claude-haiku-5-5 failed, on 2027-01-01 at 02:00 UTC/);
  // One model that works doesn't hide another that never does.
  const voice = (await report({ log: [{ model: "gemini-transcribe-1", good: at(3), failed: null }, { model: "gemini-3.8-flash-tts", good: null, failed: at(1) }] })).gemini;
  assert.equal(voice.state, "warn");
  assert.match(voice.says, /tts failed/);
});

test("the site's address: every way to get it wrong", async () => {
  const wrong: [string | undefined, RegExp][] = [[undefined, /isn’t set/], ["app.example", /proper address/], [`${SITE} `, /proper address/], [`${SITE}/app`, /after the site/], [`${SITE}/api/auth/`, /after the site/], ["http://localhost:3000", /localhost/]];
  for (const [value, says] of wrong) {
    if (value === undefined) delete process.env.BETTER_AUTH_URL; else process.env.BETTER_AUTH_URL = value;
    const { address } = await report();
    assert.equal(address.state, "bad", String(value));
    assert.match(address.says, says);
  }
  for (const value of [`${SITE}/`, `${SITE}/api/auth`]) { process.env.BETTER_AUTH_URL = value; assert.equal((await report()).address.state, "ok", value); }
});

test("tables: empty, some missing, only quiet ones missing, an old change missing", async () => {
  assert.match((await report({ columns: [] })).tables.says, /empty/);
  const some = (await report({ columns: columns(["progress", "aiCall"]) })).tables;
  assert.equal(some.state, "bad");
  assert.match(some.says, /^2 tables are missing: learner progress and ai cost/);
  assert.equal((await report({ columns: columns(["aiCall"]) })).tables.state, "warn");
  assert.equal((await report({ columns: columns().slice(0, -1) })).tables.state, "warn");
});

test("admins: nobody signed up, not confirmed, can get in", async () => {
  assert.match((await report({ users: [] })).admins.says, /signed up yet/);
  assert.match((await report({ users: [{ confirmed: false }] })).admins.says, /isn’t confirmed/);
  assert.equal((await report()).admins.state, "ok");
});

test("halves of a pair are named", async () => {
  for (const [gone, id, says] of [["GOOGLE_CLIENT_SECRET", "google", /Only GOOGLE_CLIENT_ID/], ["EMAIL_FROM", "email", /EMAIL_FROM is missing/], ["VAPID_PRIVATE_KEY", "reminders", /none are ever sent/], ["AZURE_SPEECH_REGION", "azure", /together/], ["POLAR_PRODUCT_YEARLY", "payments", /POLAR_PRODUCT_YEARLY is missing/]] as const) {
    const was = process.env[gone];
    delete process.env[gone];
    const item = (await report())[id];
    assert.equal(item.state, "bad", gone);
    assert.match(item.says, says);
    process.env[gone] = was;
  }
});

test("emails: a key that may only send is fine, an unverified domain isn't", async () => {
  services["api.resend.com"] = () => [401, { name: "restricted_api_key" }];
  const only = (await report()).email;
  assert.equal(only.state, "unknown");
  assert.match(only.fix!, /mail\.example/);
  services["api.resend.com"] = () => [200, { data: [{ name: "mail.example", status: "pending" }] }];
  assert.equal((await report()).email.state, "bad");
  services["api.resend.com"] = () => [200, { data: [{ name: "other.example", status: "verified" }] }];
  assert.match((await report()).email.says, /isn’t in Resend/);
  for (const from of ["Loudycat hello@mail.example", "Loudycat <hello@mail.example", "hello@mail.example>", "Loudycat"]) { process.env.EMAIL_FROM = from; assert.match((await report()).email.says, /isn’t an email address/, from); }
  services["api.resend.com"] = () => [200, { data: [{ name: "mail.example", status: "verified" }] }];
  for (const from of ["hello@mail.example", "<hello@mail.example>"]) { process.env.EMAIL_FROM = from; assert.equal((await report()).email.state, "ok", from); }
});

test("payments: test cards, another price, and messages that don't arrive have to be fixed", async () => {
  process.env.POLAR_SERVER = "live";
  services["sandbox-api.polar.sh"] = services["api.polar.sh"];
  assert.match((await report()).payments.says, /Only test cards/);
  process.env.POLAR_SERVER = "production";
  const normal = services["api.polar.sh"];
  services["api.polar.sh"] = (p) => (p.endsWith("/m") ? [200, product("month", 1999)] : normal(p));
  assert.match((await report()).payments.says, /monthly plan costs something else/);
  services["api.polar.sh"] = (p) => (p.includes("webhooks") ? [200, { items: [] }] : normal(p));
  assert.match((await report()).payments.says, /doesn’t tell this site/);
  services["api.polar.sh"] = (p) => (p.includes("webhooks") ? [200, { items: [{ ...hook, secret: "the-test-site's" }] }] : normal(p));
  assert.match((await report()).payments.says, /isn’t the one Polar uses/);
  for (const answer of [[403], [200, { items: [{ ...hook, secret: undefined }] }]] as Answer[]) { services["api.polar.sh"] = (p) => (p.includes("webhooks") ? answer : normal(p)); assert.equal((await report()).payments.state, "unknown"); }
});

test("the test limits are pointed out, with where to change them", async () => {
  const r = await report({ saved: [{ key: "aiLimitFree", value: 5000 }] });
  assert.match(r.limits.says, /^Free account limit is 5,000 a day/);
  assert.match(r.limits.fix!, /admin area/);
  process.env.AI_LIMIT_GUEST = "lots";
  delete process.env.GEMINI_PRICE_IN;
  const other = await report();
  assert.match(other.ignored.says, /AI_LIMIT_GUEST/);
  assert.equal(other.spend.state, "warn");
});

test("the spending stop isn't promised when what was spent can't be read", async () => {
  const open: () => Promise<Database> = async () => ({ query: async (sql) => { if (/from\s+"aiCall"/.test(sql)) throw new Error("no table"); return /information_schema/.test(sql) ? columns(["aiCall"]) : []; }, close: async () => {} });
  const r = await report(undefined, open);
  assert.equal(r.spend.state, "warn");
  assert.equal((await report()).spend.state, "ok");
});

test("the push keys have to be one pair", () => {
  assert.ok(pushKeysMatch(keys.pub, keys.priv));
  assert.ok(!pushKeysMatch(pair().pub, keys.priv));
  for (const [a, b] of [[`${keys.pub}\n`, keys.priv], [`${keys.pub}=`, keys.priv], [keys.pub, "short"], ["", ""]]) assert.ok(!pushKeysMatch(a, b));
});

test("values pasted with quotes or spaces are named", async () => {
  process.env.GEMINI_API_KEY = `"gem-KEY"`;
  process.env.CRON_SECRET = "cron-secret\n";
  assert.match((await report()).tidy.says, /GEMINI_API_KEY and CRON_SECRET have/);
});

/* ---------- who may ask ---------- */

const ask = (headers: Record<string, string>, body: unknown = { site: SITE }) => POST(new Request(`${SITE}/api/admin/launch`, { method: "POST", headers, body: JSON.stringify(body) }));
test("only the secret opens the inside report", async () => {
  for (const h of [{}, { authorization: "Bearer wrong-value" }, { authorization: "cron-secret" }, { authorization: "Bearer " }] as Record<string, string>[]) assert.equal((await ask(h)).status, 401);
  assert.equal((await ask({ authorization: "Bearer cron-secret" }, { site: "javascript:1" })).status, 400);
  delete process.env.CRON_SECRET;
  for (const h of [{}, { authorization: "Bearer undefined" }, { authorization: "Bearer " }] as Record<string, string>[]) assert.equal((await ask(h)).status, 503);
});

/* ---------- from outside ---------- */

type Reply = { status?: number; type?: string; body?: string | object; location?: string };
/** A small pretend site. `change` replaces some of its answers. */
async function pretendSite(change: Record<string, Reply> = {}) {
  const seen: { method: string; path: string; auth?: string }[] = [];
  let origin = "";
  const normal = (path: string): Reply => {
    if (path === "/") return { type: "text/html", body: `<title>Loudycat</title><link rel="canonical" href="${origin}"/><meta property="og:image" content="${origin}/opengraph-image?1"/>` };
    if (path === "/opengraph-image") return { type: "image/png", body: "png" };
    if (path === "/robots.txt") return { body: `Sitemap: ${origin}/sitemap.xml` };
    if (path === "/sitemap.xml") return { body: `<loc>${origin}</loc>` };
    if (path.startsWith("/audio/")) return { type: "audio/mpeg", body: "mp3" };
    const fixed: Record<string, Reply> = {
      "/api/auth/ok": { body: { ok: true } }, "/api/auth/callback/google": { status: 302, location: `${origin}/api/auth/error` },
      "/api/auth/sign-in/email": { status: 401, body: { code: "INVALID_EMAIL_OR_PASSWORD" } }, "/api/auth/sign-in/social": { status: 401, body: { code: "INVALID_TOKEN" } },
      "/api/transcribe": { status: 415 }, "/api/speak": { status: 400 }, "/api/pronounce": { status: 400 }, "/api/billing": { body: { ready: true } }, "/api/reminders/send": { status: 401 },
      "/sign-in": { body: `<a href="/forgot-password">` }, "/help": { body: `<a href="mailto:a@b.c">` },
      "/admin/export/learners": { status: 404 }, "/api/progress": { status: 401 }, "/api/learner": { status: 401 }, "/api/account": { status: 401 },
      "/api/admin/launch": { body: { version: { commit: "abc", env: "production" }, items: [{ id: "gemini", label: "G", state: "ok", says: "inside" }] } },
    };
    return fixed[path] ?? { type: "text/html", body: "page" };
  };
  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    const { pathname } = new URL(req.url!, "http://x");
    const r = change[pathname] ?? (pathname === "/api/admin/launch" && req.headers.authorization !== "Bearer cron-secret" ? { status: 401, body: { error: "wrong-secret" } } : normal(pathname));
    seen.push({ method: req.method!, path: req.url!, auth: req.headers.authorization });
    req.resume().on("end", () => res.writeHead(r.status ?? 200, { "Content-Type": r.type ?? "application/json", ...(r.location && { Location: r.location }) }).end(typeof r.body === "object" ? JSON.stringify(r.body) : r.body ?? ""));
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { origin, seen, close: () => new Promise((done) => { server.closeAllConnections(); server.close(done); }) };
}
async function outside(change: Record<string, Reply>, secret: string | undefined = "cron-secret") {
  const site = await pretendSite(change);
  try {
    const result = await check(site.origin, secret) as { stop?: string; items?: Item[] };
    return { ...result, by: Object.fromEntries((result.items ?? []).map((i) => [i.id, i])) as Record<string, Item>, seen: site.seen };
  } finally { await site.close(); }
}

test("a healthy site has nothing to fix, and the inside answer wins", async () => {
  const r = await outside({});
  assert.deepEqual(r.items!.filter((i) => i.state === "bad" || i.state === "warn"), []);
  assert.equal(r.by.gemini.says, "inside");
  assert.equal(r.by.private.state, "ok");
});

test("the secret goes only to the launch endpoint, and nothing is asked that would do something", async () => {
  const { seen } = await outside({});
  assert.deepEqual(seen.filter((s) => s.auth).map((s) => s.path), ["/api/admin/launch"]);
  const posts = seen.filter((s) => s.method !== "GET").map((s) => s.path.split("?")[0]).sort();
  assert.deepEqual(posts, ["/api/admin/launch", "/api/admin/launch", "/api/auth/sign-in/email", "/api/auth/sign-in/social", "/api/pronounce", "/api/speak", "/api/transcribe"]);
});

test("another site at the address never gets the secret", async () => {
  for (const reply of [{ body: "for sale" }, { status: 401, body: "log in" }, { status: 404 }, { status: 503, body: { error: "no-secret" } }]) {
    const { seen, by } = await outside({ "/api/admin/launch": reply });
    assert.ok(seen.every((s) => !s.auth));
    assert.equal(by.inside.state, "unknown");
  }
  assert.match((await outside({}, "not-the-right-one")).by.inside.says, /isn’t the site’s/);
});

test("what was wrong on the live site in December is found", async () => {
  const r = await outside({ "/api/auth/ok": { status: 500 }, "/api/transcribe": { status: 503 }, "/api/billing": { status: 500 }, "/api/progress": { status: 500 }, "/api/admin/launch": { status: 404 } });
  assert.deepEqual(states(r.by, "signin", "gemini", "payments"), ["bad", "bad", "unknown"]); // payments only fail because signing in does
  assert.equal((await outside({ "/api/billing": { status: 500 } })).by.payments.state, "bad");
  assert.equal(r.by.private.state, "unknown");
  assert.match(r.by.inside.says, /older version/);
});

test("open private data is found", async () => {
  const changes: Record<string, Reply>[] = [{ "/api/progress": { body: {} } }, { "/admin/export/learners": { body: "name,email" } }, { "/admin/learners": { body: "<td>someone@mail.example</td>" } }];
  for (const change of changes) assert.equal((await outside(change)).by.private.state, "bad");
});

test("wrong addresses are found", async () => {
  const r = await outside({ "/api/auth/callback/google": { status: 302, location: "http://localhost:3000/api/auth/error" }, "/sitemap.xml": { body: "<loc>https://other.example</loc>" } });
  assert.equal(r.by.address.state, "bad");
  assert.match(r.by.links.says, /other\.example/);
});

test("it stops early when there is nothing to check", async () => {
  assert.match((await outside({ "/": { status: 308, location: "https://www.app.example/" } })).stop!, /www\.app\.example/);
  assert.match((await outside({ "/": { status: 401 } })).stop!, /locked/);
  assert.match((await outside({ "/": { status: 302, location: "https://vercel.com/sso-api?url=x" } })).stop!, /locked/);
  assert.match((await outside({ "/": { body: "hello" } })).stop!, /isn’t this app/);
  assert.match((await check("http://127.0.0.1:9", undefined) as { stop: string }).stop, /no answer/);
});

test("the secret is never sent without https", () => {
  assert.equal(siteFrom("http://app.example"), null);
  assert.equal(siteFrom(undefined), null);
  assert.equal(siteFrom("app.example/some/page"), SITE);
  assert.equal(siteFrom("http://localhost:3000/"), "http://localhost:3000");
});

test("a problem a visitor sees isn't hidden by a good answer from inside", () => {
  const item = (state: Item["state"]): Item => ({ id: "a", label: "A", state, says: state });
  assert.deepEqual(merge([item("bad")], [item("ok")]).map((i) => i.state), ["bad", "ok"]);
  assert.deepEqual(merge([item("unknown")], [item("ok")]).map((i) => i.state), ["ok"]);
  const last = (...items: Item[]) => show(SITE, { version: null, items }).split("\n").at(-1)!;
  assert.match(last(item("bad")), /Not ready: 1 thing to fix/);
  assert.match(last({ ...item("unknown"), id: "inside" }), /Not known yet/);
  assert.match(last(item("warn")), /Nothing is broken. Read “Look at” above/);
  assert.match(last(item("ok")), /Nothing stands in the way/);
});

/* ---------- lists that have to stay complete ---------- */

const root = join(import.meta.dirname, "..");
test("every table in the database files is in the list, and the other way round", () => {
  const made = migrationFiles(root).flatMap((f: { name: string; path: string }) => [...readFileSync(f.path, "utf8").matchAll(/create table (?:if not exists )?"(\w+)"/gi)].map((m) => [m[1], f.name]));
  assert.deepEqual(TABLES.map((t) => t.name).sort(), made.map(([n]) => n).sort());
  for (const [name, file] of made) assert.ok(file.startsWith(TABLES.find((t) => t.name === name)!.file), `${name} is made in ${file}`);
});

test("on a new database, no file changes a table before another has made it", () => {
  const there = new Set<string>();
  for (const f of migrationFiles(root)) {
    const sql = readFileSync(f.path, "utf8");
    for (const [, name] of sql.matchAll(/create table (?:if not exists )?"(\w+)"/gi)) there.add(name);
    for (const [, name] of sql.matchAll(/(?:alter table|references) "(\w+)"/gi)) assert.ok(there.has(name), `${f.name} needs "${name}"`);
  }
});

test("each course has a recording to try", () => {
  for (const c of firstClips()) assert.ok(existsSync(join(root, "public", c.path)), c.path);
});
