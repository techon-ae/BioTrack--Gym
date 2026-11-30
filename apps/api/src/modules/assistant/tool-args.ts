import { BadRequestException } from "@nestjs/common";
import { LEAVE_TYPES, LEAVE_TYPE_LABEL, isRealDate } from "@biometric/shared";

// What the model sends is not checked by a DTO, so every value is read through these.

export const text = (value: unknown, max = 80): string | undefined =>
  typeof value === "string" && value.trim() ? value.trim().slice(0, max) : undefined;

export const oneOf = <T extends string>(value: unknown, list: readonly T[]): T | undefined =>
  typeof value === "string" && (list as readonly string[]).includes(value.toUpperCase()) ? (value.toUpperCase() as T) : undefined;

/** The listed values; a value that is not in the list is an error, never silently no filter. */
export function manyOf<T extends string>(value: unknown, list: readonly T[]): T[] | undefined {
  if (!Array.isArray(value) || value.length === 0) return undefined;
  return value.map((v) => {
    const known = oneOf(v, list);
    if (!known) throw new BadRequestException(`Use only these values: ${list.join(", ")}.`);
    return known;
  });
}

/** A date if one was sent; something that is not a real date is an error. */
export function optionalDate(value: unknown): string | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string" || !isRealDate(value)) throw new BadRequestException("Enter valid dates as YYYY-MM-DD.");
  return value;
}

export function requiredDate(value: unknown): string {
  const date = optionalDate(value);
  if (!date) throw new BadRequestException("Enter valid dates as YYYY-MM-DD.");
  return date;
}

/** A built-in leave kind by code or label; anything else is a company's own kind, kept as written. */
export function leaveKind(value: unknown): string | undefined {
  const wanted = text(value, 40);
  if (!wanted) return undefined;
  const lower = wanted.toLowerCase();
  return LEAVE_TYPES.find((code) => code.toLowerCase() === lower || LEAVE_TYPE_LABEL[code].toLowerCase() === lower) ?? wanted;
}
