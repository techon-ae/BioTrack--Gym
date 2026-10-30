/**
 * Fixed lists / enums for the Biometric Mphasis system.
 */

export const UserRole = {
  ADMIN: "ADMIN",
  MANAGER: "MANAGER",
  EMPLOYEE: "EMPLOYEE",
} as const;

export type UserRole = (typeof UserRole)[keyof typeof UserRole];

export const PunchType = {
  IN: "IN",
  OUT: "OUT",
} as const;

export type PunchType = (typeof PunchType)[keyof typeof PunchType];

export const ApprovalStatus = {
  PENDING: "PENDING",
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
} as const;

export type ApprovalStatus =
  (typeof ApprovalStatus)[keyof typeof ApprovalStatus];
