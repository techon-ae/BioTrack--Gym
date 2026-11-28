import { pgEnum } from "drizzle-orm/pg-core";

// 1. Role
export const roleEnum = pgEnum("role", [
  "COMPANY_ADMIN",
  "HR_ADMIN",
  "BRANCH_ADMIN",
  "MANAGER",
  "EMPLOYEE",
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

// 3. EmployeeStatus
export const employeeStatusEnum = pgEnum("employee_status", [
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

// 6. MessageKind
export const messageKindEnum = pgEnum("message_kind", [
  "PRIVATE",
  "PUBLIC",
]);

// 7. DeliveryStatus
export const deliveryStatusEnum = pgEnum("delivery_status", [
  "PENDING",
  "SENT",
  "FAILED",
]);

// 8. PeriodType
export const periodTypeEnum = pgEnum("period_type", [
  "WEEKLY",
  "DAILY",
  // A repeating pattern of day, week or month slots (see shifts.cycle_unit).
  "CYCLE",
]);

// 9. AssignTarget
export const assignTargetEnum = pgEnum("assign_target", [
  "DEPARTMENT",
  "GROUP",
  "EMPLOYEE",
]);

// 10. RuleScope
export const ruleScopeEnum = pgEnum("rule_scope", [
  "GLOBAL",
  "DEPARTMENT",
  "GROUP",
  "EMPLOYEE",
]);

// 11. OvertimeMode
export const overtimeModeEnum = pgEnum("overtime_mode", [
  "DISABLED",
  "APPROVAL",
  "AUTO",
]);

// 12. MissingCheckoutResult
export const missingCheckoutResultEnum = pgEnum("missing_checkout_result", [
  "INCOMPLETE",
  "ABSENT",
]);

export const punchPairingEnum = pgEnum("punch_pairing", ["FIRST_LAST", "EVERY_PAIR"]);

// 13. AlertFrequency
export const alertFrequencyEnum = pgEnum("alert_frequency", [
  "DAILY",
  "WEEKLY",
  "MONTHLY",
  "NONE",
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

// 16b. WebPunchMode: who may punch from the app (rule set setting)
export const webPunchModeEnum = pgEnum("web_punch_mode", ["OFF", "BRANCH_AREA", "ANYWHERE"]);

// 17. DayStatus
export const dayStatusEnum = pgEnum("day_status", [
  "PRESENT",
  "ABSENT",
  "HALF_DAY",
  "LEAVE",
  "HOLIDAY",
  "WEEKEND",
  "INCOMPLETE",
  // A working day that has started or is coming, with no punch yet. Becomes ABSENT when the day ends.
  "NOT_IN",
]);

// 18. RequestType
export const requestTypeEnum = pgEnum("request_type", [
  "MANUAL_LOG",
  "LEAVE",
  "OVERTIME",
  "TRAINING",
  "SHIFT_CHANGE",
]);

// 19. RequestStatus
export const requestStatusEnum = pgEnum("request_status", [
  "PENDING",
  "APPROVED",
  "REJECTED",
  "REVOKED",
]);

// 20. RequestAction
export const requestActionEnum = pgEnum("request_action", [
  "CREATED",
  "AUTO_APPROVED",
  "APPROVED",
  "REJECTED",
  "REVOKED",
  "MANAGER_APPROVED",
]);

// 21. AlertType
export const alertTypeEnum = pgEnum("alert_type", [
  "LATE",
  "EARLY_LEAVE",
  "ABSENCE",
]);

// 22. AlertStatus
export const alertStatusEnum = pgEnum("alert_status", [
  "PENDING",
  "SENT",
  "FAILED",
]);

