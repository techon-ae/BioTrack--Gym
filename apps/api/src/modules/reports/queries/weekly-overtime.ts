import { daily_attendances, rule_sets, and, eq, inArray, sql } from "@biometric/db";
import { addDays, weekOvertime, weekdayOf, type OtLevels, type OtRoundMode, type WeekOvertime } from "@biometric/shared";
import type { DatabaseService } from "../../../database/database.service";
import { dayWhere } from "../../../common/scope/scope-filter";
import type { ReportContext } from "../report-sql";

type Db = DatabaseService["db"];
type Raw = Record<string, unknown>[];

const D = daily_attendances;
const RS = rule_sets;

/** The Monday of the week holding `date`. */
const mondayOf = (date: string) => addDays(date, -((weekdayOf(date) + 6) % 7));

/**
 * Weekly overtime of the listed people, keyed "employee|monday", over whole weeks from the Monday of
 * `from` to the Sunday of `to`. The rule set of a week's latest day decides that week.
 */
async function weeks(db: Db, ctx: ReportContext, ids: string[], finishedOnly: boolean): Promise<Map<string, WeekOvertime>> {
  const rows = await db
    .select({
      employeeId: D.employee_id,
      date: D.work_date,
      worked: D.worked_minutes,
      overtime: D.overtime_minutes,
      enabled: RS.weekly_ot_enabled,
      min: RS.weekly_ot_min_minutes,
      max: RS.weekly_ot_max_minutes,
      unit: RS.ot_round_unit,
      mode: RS.ot_round_mode,
      levels: RS.ot_levels,
    })
    .from(D)
    .leftJoin(RS, eq(RS.id, D.rule_set_id))
    .where(
      and(
        eq(D.organization_id, ctx.organizationId),
        inArray(D.employee_id, ids),
        sql`${D.work_date} >= ${mondayOf(ctx.from)}`,
        sql`${D.work_date} <= ${addDays(mondayOf(ctx.to), 6)}`,
        finishedOnly ? sql`NOT ${D.provisional}` : undefined,
        dayWhere(ctx.scope)
      )
    )
    .orderBy(D.work_date);

  const totals = new Map<string, { worked: number; overtime: number; rules: (typeof rows)[number] | null }>();
  for (const r of rows) {
    const key = `${r.employeeId}|${mondayOf(r.date)}`;
    const t = totals.get(key) ?? { worked: 0, overtime: 0, rules: null };
    t.worked += r.worked;
    t.overtime += r.overtime;
    if (r.enabled !== null) t.rules = r;
    totals.set(key, t);
  }
  return new Map(
    [...totals].map(([key, t]) => [
      key,
      weekOvertime(
        t.worked,
        t.overtime,
        t.rules
          ? {
              weeklyOtEnabled: t.rules.enabled ?? false,
              weeklyOtMinMinutes: t.rules.min,
              weeklyOtMaxMinutes: t.rules.max,
              otRoundUnit: t.rules.unit,
              otRoundMode: (t.rules.mode ?? "DOWN") as OtRoundMode,
              otLevels: (t.rules.levels ?? {}) as OtLevels,
            }
          : null
      ),
    ])
  );
}

/** Fills the weekly columns of the "Overtime per week" report (rows carry `week`, the Monday). */
export async function fillWeeklyReport(db: Db, ctx: ReportContext, raw: Raw): Promise<void> {
  const result = await weeks(db, ctx, [...new Set(raw.map((r) => String(r._id)))], false);
  for (const row of raw) {
    const week = result.get(`${String(row._id)}|${String(row.week)}`);
    row.weeklyOvertime = week?.total ?? 0;
    row.weeklyExtra = week?.extra ?? 0;
    row.weeklyPaid = week?.paid ?? 0;
  }
}

/**
 * Adds weekly overtime to the payroll report. A week belongs to the month its Sunday falls in, so
 * each week is paid in exactly one month.
 */
export async function fillPayrollWeekly(db: Db, ctx: ReportContext, raw: Raw): Promise<void> {
  const result = await weeks(db, ctx, raw.map((r) => String(r._id)), true);
  for (const row of raw) {
    let extra = 0;
    let paid = 0;
    for (const [key, week] of result) {
      const [employeeId, monday] = key.split("|");
      const sunday = addDays(monday, 6);
      if (employeeId !== String(row._id) || sunday < ctx.from || sunday > ctx.to) continue;
      extra += week.extra;
      paid += week.paid;
    }
    row.weeklyExtra = extra;
    row.overtimePaid = Number(row.overtimePaid ?? 0) + paid;
  }
}
