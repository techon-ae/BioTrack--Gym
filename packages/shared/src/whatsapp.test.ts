import test from "node:test";
import assert from "node:assert/strict";
import { dailyJobDue, fillTemplate, isCountryCode, isTimeOfDay, normalizePhone, unknownPlaceholders } from "./whatsapp.ts";

test("fillTemplate replaces all four words, every time they appear", () => {
  const text = fillTemplate("Hi ~FullName~ (~FullName~): ~SubscriptionName~ ends ~EndDate~, owes ~Balance~", {
    fullName: "Sara Ali", subscriptionName: "Gold", endDate: "2026-12-20", balance: "50.00",
  });
  assert.equal(text, "Hi Sara Ali (Sara Ali): Gold ends 2026-12-20, owes 50.00");
});

test("a member name that looks like a placeholder is not filled in a second time", () => {
  const text = fillTemplate("~FullName~ ~EndDate~", { fullName: "~EndDate~", subscriptionName: "", endDate: "2026-01-01", balance: "0" });
  assert.equal(text, "~EndDate~ 2026-01-01");
});

test("unknownPlaceholders finds typos only", () => {
  assert.deepEqual(unknownPlaceholders("~FullName~ ~Fullname~ ~Foo~ ~Foo~"), ["~Fullname~", "~Foo~"]);
  assert.deepEqual(unknownPlaceholders("plain"), []);
});

test("normalizePhone", () => {
  assert.equal(normalizePhone("050 123 4567", "971"), "971501234567");
  assert.equal(normalizePhone("+971 50 123 4567", "971"), "971501234567");
  assert.equal(normalizePhone("00971501234567", "971"), "971501234567");
  assert.equal(normalizePhone("+44 7700 900123", "971"), "447700900123");
  assert.equal(normalizePhone("123", "971"), null);
  assert.equal(normalizePhone("", "971"), null);
  assert.equal(normalizePhone(null, "971"), null);
});

test("isCountryCode and isTimeOfDay", () => {
  assert.ok(isCountryCode("971") && isCountryCode("1"));
  assert.ok(!isCountryCode("+971") && !isCountryCode("0") && !isCountryCode("1234"));
  assert.ok(isTimeOfDay("09:00") && isTimeOfDay("23:59"));
  assert.ok(!isTimeOfDay("24:00") && !isTimeOfDay("9:00") && !isTimeOfDay("09:60"));
});

test("dailyJobDue runs once a day, after its time", () => {
  assert.equal(dailyJobDue("08:59", "09:00", "2026-12-15", null), false);
  assert.equal(dailyJobDue("09:00", "09:00", "2026-12-15", null), true);
  assert.equal(dailyJobDue("14:00", "09:00", "2026-12-15", "2026-12-14"), true);
  assert.equal(dailyJobDue("14:00", "09:00", "2026-12-15", "2026-12-15"), false);
});
