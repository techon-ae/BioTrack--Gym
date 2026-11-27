import { Transform } from "class-transformer";
import { ValidateIf } from "class-validator";

/** Spaces around a name are not part of it, so a name of only spaces counts as empty. */
export const Trimmed = () => Transform(({ value }) => (typeof value === "string" ? value.trim() : value));

/** The field may be left out, but not sent as null: what it changes always needs a value. */
export const Omittable = () => ValidateIf((_, value) => value !== undefined);
