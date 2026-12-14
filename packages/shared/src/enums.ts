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

/** How worked time is read from punches: first in to last out, or every in and out pair. */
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

