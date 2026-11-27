import { test } from "node:test";
import assert from "node:assert/strict";
import { generatePassword, passwordProblem, PASSWORD_LEVELS } from "./password.ts";

test("each level asks for more", () => {
  assert.equal(passwordProblem("abcdef", "BASIC"), null);
  assert.match(passwordProblem("abc", "BASIC")!, /at least 6/);
  assert.match(passwordProblem("abcdefgh", "MEDIUM")!, /number/);
  assert.equal(passwordProblem("admin123", "MEDIUM"), null);
  assert.match(passwordProblem("abcdefghij1", "STRONG")!, /capital letter, a symbol/);
  assert.equal(passwordProblem("Abcdefg-123", "STRONG"), null);
});

test("blank, over-long and username-like passwords are refused", () => {
  assert.notEqual(passwordProblem("          ", "BASIC"), null);
  assert.match(passwordProblem("a1".repeat(37), "BASIC")!, /too long/);
  assert.match(passwordProblem("John.Smith1", "MEDIUM", "john.smith1")!, /username/);
});

test("a generated password passes every level", () => {
  for (let i = 0; i < 200; i++) {
    const password = generatePassword();
    for (const level of PASSWORD_LEVELS) assert.equal(passwordProblem(password, level), null, password);
  }
});
