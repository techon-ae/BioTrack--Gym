import { Transform } from "class-transformer";
import { registerDecorator, ValidateIf, type ValidationOptions } from "class-validator";

/** Spaces around a name are not part of it, so a name of only spaces counts as empty. */
export const Trimmed = () => Transform(({ value }) => (typeof value === "string" ? value.trim() : value));

/** The field may be left out, but not sent as null: what it changes always needs a value. */
export const Omittable = () => ValidateIf((_, value) => value !== undefined);

/** A real calendar day written YYYY-MM-DD (2026-02-30 and 2026-13-45 are refused). Empty text is left to other rules. */
export function IsDay(options?: ValidationOptions) {
  return (target: object, propertyKey: string | symbol) =>
    registerDecorator({
      name: "isDay",
      target: target.constructor,
      propertyName: propertyKey as string,
      options: { message: "Use a real date like 2026-12-31.", ...options },
      validator: {
        validate: (v: unknown) => {
          if (v === "") return true;
          if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
          const d = new Date(`${v}T00:00:00Z`);
          return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v);
        },
      },
    });
}
