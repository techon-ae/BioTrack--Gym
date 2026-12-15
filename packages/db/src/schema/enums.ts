import { pgEnum } from "drizzle-orm/pg-core";

// 1. Role
export const roleEnum = pgEnum("role", [
  "COMPANY_ADMIN",
  "HR_ADMIN",
  "BRANCH_ADMIN",
  "MANAGER",
  "EMPLOYEE",
  "CUSTOMER",
  "TRAINER",
  "MONITOR",
]);

// Data access of an account: whose data it sees (see @biometric/shared access.ts).
export const accessScopeEnum = pgEnum("access_scope", [
  "ALL",
  "BRANCHES",
  "DEPARTMENTS",
  "GROUPS",
  "OWN_TEAM",
  "SELF",
]);

// 2. OrganizationStatus
export const organizationStatusEnum = pgEnum("organization_status", [
  "TRIAL",
  "ACTIVE",
  "SUSPENDED",
  "CANCELLED",
]);

// 3. MemberStatus
export const memberStatusEnum = pgEnum("member_status", [
  "ACTIVE",
  "INACTIVE",
  "TERMINATED",
]);

// 4. ConnectionMode
export const connectionModeEnum = pgEnum("connection_mode", [
  "PULL",
  "PUSH",
]);

// 5. DeviceRole
export const deviceRoleEnum = pgEnum("device_role", [
  "REGISTRATION",
  "ATTENDANCE",
]);

// 14. PunchState
export const punchStateEnum = pgEnum("punch_state", [
  "CHECK_IN",
  "CHECK_OUT",
  "BREAK_OUT",
  "BREAK_IN",
  "OT_IN",
  "OT_OUT",
  "UNKNOWN",
]);

// 15. VerifyMode
export const verifyModeEnum = pgEnum("verify_mode", [
  "FINGERPRINT",
  "FACE",
  "CARD",
  "PASSWORD",
  "OTHER",
]);

// 16. PunchSource
export const punchSourceEnum = pgEnum("punch_source", [
  "DEVICE_PULL",
  "DEVICE_PUSH",
  "MANUAL",
  "WEB",
]);

