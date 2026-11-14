/** Optional personal details of an employee, and what a terminal needs to know about them. */

export const GENDERS = ["MALE", "FEMALE", "OTHER"] as const;
export type Gender = (typeof GENDERS)[number];

/** What the person may do on the terminal itself: USER = punch only, ADMIN = open its menu. */
export const DEVICE_PRIVILEGES = ["USER", "ADMIN"] as const;
export type DevicePrivilege = (typeof DEVICE_PRIVILEGES)[number];

export const GENDER_LABEL: Record<Gender, string> = { MALE: "Male", FEMALE: "Female", OTHER: "Other" };
export const DEVICE_PRIVILEGE_LABEL: Record<DevicePrivilege, string> = { USER: "Normal user", ADMIN: "Administrator" };

/** Card numbers are digits that fit the terminal's 32-bit card field. */
export const CARD_NO_PATTERN = /^[0-9]{1,10}$/;
const MAX_CARD = 4_294_967_295;

export function cardNoProblem(value: string): string | null {
  if (!CARD_NO_PATTERN.test(value) || Number(value) > MAX_CARD) return "Card number must be digits only (up to 4294967295).";
  return null;
}

/** Photos: JPEG or PNG, small (the browser shrinks them before upload). */
export const EMPLOYEE_PHOTO_TYPES = ["image/jpeg", "image/png"] as const;
export const EMPLOYEE_PHOTO_MAX_BYTES = 1_000_000;
