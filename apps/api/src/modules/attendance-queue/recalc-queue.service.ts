import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { enqueueRecalcDays, punchRecalcDates, sql, type Database } from "@biometric/db";

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];
/** The shared database handle or an open transaction. */
export type DbOrTx = Database | Tx;

/** Whose days to queue. */
export type RecalcTarget =
  | { all: true }
  | { employeeIds: string[] }
  | { departmentIds: string[] }
  | { groupIds: string[] }
  | { branchIds: string[] };

const DEFAULT_RETRO_DAYS = 62;

/** Widest range: queueRange cuts it to the retro window, so this means "every recent day". */
export const RECENT_DAYS = { from: "1900-01-01", to: "9999-12-31" } as const;

/**
 * Puts employee-days on the attendance recalculation queue. The attendance engine
 * (AttendanceQueueConsumer) works through it in the background.
 *
 * Callers pass their own transaction, so a change and its recalculation are saved
 * together or not at all. Ranges are cut to the last ATTENDANCE_RETRO_DAYS days
 * (default 62): a settings change never rewrites older history.
 */
@Injectable()
export class RecalcQueueService {
  readonly retroDays: number;

  constructor(config: ConfigService) {
    const value = Number(config.get("ATTENDANCE_RETRO_DAYS") ?? DEFAULT_RETRO_DAYS);
    this.retroDays = Number.isInteger(value) && value >= 0 ? value : DEFAULT_RETRO_DAYS;
  }

  /**
   * Queue some days of one employee. With `spill`, the day before and after each date are
   * queued too, because a punch near midnight can belong to a neighbouring day's shift.
   */
  async queueDays(
    db: DbOrTx,
    organizationId: string,
    employeeId: string,
    workDates: string[],
    opts: { spill?: boolean } = {}
  ): Promise<number> {
    const dates = opts.spill ? workDates.flatMap(punchRecalcDates) : workDates;
    return enqueueRecalcDays(
      db,
      dates.map((work_date) => ({ organization_id: organizationId, employee_id: employeeId, work_date }))
    );
  }

  /**
   * Queue every day from `from` to `to` (inclusive) for the target's employees, in one
   * statement. Days before an employee joined or after their last day are left out (unless
   * `keepOutsideEmployment`, used when those dates just changed so old rows get removed),
   * and the range is cut to [today - retro days, tomorrow]. Returns how many days were queued.
   */
  async queueRange(
    db: DbOrTx,
    organizationId: string,
    target: RecalcTarget,
    from: string,
    to: string,
    opts: { keepOutsideEmployment?: boolean } = {}
  ): Promise<number> {
    const days = this.rangeDays(organizationId, target, from, to, opts);
    if (!days) return 0;
    const result = await db.execute(sql`
      INSERT INTO attendance_recalc_queue (organization_id, employee_id, work_date)
      ${days}
      ON CONFLICT (employee_id, work_date) DO UPDATE
        SET queued_at = clock_timestamp(), not_before = now(), attempts = 0, last_error = NULL
    `);
    return result.rowCount ?? 0;
  }

  /** How many days `queueRange` would queue, without queueing them (same limits). */
  async countRange(db: DbOrTx, organizationId: string, target: RecalcTarget, from: string, to: string): Promise<number> {
    const days = this.rangeDays(organizationId, target, from, to);
    if (!days) return 0;
    const result = await db.execute(sql`SELECT count(*)::int AS n FROM (${days}) AS x`);
    return Number((result.rows[0] as { n: number } | undefined)?.n ?? 0);
  }

  /** SELECT of (organization_id, employee_id, work_date) for a range, or null when nobody is targeted. */
  private rangeDays(
    organizationId: string,
    target: RecalcTarget,
    from: string,
    to: string,
    opts: { keepOutsideEmployment?: boolean } = {}
  ) {
    const who = this.targetFilter(target);
    if (!who) return null;
    const employed = opts.keepOutsideEmployment
      ? sql`true`
      : sql`(e.join_date IS NULL OR d::date >= e.join_date) AND (e.end_date IS NULL OR d::date <= e.end_date)`;
    return sql`
      SELECT e.organization_id, e.id, d::date
      FROM employees e
      CROSS JOIN generate_series(
        GREATEST(${from}::date, current_date - ${this.retroDays}::int),
        LEAST(${to}::date, current_date + 1),
        interval '1 day'
      ) AS d
      WHERE e.organization_id = ${organizationId}
        AND ${who}
        AND ${employed}`;
  }

  /** The earliest date a settings change may reach back to. */
  retroFloor(today: string): string {
    const [y, m, d] = today.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d - this.retroDays)).toISOString().slice(0, 10);
  }

  /** SQL condition on `e` (employees) for the target, or null when nobody is targeted. */
  private targetFilter(target: RecalcTarget) {
    const list = (ids: string[]) => sql.join(ids.map((id) => sql`${id}::uuid`), sql`, `);
    if ("all" in target) return sql`true`;
    if ("employeeIds" in target) {
      return target.employeeIds.length ? sql`e.id IN (${list(target.employeeIds)})` : null;
    }
    if ("departmentIds" in target) {
      return target.departmentIds.length ? sql`e.department_id IN (${list(target.departmentIds)})` : null;
    }
    if ("branchIds" in target) {
      return target.branchIds.length ? sql`e.branch_id IN (${list(target.branchIds)})` : null;
    }
    return target.groupIds.length
      ? sql`e.id IN (SELECT m.employee_id FROM employee_group_members m WHERE m.employee_group_id IN (${list(target.groupIds)}))`
      : null;
  }
}
