import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSetting, resolveSettings } from "../src/lib/settingsRules";

test("defaults when nothing is set", () => {
  const { values, source } = resolveSettings({}, {});
  assert.equal(values.aiLimitPremium, 1500);
  assert.equal(values.aiProvider, "auto");
  assert.equal(values.geminiPriceIn, null);
  assert.equal(values.freeTalkOpen, false);
  assert.deepEqual(values.extraAdmins, []);
  assert.equal(source.aiLimitPremium, "default");
});

test("console beats env beats default", () => {
  const { values, source } = resolveSettings({ aiLimitPremium: 300 }, { AI_LIMIT_PREMIUM: "200", AI_BUDGET_STOP_PERCENT: "150", FREE_TALK_OPEN: "on" });
  assert.equal(values.aiLimitPremium, 300);
  assert.equal(source.aiLimitPremium, "console");
  assert.equal(values.budgetStopPercent, 150);
  assert.equal(source.budgetStopPercent, "env");
  assert.equal(values.freeTalkOpen, true);
});

test("a bad stored or env value falls through instead of breaking", () => {
  const { values } = resolveSettings({ aiLimitPremium: "lots", aiProvider: "openai" }, { AI_LIMIT_PREMIUM: "-3" });
  assert.equal(values.aiLimitPremium, 1500);
  assert.equal(values.aiProvider, "auto");
});

test("form input is checked", () => {
  assert.deepEqual(parseSetting("aiLimitPremium", "12"), { value: 12 });
  assert.ok(parseSetting("aiLimitPremium", "1.5").error);
  assert.ok(parseSetting("aiLimitPremium", "999999").error);
  assert.deepEqual(parseSetting("geminiPriceIn", "$0.10"), { value: 0.1 });
  assert.deepEqual(parseSetting("geminiPriceIn", ""), {});
  assert.ok(parseSetting("dailyBudgetUsd", "0").error);
  assert.deepEqual(parseSetting("aiProvider", "Gemini"), { value: "gemini" });
  assert.deepEqual(parseSetting("freeTalkOpen", "off"), { value: false });
});

test("admin emails are cleaned, de-duplicated and checked", () => {
  assert.deepEqual(parseSetting("extraAdmins", " A@x.com, b@y.org\na@x.com "), { value: ["a@x.com", "b@y.org"] });
  assert.ok(parseSetting("extraAdmins", "a@x.com, nope").error);
});
