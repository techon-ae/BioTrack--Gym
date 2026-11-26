/**
 * Overtime levels and rounding (pure functions), after BioTime's overtime rule: each kind of
 * overtime (normal day, weekend, holiday, weekly) splits into up to three levels by how long it
 * runs, each with its own pay rate (for example the first 2 h at 1.25, the next 2 h at 1.5, the
 * rest at 2). Rounding works like BioTime's pay code: to a unit of minutes, down, up or to the nearest.
 */

export const OT_KINDS = ["workday", "weekend", "holiday", "weekly"] as const;
export type OtKind = (typeof OT_KINDS)[number];

export const OT_ROUND_MODES = ["DOWN", "NEAREST", "UP"] as const;
export type OtRoundMode = (typeof OT_ROUND_MODES)[number];

/** Level 1 runs to `level1UpTo` minutes of overtime, level 2 to `level2UpTo`, level 3 is the rest. */
export interface OtLevelRule {
  level1UpTo: number | null;
  level2UpTo: number | null;
  /** Pay rate of each level, e.g. [1.25, 1.5, 2]. */
  rates: [number, number, number];
}

/** Kinds left out have one level at rate 1. */
export type OtLevels = Partial<Record<OtKind, OtLevelRule>>;

export type OtSplit = [number, number, number];

export const MAX_OT_RATE = 10;
export const MAX_OT_ROUND_UNIT = 240;

export const OT_KIND_LABEL: Record<OtKind, string> = {
  workday: "Normal day",
  weekend: "Weekend",
  holiday: "Holiday",
  weekly: "Weekly",
};

/** The overtime kind of a day. */
export const otKindOf = (dayType: "WORKING" | "WEEKEND" | "HOLIDAY"): OtKind =>
  dayType === "WORKING" ? "workday" : dayType === "WEEKEND" ? "weekend" : "holiday";

/** Rounds minutes to a whole unit. No unit: unchanged. */
export function roundMinutes(minutes: number, unit: number | null, mode: OtRoundMode): number {
  if (!unit || unit <= 1 || minutes <= 0) return minutes;
  const steps = minutes / unit;
  const whole = mode === "UP" ? Math.ceil(steps) : mode === "NEAREST" ? Math.round(steps) : Math.floor(steps);
  return whole * unit;
}

/** Splits overtime minutes into the three levels. No rule: everything is level 1. */
export function splitLevels(minutes: number, rule: OtLevelRule | undefined): OtSplit {
  if (minutes <= 0) return [0, 0, 0];
  if (!rule || rule.level1UpTo === null) return [minutes, 0, 0];
  const first = Math.min(minutes, rule.level1UpTo);
  const secondEnd = rule.level2UpTo ?? Infinity;
  const second = Math.min(minutes, secondEnd) - first;
  return [first, Math.max(0, second), Math.max(0, minutes - Math.max(first, Math.min(minutes, secondEnd)))];
}

/** Overtime as paid minutes: each level times its rate. */
export function paidMinutes(split: OtSplit, rule: OtLevelRule | undefined): number {
  const rates = rule?.rates ?? [1, 1, 1];
  return Math.round(split[0] * rates[0] + split[1] * rates[1] + split[2] * rates[2]);
}

/** Weekly overtime: time worked in the week beyond `from` minutes, at most `max`. Null `from`: none. */
export function weeklyOvertime(workedMinutes: number, from: number | null, max: number | null): number {
  if (from === null) return 0;
  const over = Math.max(0, workedMinutes - from);
  return max === null ? over : Math.min(over, max);
}

export interface WeekRules {
  weeklyOtEnabled: boolean;
  weeklyOtMinMinutes: number | null;
  weeklyOtMaxMinutes: number | null;
  otRoundUnit: number | null;
  otRoundMode: OtRoundMode;
  otLevels: OtLevels;
}

export interface WeekOvertime {
  /** Time worked in the week beyond the weekly hours (rounded, capped). */
  total: number;
  /** The part of it not already counted as daily overtime: only this is paid on top. */
  extra: number;
  /** `extra` in the weekly levels. */
  split: OtSplit;
  /** `extra` at the weekly pay rates. */
  paid: number;
}

/**
 * One person's weekly overtime. Daily overtime of the same week is taken off first, so no minute is
 * paid twice. No rules, or weekly overtime off: nothing.
 */
export function weekOvertime(workedMinutes: number, dailyOvertimeMinutes: number, rules: WeekRules | null): WeekOvertime {
  if (!rules || !rules.weeklyOtEnabled) return { total: 0, extra: 0, split: [0, 0, 0], paid: 0 };
  const beyond = weeklyOvertime(workedMinutes, rules.weeklyOtMinMinutes, null);
  const rounded = roundMinutes(beyond, rules.otRoundUnit, rules.otRoundMode);
  const total = rules.weeklyOtMaxMinutes === null ? rounded : Math.min(rounded, rules.weeklyOtMaxMinutes);
  const extra = Math.max(0, total - dailyOvertimeMinutes);
  const split = splitLevels(extra, rules.otLevels.weekly);
  return { total, extra, split, paid: paidMinutes(split, rules.otLevels.weekly) };
}

/** Problems with the level rules, as plain messages. */
export function validateOtLevels(levels: OtLevels, roundUnit: number | null): string[] {
  const errors: string[] = [];
  if (roundUnit !== null && (!Number.isInteger(roundUnit) || roundUnit < 1 || roundUnit > MAX_OT_ROUND_UNIT)) {
    errors.push(`Overtime rounding must be 1 to ${MAX_OT_ROUND_UNIT} minutes.`);
  }
  for (const kind of OT_KINDS) {
    const rule = levels[kind];
    if (!rule) continue;
    const label = OT_KIND_LABEL[kind];
    const { level1UpTo: a, level2UpTo: b } = rule;
    if ((a !== null && (!Number.isInteger(a) || a <= 0)) || (b !== null && (!Number.isInteger(b) || b <= 0))) {
      errors.push(`${label} overtime levels must be whole minutes above 0.`);
    } else if (a === null && b !== null) {
      errors.push(`${label} overtime: set level 1 before level 2.`);
    } else if (a !== null && b !== null && b <= a) {
      errors.push(`${label} overtime: level 2 must end after level 1.`);
    }
    if (rule.rates.length !== 3 || rule.rates.some((r) => !Number.isFinite(r) || r < 0 || r > MAX_OT_RATE)) {
      errors.push(`${label} overtime rates must be 0 to ${MAX_OT_RATE}.`);
    }
  }
  return errors;
}
