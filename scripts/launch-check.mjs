/*
 * Is the live site ready? Tries it the way a visitor would, then asks the site itself which settings are there and whether
 * each key works. Prints what works, what doesn't and what to do about it.
 *
 *   npm run launch:check -- https://your-site.com
 *
 * It makes no accounts, sends no emails or reminders, costs nothing and changes no learner's data. Learner pages and the
 * admin area are only asked for as a stranger, to see that they stay closed.
 *
 * The second part needs the site's CRON_SECRET in .env.local. It is sent only to the address you give, only over https, and
 * only when this app answers there.
 * Ends with code 1 when something has to be fixed.
 */
import { readFileSync, realpathSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const AUDIO = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "lib", "audio");
const COURSES = ["es", "fr", "it", "de", "pt-br", "pt-pt", "en", "ja"];
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/;
const list = (w) => (w.length < 2 ? w.join("") : `${w.slice(0, -1).join(", ")} and ${w.at(-1)}`);

/** The site's address as the site would write it, or null. Without https:// in front, that is added. */
export function siteFrom(text) {
  const full = /^https?:\/\//i.test(text ?? "") ? text : `https://${text ?? ""}`;
  if (!text || !URL.canParse(full)) return null;
  const url = new URL(full);
  return url.protocol === "https:" || LOCAL.test(url.hostname) ? url.origin : null;
}

/** Asks the site one thing. Never follows it elsewhere. Status 0: no answer. */
function asker(site) {
  return async (path, { method = "GET", body, headers = {}, type = "application/json" } = {}) => {
    try {
      const res = await fetch(site + path, {
        method, redirect: "manual", signal: AbortSignal.timeout(20_000),
        headers: { "User-Agent": "launch-check", Origin: site, ...(body !== undefined && { "Content-Type": type }), ...headers },
        body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
      });
      const bytes = Buffer.from(await res.arrayBuffer()), text = bytes.toString("utf8");
      let json = null; try { json = JSON.parse(text); } catch { /* a page, or a recording */ }
      return { status: res.status, headers: res.headers, bytes, text, json };
    } catch {
      return { status: 0, headers: new Headers(), bytes: Buffer.alloc(0), text: "", json: null };
    }
  };
}

const failed = (r) => r.status === 0 || r.status >= 500;
const answered = (r) => (r.status ? `answered ${r.status}` : "didn’t answer");
const busy = (id, label) => ({ id, label, state: "unknown", says: "The site says this was asked too often. Run the check again in 15 minutes." });

/* ---------- from outside ---------- */

async function signIn(ask, site) {
  const label = "Signing in", ok = await ask("/api/auth/ok");
  if (ok.status === 429) return [busy("signin", label)];
  if (ok.status === 404) return [{ id: "signin", label, state: "bad", says: "The sign-in part of the site can’t be found.", fix: "BETTER_AUTH_URL must be only the site’s address, with nothing after its name. Correct it, then redeploy." }];
  if (ok.status !== 200) return [{ id: "signin", label, state: "bad", says: `Nobody can sign up or sign in: the site ${answered(ok)}.`, fix: "One of these is missing or wrong in Vercel: BETTER_AUTH_SECRET, DATABASE_URL, BETTER_AUTH_URL. Or the database has no tables yet: on your computer, put its address in DATABASE_URL in .env.local, run npm run db:migrate, then put the old address back." }];
  const [back, tried, google] = await Promise.all([
    ask("/api/auth/callback/google"), // with nothing in it, it sends us to an error page at the address the site believes it has
    ask("/api/auth/sign-in/email", { method: "POST", body: { email: "nobody@launch-check.invalid", password: "not-a-password" } }),
    ask("/api/auth/sign-in/social", { method: "POST", body: { provider: "google", idToken: { token: "x" } } }), // refused before anything is stored
  ]);
  const out = [], code = tried.json?.code;
  if (tried.status === 401 && code === "INVALID_EMAIL_OR_PASSWORD") out.push({ id: "signin", label, state: "ok", says: "A made-up account is looked up and refused, as it should be." });
  else if (tried.status === 429) out.push(busy("signin", label));
  else if (tried.status === 403) out.push({ id: "signin", label, state: "bad", says: "The site refuses sign-ins that come from this address.", fix: `Set BETTER_AUTH_URL to ${site}, or add ${site} to BETTER_AUTH_TRUSTED_ORIGINS. Then redeploy.` });
  else out.push({ id: "signin", label, state: "bad", says: `Signing in fails: the site ${answered(tried)}.`, fix: "The database may be down or have no tables. Check DATABASE_URL in Vercel. On your computer, put the live database’s address in DATABASE_URL in .env.local, run npm run db:migrate, then put the old address back." });

  const to = back.headers.get("location"), believes = to && URL.canParse(to, site) ? new URL(to, site).origin : null;
  if (believes && believes !== site) out.push({ id: "address", label: "Site address", state: "bad", says: `The site thinks its address is ${believes}. Google sign-in and email links go there.`, fix: `If learners will use ${site}, set BETTER_AUTH_URL to it, then redeploy. If they will use ${believes}, change nothing and run this check on that address.` });
  if (google.json?.code === "PROVIDER_NOT_FOUND") out.push({ id: "google", label: "Google sign-in", state: "off", says: "Not set up: the button is hidden, and learners use email and a password.", fix: "To offer it, see README, “Google sign-in”." });
  else if (google.json?.code === "INVALID_TOKEN") out.push({ id: "google", label: "Google sign-in", state: "unknown", says: "Switched on. Only a real sign-in shows whether Google accepts it.", fix: `In Google Cloud, Credentials, open your OAuth client. “Authorized redirect URIs” must have ${site}/api/auth/callback/google. Then press “Continue with Google” once on the site.` });
  return out;
}

