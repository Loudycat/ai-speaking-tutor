/*
 * Confirms that an admin's account really is theirs, so the console opens for them. For while the site can't send
 * emails; once it can, resetting the password does the same.
 *
 *   npm run admin:confirm -- someone@example.com          shows the account (changes nothing)
 *   npm run admin:confirm -- someone@example.com --yes    confirms it
 *
 * Look before you confirm: anyone could have signed up with that address. Reads DATABASE_URL and ADMIN_EMAILS
 * (the npm script loads .env.local), so it works on the database named there.
 */
import pg from "pg";

const args = process.argv.slice(2);
const email = args.find((a) => !a.startsWith("--"))?.trim().toLowerCase();
const stop = (why) => { console.error(why); process.exit(1); };
if (!email) stop("Say whose: npm run admin:confirm -- someone@example.com");
if (!process.env.DATABASE_URL) stop("DATABASE_URL is not set.");

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  const owners = (process.env.ADMIN_EMAILS ?? "").split(",").map((s) => s.trim().toLowerCase());
  const extra = await client.query(`select "value" from "appSetting" where "key" = 'extraAdmins'`).then((r) => r.rows[0]?.value, () => null);
  if (!owners.includes(email) && !(Array.isArray(extra) && extra.includes(email))) stop("That address isn't an admin. Add it to ADMIN_EMAILS, or in the console's Settings, first.");
  const { rows: [user] } = await client.query(
    `select u."id", u."name", u."emailVerified", u."createdAt", (select array_agg(distinct a."providerId") from "account" a where a."userId" = u."id") as "ways",
            (select count(*)::int from "session" s where s."userId" = u."id" and s."expiresAt" > now()) as "devices"
       from "user" u where lower(u."email") = $1`, [email]);
  if (!user) stop("Nobody has signed up with that address yet. Create the account first, then run this again.");
  console.log(`Name:       ${user.name}\nSigned up:  ${new Date(user.createdAt).toLocaleString()}\nSigns in:   ${(user.ways ?? []).map((w) => (w === "credential" ? "with a password" : `with ${w}`)).join(", ") || "-"}\nSigned in:  on ${user.devices} device${user.devices === 1 ? "" : "s"}\nConfirmed:  ${user.emailVerified ? "yes" : "no"}`);
  if (user.emailVerified) console.log("\nNothing to do.");
  else if (!args.includes("--yes")) console.log("\nIs this really their account? If so, run it again with --yes. If not, delete it and sign up again.");
  else {
    await client.query(`update "user" set "emailVerified" = true, "updatedAt" = now() where "id" = $1`, [user.id]);
    console.log("\nConfirmed. The console opens for them now.");
  }
} finally {
  await client.end();
}
