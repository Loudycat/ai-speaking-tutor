import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { confirmNewEmail, emailChangeAsked, passwordChanged, resetEmail } from "../src/lib/emails";
import { emailConfig } from "../src/lib/mailer";

const keep = { ...process.env };
afterEach(() => { process.env = { ...keep }; });

test("email is on only with a key, a sender and the site's address", () => {
  const all = { RESEND_API_KEY: "re_x", EMAIL_FROM: "App <a@example.com>", BETTER_AUTH_URL: "https://example.com/" };
  Object.assign(process.env, all);
  assert.deepEqual(emailConfig(), { from: "App <a@example.com>", origin: "https://example.com" });
  for (const k of Object.keys(all)) { Object.assign(process.env, all, { [k]: " " }); assert.equal(emailConfig(), null, k); }
  Object.assign(process.env, all, { BETTER_AUTH_URL: "not an address" });
  assert.equal(emailConfig(), null);
});

test("the secret in a link comes after #, in the text and in the button", () => {
  for (const [mail, page] of [[resetEmail("https://example.com", "a/b+c"), "reset-password"], [confirmNewEmail("https://example.com", "a/b+c"), "confirm-email"]] as const) {
    const href = `https://example.com/${page}#token=a%2Fb%2Bc`;
    assert.ok(mail.text.includes(href));
    assert.ok(mail.html!.includes(`href="${href}"`));
  }
});

test("an address can't put its own HTML in an email", () => {
  const mail = emailChangeAsked("https://example.com", `"<img src=x>"@example.com`);
  assert.ok(!mail.html!.includes("<img"));
  assert.ok(mail.text.includes("<img src=x>")); // plain text stays as it is
});

test("after a change, the email says how to take the account back", () => {
  assert.ok(passwordChanged("https://example.com").text.includes("https://example.com/forgot-password"));
});