/** Each of these is refused before it does anything, and how it is refused tells whether its keys are there. */
async function services(ask, signInWorks) {
  const [hear, speak, score, bill, job, page] = await Promise.all([
    ask("/api/transcribe?lang=es-ES", { method: "POST", body: "x", type: "text/plain" }),
    ask("/api/speak", { method: "POST", body: {} }),
    ask("/api/pronounce?lang=es-ES", { method: "POST", body: "" }),
    ask("/api/billing"),
    ask("/api/reminders/send"), // without the secret: with it, real reminders would go out
    ask("/sign-in"),
  ]);
  const out = [], unsure = (id, label, r) => out.push(r.status === 429 ? busy(id, label) : failed(r) && !signInWorks ? { id, label, state: "unknown", says: "It can’t be tested until signing in works." } : { id, label, state: failed(r) ? "bad" : "unknown", says: `The site ${answered(r)}, which isn’t an answer this check knows.` });
  const g = "Listening and voices (Gemini)", a = "Pronunciation scores (Azure)", p = "Payments (Polar)", d = "Daily reminders", e = "Emails (Resend)";
  if (hear.status === 503 || speak.status === 503) out.push({ id: "gemini", label: g, state: "bad", says: "No key. iPhones and some browsers can’t hear the learner, and lines without a recording get a robot voice.", fix: "Set GEMINI_API_KEY (from Google AI Studio), then redeploy." });
  else if (hear.status === 415 && speak.status === 400) out.push({ id: "gemini", label: g, state: "unknown", says: "There is a key. Whether it works can only be seen from inside." });
  else unsure("gemini", g, hear.status === 415 ? speak : hear);
  if (score.status === 503) out.push({ id: "azure", label: a, state: "off", says: "Not set up: the sound clinic uses its basic check.", fix: "To switch it on, set AZURE_SPEECH_KEY and AZURE_SPEECH_REGION in Vercel, then redeploy." });
  else if (score.status === 400) out.push({ id: "azure", label: a, state: "unknown", says: "There is a key. Whether it works can only be seen from inside." });
  else unsure("azure", a, score);
  if (bill.status === 200 && bill.json?.ready === true) out.push({ id: "payments", label: p, state: "unknown", says: "Switched on. Whether it takes real money can only be seen from inside." });
  else if (bill.status === 200 && bill.json?.ready === false) out.push({ id: "payments", label: p, state: "off", says: "Not set up: Premium can’t be bought, and the plan page says so.", fix: "To sell Premium, see README, “Payments”." });
  else unsure("payments", p, bill);
  if (job.status === 503) out.push({ id: "reminders", label: d, state: "bad", says: "CRON_SECRET isn’t set, so no reminders are sent and the inside part of this check can’t run.", fix: "Set CRON_SECRET in Vercel to a long random text, put the same one in .env.local, then redeploy. To make one, run node -e \"console.log(crypto.randomBytes(32).toString('base64'))\" and copy what it prints." });
  else if (job.status === 401) out.push({ id: "reminders", label: d, state: "unknown", says: "The hourly job is protected. Whether the reminders’ keys are right can only be seen from inside." });
  else unsure("reminders", d, job);
  if (page.status === 200) out.push(page.text.includes('href="/forgot-password"')
    ? { id: "email", label: e, state: "unknown", says: "Switched on. Whether they arrive can only be seen with a real one." }
    : { id: "email", label: e, state: "off", says: "Not set up: a learner who forgets their password can’t get back in.", fix: "Best done before launch (README, “Email”)." });
  return out;
}

