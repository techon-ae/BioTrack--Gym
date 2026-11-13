import { sql } from "drizzle-orm";
import type { Database } from "./client";
import { attendance_recalc_queue } from "./schema/attendance";

/** One employee-day whose attendance must be worked out again. */
export interface RecalcDay {
  organization_id: string;
  employee_id: string;
  work_date: string; // YYYY-MM-DD
}

/** A database handle or an open transaction: anything that can insert. */
type Inserter = Pick<Database, "insert">;

const CHUNK = 5000;

/**
 * Put employee-days on the attendance recalculation queue. The single writer for the queue.
 *
 * Always an upsert: a day already waiting gets a fresh `queued_at`, so if the engine is
 * working on that day right now it sees the change and keeps the row for another pass.
 * (With "do nothing" the change would be lost.) Earlier failures are cleared, since the
 * inputs changed. Duplicates in `days` are ignored.
 */
export async function enqueueRecalcDays(db: Inserter, days: RecalcDay[]): Promise<number> {
  const unique = [...new Map(days.map((d) => [`${d.employee_id}|${d.work_date}`, d])).values()];
  for (let i = 0; i < unique.length; i += CHUNK) {
    await db
      .insert(attendance_recalc_queue)
      .values(unique.slice(i, i + CHUNK))
      .onConflictDoUpdate({
        target: [attendance_recalc_queue.employee_id, attendance_recalc_queue.work_date],
        set: {
          queued_at: sql`clock_timestamp()`,
          not_before: sql`now()`,
          attempts: 0,
          last_error: null,
        },
      });
  }
  return unique.length;
}

/** The date `days` days after (or before) a YYYY-MM-DD date. */
export function shiftDate(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/**
 * The days a punch on this local date can change: a night shift that started the day
 * before, and a shift that starts just after midnight the next day.
 */
export function punchRecalcDates(localDate: string): string[] {
  return [shiftDate(localDate, -1), localDate, shiftDate(localDate, 1)];
}
