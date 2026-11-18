import { daily_attendances, departments, employees, branches, inArray, and, eq, sql } from "@biometric/db";
import { STATUS_LETTER, reportDayStatus, type DayStatus, type ReportRow } from "@biometric/shared";
import type { Database } from "@biometric/db";
import { dayConditions, fullName, hhmm, type ReportContext } from "../report-sql";

const D = daily_attendances;
const E = employees;

interface GridPerson {
  id: string;
  code: string;
  employee: string;
  department: string;
  __total: number;
}

interface GridDay {
  id: string;
  day: number;
  status: DayStatus;
  /** A day still running: its status can still change. */
  provisional?: boolean;
  firstIn: string | null;
  lastOut: string | null;
}

/** What one day shows: the status letter, or "09:02-17:30" for the in/out grid when there are times. */
export function gridCell(grid: "status" | "times", d: GridDay): string {
  // A running day is not final: "absent so far" shows as not in yet, an open check-in as at work.
  const status = reportDayStatus(d.status, Boolean(d.provisional), Boolean(d.firstIn || d.lastOut));
  if (grid === "status" || (!d.firstIn && !d.lastOut)) return STATUS_LETTER[status];
  return `${d.firstIn ?? "?"}-${d.lastOut ?? "?"}`;
}

/**
 * A month as a grid, one line per person and a column per day. People are paged first (one
 * query), then only their days are read (a second), and the grid is laid out here.
 */
export async function monthlyGrid(
  db: Database,
  ctx: ReportContext,
  grid: "status" | "times",
  limit: number,
  offset: number
): Promise<{ rows: ReportRow[]; total: number }> {
  const peopleResult = await db.execute(sql`
    SELECT count(*) OVER ()::int AS "__total", ${E.id}::text AS "id", ${E.employee_code} AS "code",
      ${fullName} AS "employee", ${departments.name} AS "department"
    FROM ${D}
    JOIN ${E} ON ${E.id} = ${D.employee_id}
    JOIN ${departments} ON ${departments.id} = ${E.department_id}
    WHERE ${dayConditions(ctx)}
    GROUP BY ${E.id}, ${departments.id}
    ORDER BY ${fullName}, ${E.employee_code}
    LIMIT ${limit} OFFSET ${offset}`);
  const people = peopleResult.rows as unknown as GridPerson[];
  if (people.length === 0) return { rows: [], total: 0 };

  // The same conditions as the people above (data access, branch and department of the day), so a
  // person moved to another branch or department shows only the days the viewer may see and asked for.
  const days = (await db
    .select({
      id: sql<string>`${D.employee_id}::text`,
      day: sql<number>`extract(day FROM ${D.work_date})::int`,
      status: D.status,
      provisional: D.provisional,
      firstIn: hhmm(D.first_in_at),
      lastOut: hhmm(D.last_out_at),
    })
    .from(D)
    .innerJoin(E, eq(E.id, D.employee_id))
    .innerJoin(branches, eq(branches.id, D.branch_id))
    .where(
      and(
        dayConditions(ctx),
        inArray(D.employee_id, people.map((p) => p.id))
      )
    )) as unknown as GridDay[];

  const byPerson = new Map<string, GridDay[]>();
  for (const d of days) byPerson.set(d.id, [...(byPerson.get(d.id) ?? []), d]);

  const rows = people.map((p): ReportRow => {
    const row: ReportRow = { code: p.code, employee: p.employee, department: p.department };
    let present = 0;
    let absent = 0;
    for (const d of byPerson.get(p.id) ?? []) {
      row[`d${d.day}`] = gridCell(grid, d);
      if (d.status === "PRESENT") present++;
      if (d.status === "ABSENT" && !d.provisional) absent++;
    }
    if (grid === "status") {
      row.present = present;
      row.absent = absent;
    }
    return row;
  });
  return { rows, total: people[0].__total };
}
