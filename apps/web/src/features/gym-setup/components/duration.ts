import { DURATION_UNIT_LABEL, permittedDaysText, type DurationUnit } from "@biometric/shared";
import { tr } from "@/i18n";

/** `durationText` of the shared package, in the chosen language. */
export const durationLabel = (value: number, unit: DurationUnit) =>
  tr("{value} {unit}", { value, unit: tr(DURATION_UNIT_LABEL[unit][value === 1 ? 0 : 1]) });

/** `permittedDaysText` of the shared package, one translated name at a time. */
export const daysLabel = (days: readonly number[] | null | undefined) =>
  permittedDaysText(days).split(", ").map((day) => tr(day)).join(tr(", "));
