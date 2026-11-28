/**
 * Database Spec v3 Enums for Biometric Mphasis.
 * Shared between backend (NestJS), frontend (React), and database layer (Drizzle ORM).
 */

export const Role = {
  COMPANY_ADMIN: "COMPANY_ADMIN",
  HR_ADMIN: "HR_ADMIN",
  BRANCH_ADMIN: "BRANCH_ADMIN",
  MANAGER: "MANAGER",
  EMPLOYEE: "EMPLOYEE",
} as const;
export type Role = (typeof Role)[keyof typeof Role];

// Backward-compatible alias for existing auth code
export const UserRole = Role;
export type UserRole = Role;

export const OrganizationStatus = {
  TRIAL: "TRIAL",
  ACTIVE: "ACTIVE",
  SUSPENDED: "SUSPENDED",
  CANCELLED: "CANCELLED",
} as const;
export type OrganizationStatus =
  (typeof OrganizationStatus)[keyof typeof OrganizationStatus];

export const EmployeeStatus = {
  ACTIVE: "ACTIVE",
  INACTIVE: "INACTIVE",
  TERMINATED: "TERMINATED",
} as const;
export type EmployeeStatus =
  (typeof EmployeeStatus)[keyof typeof EmployeeStatus];

export const ConnectionMode = {
  PULL: "PULL",
  PUSH: "PUSH",
} as const;
export type ConnectionMode =
  (typeof ConnectionMode)[keyof typeof ConnectionMode];

export const DeviceRole = {
  REGISTRATION: "REGISTRATION",
  ATTENDANCE: "ATTENDANCE",
} as const;
export type DeviceRole = (typeof DeviceRole)[keyof typeof DeviceRole];

export const MessageKind = {
  PRIVATE: "PRIVATE",
  PUBLIC: "PUBLIC",
} as const;
export type MessageKind = (typeof MessageKind)[keyof typeof MessageKind];

export const DeliveryStatus = {
  PENDING: "PENDING",
  SENT: "SENT",
  FAILED: "FAILED",
} as const;
export type DeliveryStatus =
  (typeof DeliveryStatus)[keyof typeof DeliveryStatus];

export const PeriodType = {
  WEEKLY: "WEEKLY",
  DAILY: "DAILY",
} as const;
export type PeriodType = (typeof PeriodType)[keyof typeof PeriodType];

export const AssignTarget = {
  DEPARTMENT: "DEPARTMENT",
  GROUP: "GROUP",
  EMPLOYEE: "EMPLOYEE",
} as const;
export type AssignTarget = (typeof AssignTarget)[keyof typeof AssignTarget];

export const RuleScope = {
  GLOBAL: "GLOBAL",
  DEPARTMENT: "DEPARTMENT",
  GROUP: "GROUP",
  EMPLOYEE: "EMPLOYEE",
} as const;
export type RuleScope = (typeof RuleScope)[keyof typeof RuleScope];

export const OvertimeMode = {
  DISABLED: "DISABLED",
  APPROVAL: "APPROVAL",
  AUTO: "AUTO",
} as const;
export type OvertimeMode = (typeof OvertimeMode)[keyof typeof OvertimeMode];

export const MissingCheckoutResult = {
  INCOMPLETE: "INCOMPLETE",
  ABSENT: "ABSENT",
} as const;
export type MissingCheckoutResult =
  (typeof MissingCheckoutResult)[keyof typeof MissingCheckoutResult];

/** How worked time is read from punches: first in to last out, or every in and out pair. */
export const PunchPairing = {
  FIRST_LAST: "FIRST_LAST",
  EVERY_PAIR: "EVERY_PAIR",
} as const;
export type PunchPairing = (typeof PunchPairing)[keyof typeof PunchPairing];

export const AlertFrequency = {
  DAILY: "DAILY",
  WEEKLY: "WEEKLY",
  MONTHLY: "MONTHLY",
  NONE: "NONE",
} as const;
export type AlertFrequency =
  (typeof AlertFrequency)[keyof typeof AlertFrequency];

export const PunchState = {
  CHECK_IN: "CHECK_IN",
  CHECK_OUT: "CHECK_OUT",
  BREAK_OUT: "BREAK_OUT",
  BREAK_IN: "BREAK_IN",
  OT_IN: "OT_IN",
  OT_OUT: "OT_OUT",
  UNKNOWN: "UNKNOWN",
} as const;
export type PunchState = (typeof PunchState)[keyof typeof PunchState];

export const VerifyMode = {
  FINGERPRINT: "FINGERPRINT",
  FACE: "FACE",
  CARD: "CARD",
  PASSWORD: "PASSWORD",
  OTHER: "OTHER",
} as const;
export type VerifyMode = (typeof VerifyMode)[keyof typeof VerifyMode];

export const PunchSource = {
  DEVICE_PULL: "DEVICE_PULL",
  DEVICE_PUSH: "DEVICE_PUSH",
  MANUAL: "MANUAL",
  WEB: "WEB",
} as const;
export type PunchSource = (typeof PunchSource)[keyof typeof PunchSource];

export const WebPunchMode = {
  OFF: "OFF",
  BRANCH_AREA: "BRANCH_AREA",
  ANYWHERE: "ANYWHERE",
} as const;
export type WebPunchMode = (typeof WebPunchMode)[keyof typeof WebPunchMode];

export const DayStatus = {
  PRESENT: "PRESENT",
  ABSENT: "ABSENT",
  HALF_DAY: "HALF_DAY",
  LEAVE: "LEAVE",
  HOLIDAY: "HOLIDAY",
  WEEKEND: "WEEKEND",
  INCOMPLETE: "INCOMPLETE",
  NOT_IN: "NOT_IN",
} as const;
export type DayStatus = (typeof DayStatus)[keyof typeof DayStatus];

export const RequestType = {
  MANUAL_LOG: "MANUAL_LOG",
  LEAVE: "LEAVE",
  OVERTIME: "OVERTIME",
  TRAINING: "TRAINING",
  SHIFT_CHANGE: "SHIFT_CHANGE",
} as const;
export type RequestType = (typeof RequestType)[keyof typeof RequestType];

export const RequestStatus = {
  PENDING: "PENDING",
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
  REVOKED: "REVOKED",
} as const;
export type RequestStatus = (typeof RequestStatus)[keyof typeof RequestStatus];

// Backward-compatible alias
export const ApprovalStatus = RequestStatus;
export type ApprovalStatus = RequestStatus;

export const RequestAction = {
  CREATED: "CREATED",
  AUTO_APPROVED: "AUTO_APPROVED",
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
  REVOKED: "REVOKED",
  /** Two-step approval: the manager agreed; the request still waits for HR's final approval. */
  MANAGER_APPROVED: "MANAGER_APPROVED",
} as const;
export type RequestAction = (typeof RequestAction)[keyof typeof RequestAction];

export const AlertType = {
  LATE: "LATE",
  EARLY_LEAVE: "EARLY_LEAVE",
  ABSENCE: "ABSENCE",
} as const;
export type AlertType = (typeof AlertType)[keyof typeof AlertType];

export const AlertStatus = {
  PENDING: "PENDING",
  SENT: "SENT",
  FAILED: "FAILED",
} as const;
export type AlertStatus = (typeof AlertStatus)[keyof typeof AlertStatus];
