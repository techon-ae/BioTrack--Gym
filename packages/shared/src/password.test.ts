import { test } from "node:test";
import assert from "node:assert/strict";
import { generatePassword, passwordProblem } from "./password.ts";

test("short, blank and over-long passwords are refused", () => {
  assert.match(passwordProblem("abc")!, /at least 6/);
  assert.notEqual(passwordProblem("          "), null);
  assert.match(passwordProblem("a1".repeat(37))!, /too long/);
  assert.equal(passwordProblem("abcdef"), null);
});

test("a generated password is allowed and mixes the kinds of character", () => {
  for (let i = 0; i < 200; i++) {
    const password = generatePassword();
    assert.equal(passwordProblem(password), null, password);
    for (const kind of [/[A-Z]/, /[a-z]/, /\d/, /[^A-Za-z\d]/]) assert.match(password, kind);
  }
});
