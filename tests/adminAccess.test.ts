import { test } from "node:test";
import assert from "node:assert/strict";
import { adminAccess } from "../src/lib/admin/accessRule";

const admins = ["owner@example.com"];

test("an admin with a confirmed address gets in, however it is typed", () => {
  assert.equal(adminAccess({ email: "Owner@Example.com", emailVerified: true }, admins), "yes");
});

test("signing up with an admin's address isn't enough", () => {
  assert.equal(adminAccess({ email: "owner@example.com", emailVerified: false }, admins), "unconfirmed");
});

test("everyone else stays out, confirmed or not", () => {
  assert.equal(adminAccess({ email: "someone@example.com", emailVerified: true }, admins), "no");
  assert.equal(adminAccess({ email: "owner@example.com.evil.com", emailVerified: true }, admins), "no");
  assert.equal(adminAccess(null, admins), "no");
  assert.equal(adminAccess({ email: "", emailVerified: true }, []), "no");
});
