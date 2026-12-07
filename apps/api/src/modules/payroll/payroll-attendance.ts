import { attendance_recalc_queue, daily_attendances, requests, and, eq, sql } from "@biometric/db";
import { NO_ATTENDANCE, type PayrollAttendance, type ResolvedScope } from "@biometric/shared";
import type { DatabaseService } from "../../database/database.service";
import { summaryPayroll } from "../reports/queries/period-reports";
import { fillPayrollWeekly } from "../reports/queries/weekly-overtime";
import type { ReportContext } from "../reports/report-sql";

type Db = DatabaseService["db"];

const D = daily_attendances;
const Q = attendance_recalc_queue;

/**
 * One month of saved attendance per person. The totals are those of the Payroll attendance report,
 * so a payroll always agrees with it. People with nothing saved are not in the map.
 */
export async function payrollAttendance(
  db: Db,
  organizationId: string,
  scope: ResolvedScope,
  from: string,
  to: string
): Promise<Map<string, PayrollAttendance>> {
  const ctx: ReportContext = { organizationId, scope, from, to, filters: {} };
  const totals = (await db.execute(summaryPayroll(ctx).inner)).rows as Record<string, unknown>[];
  if (totals.length) await fillPayrollWeekly(db, ctx, totals);

  const inMonth = and(eq(D.organization_id, organizationId), sql`${D.work_date} >= ${from}`, sql`${D.work_date} <= ${to}`);
  const days = await db
    .select({
      employeeId: D.employee_id,
      saved: sql<number>`count(*)::int`,
      unfinished: sql<number>`(count(*) FILTER (WHERE ${D.provisional}))::int`,
      working: sql<number>`(count(*) FILTER (WHERE ${D.scheduled_minutes} > 0 AND NOT ${D.provisional}))::int`,
      unknown: sql<number>`(count(*) FILTER (WHERE ${D.scheduled_minutes} IS NULL AND NOT ${D.provisional}))::int`,
    })
    .from(D)
    .where(inMonth)
    .groupBy(D.employee_id);
  const leave = await db
    .select({ employeeId: D.employee_id, type: requests.leave_type, days: sql<number>`count(*)::int` })
    .from(D)
    .innerJoin(requests, eq(requests.id, D.leave_request_id))
    .where(and(inMonth, eq(D.status, "LEAVE"), sql`NOT ${D.provisional}`))
    .groupBy(D.employee_id, requests.leave_type);
  const waiting = await db
    .select({ employeeId: Q.employee_id, days: sql<number>`count(*)::int` })
    .from(Q)
    .where(and(eq(Q.organization_id, organizationId), sql`${Q.work_date} >= ${from}`, sql`${Q.work_date} <= ${to}`))
    .groupBy(Q.employee_id);

  const result = new Map<string, PayrollAttendance>();
  const entry = (id: string) => {
    const found = result.get(id) ?? { ...NO_ATTENDANCE, leaveDays: {} };
    result.set(id, found);
    return found;
  };
  for (const row of totals) {
    const n = (key: string) => Number(row[key] ?? 0);
    Object.assign(entry(String(row._id)), {
      payableDays: n("payable"),
      presentDays: n("present"),
      halfDays: n("halfDays"),
      absentDays: n("absent"),
      unpaidLeaveDays: n("unpaidLeave"),
      holidayDays: n("holidays"),
      weekendDays: n("weekends"),
      requiredMinutes: row.scheduled === null ? null : n("scheduled"),
      workedMinutes: n("worked"),
      lateMinutes: n("lateDeduct"),
      earlyMinutes: n("earlyDeduct"),
      overtimeMinutes: n("overtime") + n("weeklyExtra"),
      ot1Minutes: n("otLevel1"),
      ot2Minutes: n("otLevel2"),
      ot3Minutes: n("otLevel3"),
      incompleteDays: n("incomplete"),
    });
  }
  for (const d of days) {
    Object.assign(entry(d.employeeId), {
      savedDays: d.saved,
      unfinishedDays: d.unfinished,
      workingDays: d.unknown ? null : d.working,
    });
  }
  for (const l of leave) if (l.type) entry(l.employeeId).leaveDays[l.type] = l.days;
  for (const w of waiting) entry(w.employeeId).waitingDays = w.days;
  return result;
}
