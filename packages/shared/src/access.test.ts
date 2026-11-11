import { test } from "node:test";
import assert from "node:assert/strict";
import {
  FULL_SCOPE,
  canWriteBranches,
  defaultAccessKind,
  describeAccess,
  employeeInScope,
  roleForAccessKind,
  seesEveryone,
  type ResolvedScope,
} from "./access.ts";

const branches = (ids: string[]): ResolvedScope => ({
  kind: "BRANCHES",
  branchIds: ids,
  writableBranchIds: ids,
  employees: { by: "BRANCH", ids },
});

test("older accounts keep what their role always saw", () => {
  assert.equal(defaultAccessKind("COMPANY_ADMIN"), "ALL");
  assert.equal(defaultAccessKind("HR_ADMIN"), "ALL");
  assert.equal(defaultAccessKind("BRANCH_ADMIN"), "BRANCHES");
  assert.equal(defaultAccessKind("MANAGER"), "OWN_TEAM");
  assert.equal(defaultAccessKind("EMPLOYEE"), "SELF");
});

test("custom-role accounts are stored as the built-in role matching their reach", () => {
  assert.equal(roleForAccessKind("ALL"), "HR_ADMIN");
  assert.equal(roleForAccessKind("BRANCHES"), "BRANCH_ADMIN");
  assert.equal(roleForAccessKind("DEPARTMENTS"), "MANAGER");
  assert.equal(roleForAccessKind("GROUPS"), "MANAGER");
  assert.equal(roleForAccessKind("OWN_TEAM"), "MANAGER");
  assert.equal(roleForAccessKind("SELF"), "EMPLOYEE");
});

test("employee visibility per kind", () => {
  const e = { id: "e1", branchId: "b1", departmentId: "d1", groupIds: ["g1"] };
  assert.equal(employeeInScope(FULL_SCOPE, e), true);
  assert.equal(employeeInScope(branches(["b1", "b2"]), e), true);
  assert.equal(employeeInScope(branches(["b2"]), e), false);
  const dept: ResolvedScope = { kind: "DEPARTMENTS", branchIds: ["b1"], writableBranchIds: [], employees: { by: "DEPARTMENT", ids: ["d1"] } };
  assert.equal(employeeInScope(dept, e), true);
  assert.equal(employeeInScope(dept, { ...e, departmentId: "d2" }), false);
  const group: ResolvedScope = { kind: "GROUPS", branchIds: ["b1"], writableBranchIds: [], employees: { by: "GROUP", ids: ["g1"] } };
  assert.equal(employeeInScope(group, e), true);
  assert.equal(employeeInScope(group, { ...e, groupIds: [] }), false);
  const self: ResolvedScope = { kind: "SELF", branchIds: ["b1"], writableBranchIds: [], employees: { by: "SELF", id: "e1" } };
  assert.equal(employeeInScope(self, e), true);
  assert.equal(employeeInScope(self, { ...e, id: "e2" }), false);
  // No linked employee: sees nobody, never everybody.
  assert.equal(employeeInScope({ ...self, employees: { by: "SELF", id: null } }, e), false);
});

test("an empty list sees and changes nothing", () => {
  const none = branches([]);
  assert.equal(employeeInScope(none, { branchId: "b1", departmentId: "d1" }), false);
  assert.equal(canWriteBranches(none, ["b1"]), false);
});

test("branch-level changes need Everyone or the branch chosen", () => {
  assert.equal(canWriteBranches(FULL_SCOPE, ["b9"]), true);
  assert.equal(canWriteBranches(branches(["b1", "b2"]), ["b1", "b2"]), true);
  assert.equal(canWriteBranches(branches(["b1"]), ["b1", "b2"]), false);
  const dept: ResolvedScope = { kind: "DEPARTMENTS", branchIds: ["b1"], writableBranchIds: [], employees: { by: "DEPARTMENT", ids: ["d1"] } };
  assert.equal(canWriteBranches(dept, ["b1"]), false);
  assert.equal(seesEveryone(FULL_SCOPE), true);
  assert.equal(seesEveryone(branches(["b1"])), false);
});

test("access summaries in plain words", () => {
  assert.equal(describeAccess({ kind: "ALL", items: [] }), "Everyone");
  assert.equal(describeAccess({ kind: "BRANCHES", items: [{ id: "1", name: "Abu Dhabi" }, { id: "2", name: "Dubai" }] }), "Abu Dhabi, Dubai");
  assert.equal(describeAccess({ kind: "OWN_TEAM", items: [{ id: "d", name: "Sales" }] }), "Own team (Sales)");
  assert.equal(describeAccess({ kind: "DEPARTMENTS", items: [] }), "Nothing chosen");
});
