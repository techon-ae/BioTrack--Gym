import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { branches, departments, employee_groups, employees, and, asc, eq, sql } from "@biometric/db";
import {
  MAX_REPORT_EXPORT_ROWS,
  MAX_REPORT_RANGE_DAYS,
  columnsFor,
  daysBetween,
  isRealDate,
  monthRange,
  reportDefinition,
  type ReportKind,
  type ReportResult,
  type ReportRow,
  type ResolvedScope,
} from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { departmentWhere, employeeWhere } from "../../common/scope/scope-filter";
import type { ReportContext, ReportQuery } from "./report-sql";
import type { ReportQueryDto } from "./dto";
import * as day from "./queries/day-reports";
import * as period from "./queries/period-reports";
import * as punchReports from "./queries/punch-reports";
import { monthlyGrid } from "./queries/monthly-grid";

type Builder = (ctx: ReportContext) => ReportQuery;

/** Each report that is one SQL query. The two monthly grids are laid out in code instead. */
const QUERIES: Partial<Record<ReportKind, Builder>> = {
  transaction: punchReports.transaction,
  time_card: punchReports.timeCard,
  first_last: punchReports.firstLast,
  first_in_last_out: punchReports.firstInLastOut,
  daily_time_card: day.dailyTimeCard,
  daily_worked_hours: day.dailyWorkedHours,
  daily_overtime: day.dailyOvertime,
  daily_leave: day.dailyLeave,
  daily_late_in: day.dailyLateIn,
  daily_early_out: day.dailyEarlyOut,
  daily_absent: day.dailyAbsent,
  daily_paired_punch: punchReports.pairedPunch,
  weekly_worked_hours: period.weeklyWorkedHours,
  weekly_overtime: period.weeklyOvertime,
  monthly_worked_hours: period.monthlyWorkedHours,
  monthly_overtime: period.monthlyOvertime,
  monthly_absences: period.monthlyAbsences,
  summary_employee: period.summaryEmployee,
  summary_department: period.summaryDepartment,
  summary_group: period.summaryGroup,
  summary_leave_balance: period.summaryLeaveBalance,
};

const DEFAULT_PAGE_SIZE = 50;

export interface ReportRun extends ReportResult {
  /** An export that hit the row limit. */
  truncated: boolean;
}

/**
 * Module 14. Every report is a question asked of tables that already exist; nothing is
 * stored. Each runs for one company, limited to the people the viewer may see.
 */
@Injectable()
export class ReportsService {
  constructor(private readonly databaseService: DatabaseService) {}

  private get db() {
    return this.databaseService.db;
  }

  /** The dates a report reads: the chosen range, or the whole month for a monthly report. */
  private dates(kind: ReportKind, q: ReportQueryDto): { from: string; to: string } {
    if (!isRealDate(q.from) || !isRealDate(q.to)) throw new BadRequestException("Enter valid dates.");
    if (reportDefinition(kind)?.period === "month") return monthRange(q.from);
    if (q.to < q.from) throw new BadRequestException("The end date cannot be before the start date.");
    if (daysBetween(q.from, q.to) + 1 > MAX_REPORT_RANGE_DAYS) {
      throw new BadRequestException(`Choose at most ${MAX_REPORT_RANGE_DAYS} days.`);
    }
    return { from: q.from, to: q.to };
  }

  /** One page of a report, or (for an export) the first rows up to the file limit. */
  async run(
    organizationId: string,
    scope: ResolvedScope,
    kind: string,
    q: ReportQueryDto,
    forExport = false
  ): Promise<ReportRun> {
    const def = reportDefinition(kind);
    if (!def) throw new NotFoundException("There is no such report.");
    const { from, to } = this.dates(def.kind, q);
    const ctx: ReportContext = {
      organizationId,
      scope,
      from,
      to,
      filters: { branchId: q.branchId, departmentId: q.departmentId, groupId: q.groupId, search: q.search },
    };
    const page = forExport ? 1 : (q.page ?? 1);
    const pageSize = forExport ? MAX_REPORT_EXPORT_ROWS + 1 : (q.pageSize ?? DEFAULT_PAGE_SIZE);
    const offset = (page - 1) * pageSize;

    let rows: ReportRow[];
    let total: number;
    if (def.grid) {
      ({ rows, total } = await monthlyGrid(this.db, ctx, def.grid, pageSize, offset));
    } else {
      ({ rows, total } = await this.page(QUERIES[def.kind]!(ctx), pageSize, offset));
    }
    const truncated = forExport && rows.length > MAX_REPORT_EXPORT_ROWS;
    return {
      kind: def.kind,
      from,
      to,
      columns: columnsFor(def, from, to),
      rows: truncated ? rows.slice(0, MAX_REPORT_EXPORT_ROWS) : rows,
      total,
      page,
      pageSize: forExport ? MAX_REPORT_EXPORT_ROWS : pageSize,
      truncated,
    };
  }

  /** Wraps a report query with the total count, ordering and paging. Keys starting with "_" are internal. */
  private async page(query: ReportQuery, limit: number, offset: number): Promise<{ rows: ReportRow[]; total: number }> {
    const result = await this.db.execute(sql`
      SELECT count(*) OVER ()::int AS "__total", r.*
      FROM (${query.inner}) r
      ORDER BY ${query.order}
      LIMIT ${limit} OFFSET ${offset}`);
    const raw = result.rows as Record<string, unknown>[];
    const rows = raw.map((row) => {
      const out: ReportRow = {};
      for (const [key, value] of Object.entries(row)) {
        if (!key.startsWith("_")) out[key] = value as ReportRow[string];
      }
      return out;
    });
    return { rows, total: raw.length ? Number(raw[0].__total) : 0 };
  }

  /** Departments and groups the viewer may pick in the filter bar. */
  async options(organizationId: string, scope: ResolvedScope) {
    const [departmentRows, groupRows] = await Promise.all([
      this.db
        .select({ value: departments.id, label: departments.name, description: branches.name })
        .from(departments)
        .innerJoin(branches, eq(departments.branch_id, branches.id))
        .where(and(eq(departments.organization_id, organizationId), eq(departments.is_active, true), departmentWhere(scope)))
        .orderBy(asc(branches.name), asc(departments.name)),
      // A group is listed when at least one of its people is in the viewer's reach.
      this.db
        .select({ value: employee_groups.id, label: employee_groups.name })
        .from(employee_groups)
        .where(
          and(
            eq(employee_groups.organization_id, organizationId),
            sql`EXISTS (SELECT 1 FROM employee_group_members m JOIN ${employees} ON ${employees.id} = m.employee_id
              WHERE m.employee_group_id = ${employee_groups.id}
              ${employeeWhere(scope) ? sql`AND ${employeeWhere(scope)}` : sql``})`
          )
        )
        .orderBy(asc(employee_groups.name)),
    ]);
    return { departments: departmentRows, groups: groupRows };
  }
}
