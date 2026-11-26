import type { RuleSet, NewRuleSet } from "@biometric/db";
import { OT_KINDS, type OtLevels, type OtRoundMode, type RuleSetSettings } from "@biometric/shared";
import type { RuleSettingsDto } from "./dto";

/** Only the kinds that were sent, with every field present. */
function levelsFromDto(dto: RuleSettingsDto["otLevels"]): OtLevels {
  const levels: OtLevels = {};
  for (const kind of OT_KINDS) {
    const rule = dto?.[kind];
    if (rule) levels[kind] = { level1UpTo: rule.level1UpTo ?? null, level2UpTo: rule.level2UpTo ?? null, rates: [rule.rates[0], rule.rates[1], rule.rates[2]] };
  }
  return levels;
}

/** A rule set row's settings in API shape. */
export function toSettings(row: RuleSet): RuleSetSettings {
  return {
    weekendDays: [...row.weekend_days].sort((a, b) => a - b),
    weekendColor: row.weekend_color,
    overtimeMode: row.overtime_mode,
    compensateEnabled: row.compensate_enabled,
    workdayOtEnabled: row.workday_ot_enabled,
    workdayOtMinMinutes: row.workday_ot_min_minutes,
    workdayOtMaxMinutes: row.workday_ot_max_minutes,
    weekendOtEnabled: row.weekend_ot_enabled,
    weekendOtMinMinutes: row.weekend_ot_min_minutes,
    weekendOtMaxMinutes: row.weekend_ot_max_minutes,
    holidayOtEnabled: row.holiday_ot_enabled,
    holidayOtMinMinutes: row.holiday_ot_min_minutes,
    holidayOtMaxMinutes: row.holiday_ot_max_minutes,
    weeklyOtEnabled: row.weekly_ot_enabled,
    weeklyOtMinMinutes: row.weekly_ot_min_minutes,
    weeklyOtMaxMinutes: row.weekly_ot_max_minutes,
    otRoundUnit: row.ot_round_unit,
    otRoundMode: row.ot_round_mode as OtRoundMode,
    otLevels: (row.ot_levels ?? {}) as OtLevels,
    lateHalfDayFromMin: row.late_half_day_from_min,
    lateFullDayFromMin: row.late_full_day_from_min,
    earlyHalfDayFromMin: row.early_half_day_from_min,
    earlyFullDayFromMin: row.early_full_day_from_min,
    lateGraceMinutes: row.late_grace_minutes,
    earlyGraceMinutes: row.early_grace_minutes,
    missingCheckoutResult: row.missing_checkout_result,
    punchPairing: row.punch_pairing,
    alertLateLimit: row.alert_late_limit,
    alertEarlyLeaveLimit: row.alert_early_leave_limit,
    alertAbsenceLimit: row.alert_absence_limit,
    alertFrequency: row.alert_frequency,
    alertWeekday: row.alert_weekday,
    alertMonthDay: row.alert_month_day,
    webPunch: row.web_punch,
  };
}