/** The first recording of each course. A line has a normal and a slow one, and either can be missing. */
export function firstClips() {
  return COURSES.map((c) => {
    const { clips } = JSON.parse(readFileSync(join(AUDIO, c === "es" ? "clips.json" : `clips.${c}.json`), "utf8"));
    return { course: c, path: `/audio/${c}/${Object.values(clips).flat().find(Boolean)}.mp3` };
  });
}

async function recordings(ask) {
  const label = "Recordings", clips = firstClips();
  const got = await Promise.all(clips.map((c) => ask(c.path, { headers: { Range: "bytes=0-1023" } })));
  const missing = clips.filter((_, i) => !(got[i].status === 200 || got[i].status === 206) || !/^audio\//.test(got[i].headers.get("content-type") ?? "")).map((c) => c.course);
  return missing.length ? { id: "recordings", label, state: "bad", says: `The recordings don’t play for ${list(missing)}.`, fix: "They come from the R2 bucket: run npm run audio:upload, and see that the bucket’s public address (next.config.ts) is still on." }
    : { id: "recordings", label, state: "ok", says: "One from each of the 8 courses plays." };
}

const PAGES = ["/course", "/languages", "/languages/es", "/pricing", "/help", "/privacy", "/terms", "/sign-up", "/sw.js", "/manifest.webmanifest"];
async function pages(ask) {
  const got = await Promise.all(PAGES.map((p) => ask(p))), broken = PAGES.filter((_, i) => got[i].status !== 200);
  const out = [broken.length ? { id: "pages", label: "Pages", state: "bad", says: `${list(broken)} ${broken.length === 1 ? "doesn’t" : "don’t"} open.`, fix: "Look in Vercel under Logs for the reason." } : { id: "pages", label: "Pages", state: "ok", says: `The start page and ${PAGES.length} others open.` }];
  const text = (p) => got[PAGES.indexOf(p)].text.replace(/\s+/g, " "), todo = [];
  if (/has not been reviewed by a lawyer/i.test(text("/privacy") + text("/terms"))) todo.push("the privacy page and the terms say no lawyer has read them");
  if (/to be added/i.test(text("/privacy") + text("/terms"))) todo.push("they still say “to be added” in places");
  if (got[PAGES.indexOf("/help")].status === 200 && !text("/help").includes("mailto:")) todo.push("the help page has no address to write to");
  if (todo.length) out.push({ id: "legal", label: "Unfinished pages", state: "warn", says: `${list(todo)}.`.replace(/^./, (c) => c.toUpperCase()), fix: "These need the owner: a contact address, a refund policy and someone to read the legal text." });
  return out;
}

const attr = (html, tag, key, value, want) => { for (const m of html.matchAll(new RegExp(`<${tag}\\b[^>]*>`, "gi"))) if (new RegExp(`\\b${key}=["']${value}["']`, "i").test(m[0])) return new RegExp(`\\b${want}=["']([^"']+)["']`, "i").exec(m[0])?.[1].replaceAll("&amp;", "&") ?? null; return null; };

/** What Google and chat apps are told: the address in the sitemap and links, and the picture shown with a shared link. */
async function sharing(ask, site, home) {
  const [robots, map] = await Promise.all([ask("/robots.txt"), ask("/sitemap.xml")]), out = [];
  const host = (u) => (u && URL.canParse(u) ? new URL(u).origin : null), image = attr(home.text, "meta", "property", "og:image", "content");
  const named = [attr(home.text, "link", "rel", "canonical", "href"), /^sitemap:\s*(\S+)/im.exec(robots.text)?.[1], /<loc>([^<]+)<\/loc>/.exec(map.text)?.[1], image].map(host);
  const other = named.find((h) => h && h !== site);
  if (robots.status !== 200 || map.status !== 200) out.push({ id: "links", label: "Google and shared links", state: "bad", says: "The sitemap or the robots file doesn’t open." });
  else if (other) out.push({ id: "links", label: "Google and shared links", state: "warn", says: `The sitemap, shared links and their pictures say ${other}, not this address. Until that address leads here, they don’t work.`, fix: "Buy that address and connect it in Vercel, or change SITE_URL in src/lib/site.ts." });
  else out.push({ id: "links", label: "Google and shared links", state: "ok", says: "They all use this address." });
  if (image && URL.canParse(image)) { // asked for here, never at the address it names
    const pic = await ask(new URL(image).pathname + new URL(image).search);
    if (pic.status !== 200 || !/^image\//.test(pic.headers.get("content-type") ?? "")) out.push({ id: "picture", label: "Picture for shared links", state: "warn", says: "It doesn’t open.", fix: "Look in Vercel under Logs for opengraph-image." });
  } else out.push({ id: "picture", label: "Picture for shared links", state: "warn", says: "The start page doesn’t name one." });
  return out;
}

/** A stranger must not get learners' data. What comes back is only looked at, never shown. */
async function closed(ask) {
  const label = "Private data", own = ["/api/progress", "/api/learner", "/api/account"];
  const [csv, admin, learners, ...mine] = await Promise.all([ask("/admin/export/learners?days=7"), ask("/admin"), ask("/admin/learners"), ...own.map((p) => ask(p))]);
  const open = [...(csv.status === 200 ? ["/admin/export/learners"] : []), ...[["/admin", admin], ["/admin/learners", learners]].filter(([, r]) => /href="\/admin\/(learners|settings)"|[\w.+-]+@[\w-]+\.[a-z]{2,}/i.test(r.text)).map(([p]) => p), ...own.filter((_, i) => mine[i].status === 200)];
  if (open.length) return { id: "private", label, state: "bad", says: `A stranger can open ${list(open)}.`, fix: "Take the site offline until this is fixed: it may show learners’ data." };
  if ([csv, admin, learners, ...mine].some(failed)) return { id: "private", label, state: "unknown", says: "Nothing was shown to a stranger, but some of it fails with an error, so this has to be checked again once signing in works." };
  return { id: "private", label, state: "ok", says: "The admin area and learners’ data stay closed to strangers." };
}

/* ---------- from inside ---------- */

async function inside(ask, site, secret) {
  const note = (state, says, fix) => ({ report: null, item: { id: "inside", label: "The check from inside", state, says, fix } });
  if (!secret) return note("unknown", "Skipped: there is no CRON_SECRET in .env.local.", "Put the site’s CRON_SECRET in .env.local and run this again, to see whether each key really works.");
  // First without the secret. Only our own site answers that the way we expect, so a stranger’s page at this address never gets it.
  const knock = await ask("/api/admin/launch", { method: "POST", body: { site } }), ours = knock.status === 401 && knock.json?.error === "wrong-secret";
  const r = ours ? await ask("/api/admin/launch", { method: "POST", body: { site }, headers: { Authorization: `Bearer ${secret}` } }) : knock;
  if (r.status === 200 && Array.isArray(r.json?.items)) return { report: r.json, item: null };
  if (r.status === 503 && r.json?.error === "no-secret") return note("unknown", "Skipped: CRON_SECRET isn’t set on the site.", "Set it in Vercel and the same one in .env.local, then redeploy.");
  if (ours && r.status === 401) return note("unknown", "Skipped: the CRON_SECRET in .env.local isn’t the site’s.", "Make them the same, without spaces around them. After a change in Vercel, redeploy.");
  if (r.status === 404 || r.status === 405) return note("unknown", "Skipped: the site runs an older version, without this check.", "Push the newest version, wait until Vercel has put it live, and run this again.");
  if (r.status === 429) return note("unknown", "Skipped: asked too often. Run it again in an hour.");
  return note("unknown", `The site ${answered(r)}. Run it again in a minute.`);
}

/** The inside part knows more about the same thing, so its line is the one to show. Unless it is content and a visitor isn't. */
export function merge(outside, within) {
  const inner = new Map(within.map((i) => [i.id, i]));
  return [...outside.filter((o) => !inner.has(o.id) || (o.state === "bad" && inner.get(o.id).state !== "bad")), ...within];
}

/** Every line of the report for a site, or `stop`: why it couldn't be checked at all. */
export async function check(site, secret) {
  const ask = asker(site), home = await ask("/");
  if (home.status === 0) return { stop: "There is no answer at this address. Is it written right, and is the site online?" };
  const to = home.headers.get("location"), next = home.status >= 300 && home.status < 400 ? (to && URL.canParse(to, site) ? new URL(to, site) : null) : undefined;
  if (home.status === 401 || home.status === 403 || next?.hostname === "vercel.com") return { stop: "The site is locked: visitors can’t open this address. If it is a test address, run the check again with the one learners use. If it is the real one, turn off the protection in Vercel, under Settings, Deployment Protection." };
  if (next !== undefined) return { stop: `This address sends visitors on to ${next?.origin ?? "another one"}. Check that one instead.` };
  if (home.status !== 200) return { stop: `The start page ${answered(home)}. Look in Vercel whether the last deployment finished.` };
  if (!/Loudycat/.test(home.text)) return { stop: "There is a site at this address, but it isn’t this app." };
  const first = await signIn(ask, site); // alone, so a sleeping server is awake for the rest
  const rest = await Promise.all([services(ask, !first.some((i) => i.id === "signin" && i.state === "bad")), pages(ask), recordings(ask), sharing(ask, site, home), closed(ask)]);
  const { report, item } = await inside(ask, site, secret);
  return { version: report?.version ?? null, items: merge([...first, ...rest.flat(), ...(item ? [item] : [])], report?.items ?? []) };
}

/* ---------- on the screen ---------- */

const GROUPS = [["bad", "Fix before launch", "✕"], ["warn", "Look at", "!"], ["unknown", "Couldn’t be tested", "?"], ["off", "Switched off (optional)", "-"], ["ok", "Works", "✓"]];
const BY_HAND = ["Create an account on an iPhone and on an Android phone, and say one answer in a lesson", "Open the same account on a second device and see that the progress is there", "In Vercel, check that the plan allows a business: the free one doesn’t"];

export function show(site, { version, items }) {
  const lines = [`Launch check for ${site}`, ...(version ? [`Version ${version.commit ?? "unknown"}${version.env && version.env !== "production" ? ` (${version.env}, not production)` : ""}`] : [])];
  for (const [state, title, mark] of GROUPS) {
    const some = items.filter((i) => i.state === state);
    if (!some.length) continue;
    lines.push("", `${title} (${some.length})`);
    for (const i of some) { lines.push(`  ${mark} ${i.label}: ${i.says}`); if (i.fix) lines.push(`      To do: ${i.fix}`); }
  }
  lines.push("", "Only a person can test", ...BY_HAND.map((t) => `  . ${t}`));
  const count = (s) => items.filter((i) => i.state === s).length, bad = count("bad"), open = [count("warn") && "“Look at”", count("unknown") && "“Couldn’t be tested”"].filter(Boolean);
  lines.push("", bad ? `Not ready: ${bad} thing${bad === 1 ? "" : "s"} to fix.`
    : items.some((i) => i.id === "inside") ? "Not known yet: the keys weren’t tested. See “The check from inside” above."
      : open.length ? `Nothing is broken. Read ${list(open)} above before you launch.` : "Nothing stands in the way, apart from what only a person can test.");
  return lines.join("\n");
}

async function main() {
  const site = siteFrom(process.argv.slice(2).find((a) => !a.startsWith("-")));
  if (!site) { console.error("Say which site: npm run launch:check -- https://your-site.com"); process.exitCode = 1; return; }
  const result = await check(site, process.env.CRON_SECRET?.trim());
  if (result.stop) { console.error(`${site}\n${result.stop}`); process.exitCode = 1; return; }
  console.log(show(site, result));
  process.exitCode = result.items.some((i) => i.state === "bad") ? 1 : 0;
}

// Real paths: through a linked folder the two are written differently.
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) void main();
