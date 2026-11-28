import { test } from "node:test";
import assert from "node:assert/strict";
import { requestEmailRecipients, type Approver } from "./request-emails.ts";

const admin: Approver = { email: "admin@x.com", role: "COMPANY_ADMIN" };
const hr: Approver = { email: "HR@x.com", role: "HR_ADMIN" };
const manager: Approver = { email: "boss@x.com", role: "MANAGER" };

test("one-step approval asks managers and HR, the company admin only when nobody else can", () => {
  assert.deepEqual(requestEmailRecipients([admin, hr, manager], "FIRST", false), ["boss@x.com", "hr@x.com"]);
  assert.deepEqual(requestEmailRecipients([admin], "FIRST", false), ["admin@x.com"]);
  assert.deepEqual(requestEmailRecipients([], "FIRST", false), []);
});

test("two-step approval asks the manager first, then HR", () => {
  assert.deepEqual(requestEmailRecipients([admin, hr, manager], "FIRST", true), ["boss@x.com"]);
  assert.deepEqual(requestEmailRecipients([admin, hr], "FIRST", true), ["hr@x.com"]);
  assert.deepEqual(requestEmailRecipients([admin, hr, manager], "FINAL", true), ["hr@x.com"]);
  assert.deepEqual(requestEmailRecipients([admin, manager], "FINAL", true), ["admin@x.com"]);
});

test("the same address is written once", () => {
  assert.deepEqual(requestEmailRecipients([hr, { email: "hr@x.com ", role: "BRANCH_ADMIN" }], "FIRST", false), ["hr@x.com"]);
});