/** Request settings with missing optional numbers read as "cleared" (null). */
export function settingsFromDto(dto: RuleSettingsDto): RuleSetSettings {
  return {
    weekendDays: dto.weekendDays,
    weekendColor: dto.weekendColor ?? null,
    overtimeMode: dto.overtimeMode,
    compensateEnabled: dto.compensateEnabled,
    workdayOtEnabled: dto.workdayOtEnabled ?? true,
    workdayOtMinMinutes: dto.workdayOtMinMinutes ?? null,
    workdayOtMaxMinutes: dto.workdayOtMaxMinutes ?? null,
    weekendOtEnabled: dto.weekendOtEnabled,
    weekendOtMinMinutes: dto.weekendOtMinMinutes ?? null,
    weekendOtMaxMinutes: dto.weekendOtMaxMinutes ?? null,
    holidayOtEnabled: dto.holidayOtEnabled,
    holidayOtMinMinutes: dto.holidayOtMinMinutes ?? null,
    holidayOtMaxMinutes: dto.holidayOtMaxMinutes ?? null,
    weeklyOtEnabled: dto.weeklyOtEnabled,
    weeklyOtMinMinutes: dto.weeklyOtMinMinutes ?? null,
    weeklyOtMaxMinutes: dto.weeklyOtMaxMinutes ?? null,
    otRoundUnit: dto.otRoundUnit ?? null,
    otRoundMode: dto.otRoundMode ?? "DOWN",
    otLevels: levelsFromDto(dto.otLevels),
    lateHalfDayFromMin: dto.lateHalfDayFromMin ?? null,
    lateFullDayFromMin: dto.lateFullDayFromMin ?? null,
    earlyHalfDayFromMin: dto.earlyHalfDayFromMin ?? null,
    earlyFullDayFromMin: dto.earlyFullDayFromMin ?? null,
    lateGraceMinutes: dto.lateGraceMinutes ?? 0,
    earlyGraceMinutes: dto.earlyGraceMinutes ?? 0,
    missingCheckoutResult: dto.missingCheckoutResult,
    punchPairing: dto.punchPairing ?? "FIRST_LAST",
    alertLateLimit: dto.alertLateLimit ?? null,
    alertEarlyLeaveLimit: dto.alertEarlyLeaveLimit ?? null,
    alertAbsenceLimit: dto.alertAbsenceLimit ?? null,
    alertFrequency: dto.alertFrequency,
    // Only keep the schedule field the chosen frequency uses.
    alertWeekday: dto.alertFrequency === "WEEKLY" ? (dto.alertWeekday ?? null) : null,
    alertMonthDay: dto.alertFrequency === "MONTHLY" ? (dto.alertMonthDay ?? null) : null,
    webPunch: dto.webPunch ?? "OFF",
  };
}

/** Settings as rule_sets columns. */
export function settingsToColumns(s: RuleSetSettings): Omit<NewRuleSet, "organization_id" | "scope" | "name"> {
  return {
    weekend_days: s.weekendDays,
    weekend_color: s.weekendColor,
    overtime_mode: s.overtimeMode,
    compensate_enabled: s.compensateEnabled,
    workday_ot_enabled: s.workdayOtEnabled,
    workday_ot_min_minutes: s.workdayOtMinMinutes,
    workday_ot_max_minutes: s.workdayOtMaxMinutes,
    weekend_ot_enabled: s.weekendOtEnabled,
    weekend_ot_min_minutes: s.weekendOtMinMinutes,
    weekend_ot_max_minutes: s.weekendOtMaxMinutes,
    holiday_ot_enabled: s.holidayOtEnabled,
    holiday_ot_min_minutes: s.holidayOtMinMinutes,
    holiday_ot_max_minutes: s.holidayOtMaxMinutes,
    weekly_ot_enabled: s.weeklyOtEnabled,
    weekly_ot_min_minutes: s.weeklyOtMinMinutes,
    weekly_ot_max_minutes: s.weeklyOtMaxMinutes,
    ot_round_unit: s.otRoundUnit,
    ot_round_mode: s.otRoundMode,
    ot_levels: s.otLevels,
    late_half_day_from_min: s.lateHalfDayFromMin,
    late_full_day_from_min: s.lateFullDayFromMin,
    early_half_day_from_min: s.earlyHalfDayFromMin,
    early_full_day_from_min: s.earlyFullDayFromMin,
    late_grace_minutes: s.lateGraceMinutes,
    early_grace_minutes: s.earlyGraceMinutes,
    missing_checkout_result: s.missingCheckoutResult,
    punch_pairing: s.punchPairing,
    alert_late_limit: s.alertLateLimit,
    alert_early_leave_limit: s.alertEarlyLeaveLimit,
    alert_absence_limit: s.alertAbsenceLimit,
    alert_frequency: s.alertFrequency,
    alert_weekday: s.alertWeekday,
    alert_month_day: s.alertMonthDay,
    web_punch: s.webPunch,
  };
}

/** Postgres error code and constraint name, whether or not the driver wrapped the error. */
export function pgError(err: unknown): { code?: string; constraint?: string } {
  const e = err as { code?: string; constraint?: string; cause?: { code?: string; constraint?: string } };
  return { code: e.code ?? e.cause?.code, constraint: e.constraint ?? e.cause?.constraint };
}
