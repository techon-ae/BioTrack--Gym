import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { branches, departments, member_groups, members, and, asc, eq, sql } from "@biometric/db";
import {
  MAX_REPORT_EXPORT_ROWS,
  MAX_REPORT_RANGE_DAYS,
  REPORT_MEMBER_OPTIONS_LIMIT,
  columnsFor,
  daysBetween,
  isRealDate,
  monthRange,
  needsMember,
  reportDefinition,
  type ReportKind,
  type ReportResult,
  type ReportRow,
  type ResolvedScope,
} from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { departmentWhere, memberWhere } from "../../common/scope/scope-filter";
import { fullName, nameOrCode, type ReportContext, type ReportQuery } from "./report-sql";
import type { ReportQueryDto } from "./dto";
import * as punchReports from "./queries/punch-reports";
import * as deskReports from "./queries/desk-reports";
import * as inventoryReports from "./queries/inventory-reports";
import * as accountReports from "./queries/account-reports";
import { optionPaging, type OptionPaging } from "../../common/utils/option-paging";
import * as membershipReports from "./queries/membership-reports";

type Builder = (ctx: ReportContext) => ReportQuery;

/** Each report is one SQL query. */
const QUERIES: Record<ReportKind, Builder> = {
  daily: accountReports.daily,
  billing: accountReports.billing,
  person_balance: accountReports.personBalance,
  active_subscriptions: membershipReports.activeSubscriptions,
  new_subscriptions: membershipReports.newSubscriptions,
  expired_subscriptions: membershipReports.expiredSubscriptions,
  new_clients: membershipReports.newClients,
  old_renewing_clients: membershipReports.oldRenewingClients,
  new_renewing_clients: membershipReports.newRenewingClients,
  non_renewing_clients: membershipReports.nonRenewingClients,
  trainer_sessions: membershipReports.trainerSessions,
  transaction: punchReports.transaction,
  product_sales: inventoryReports.productSales,
  sales: inventoryReports.sales,
  day_passes: inventoryReports.dayPasses,
  collections: deskReports.collections,
  outstanding_dues: deskReports.outstandingDues,
  member_list: deskReports.memberList,
  absent_members: deskReports.absentMembers,
  stock_on_hand: inventoryReports.stockOnHand,
};

const DEFAULT_PAGE_SIZE = 50;

export interface ReportRun extends ReportResult {
  /** An export that hit the row limit. */
  truncated: boolean;
}

/**
 * Reports. Every report is a question asked of tables that already exist; nothing is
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
    // A report "as of now" has no dates: the day the client sends (its today) is the day it is read for.
    if (reportDefinition(kind)?.period === "now") return { from: q.to, to: q.to };
    if (q.to < q.from) throw new BadRequestException("The end date cannot be before the start date.");
    if (daysBetween(q.from, q.to) + 1 > MAX_REPORT_RANGE_DAYS) {
      throw new BadRequestException(`Choose at most ${MAX_REPORT_RANGE_DAYS} days.`);
    }
    return { from: q.from, to: q.to };
  }

  /**
   * One page of a report, or (for an export) the first `exportLimit` rows: the file limit, smaller
   * for a PDF. One extra row is read to know whether the file was cut.
   */
  async run(
    organizationId: string,
    scope: ResolvedScope,
    kind: string,
    q: ReportQueryDto,
    exportLimit?: number
  ): Promise<ReportRun> {
    const forExport = exportLimit !== undefined;
    const limit = exportLimit ?? MAX_REPORT_EXPORT_ROWS;
    const def = reportDefinition(kind);
    if (!def) throw new NotFoundException("There is no such report.");
    const { from, to } = this.dates(def.kind, q);
    const ctx = this.context(organizationId, scope, q, { from, to });
    const page = forExport ? 1 : (q.page ?? 1);
    const pageSize = forExport ? limit + 1 : (q.pageSize ?? DEFAULT_PAGE_SIZE);
    const offset = (page - 1) * pageSize;

    let rows: ReportRow[];
    let total: number;
    if (needsMember(def) && !q.memberId) {
      // A report about one person: nothing until someone is picked.
      rows = [];
      total = 0;
    } else {
      ({ rows, total } = await this.page(QUERIES[def.kind](ctx), pageSize, offset));
    }
    const truncated = forExport && rows.length > limit;
    return {
      kind: def.kind,
      from,
      to,
      columns: columnsFor(def),
      rows: truncated ? rows.slice(0, limit) : rows,
      total,
      page,
      pageSize: forExport ? limit : pageSize,
      truncated,
    };
  }

  private context(organizationId: string, scope: ResolvedScope, q: ReportQueryDto, dates: { from: string; to: string }): ReportContext {
    return {
      organizationId,
      scope,
      ...dates,
      filters: { memberId: q.memberId, branchId: q.branchId, departmentId: q.departmentId, groupId: q.groupId, search: q.search },
    };
  }

  /** People in the viewer's reach for the member picker (name or code, at most `REPORT_MEMBER_OPTIONS_LIMIT`). */
  async memberOptions(organizationId: string, scope: ResolvedScope, search?: string, paging: OptionPaging = optionPaging(undefined, undefined, REPORT_MEMBER_OPTIONS_LIMIT)) {
    return this.db
      .select({
        value: members.id,
        label: fullName,
        description: sql<string>`concat_ws(', ', ${members.member_code}, ${departments.name})`,
      })
      .from(members)
      .leftJoin(departments, eq(members.department_id, departments.id))
      .where(and(eq(members.organization_id, organizationId), memberWhere(scope), nameOrCode(search)))
      .orderBy(asc(members.first_name), asc(members.member_code), asc(members.id))
      .limit(paging.limit)
      .offset(paging.offset);
  }

  /**
   * Wraps a report query with the total count, ordering and paging. Keys starting with "_" are internal;
   * `finish` may use them to fill in cells that SQL cannot work out, before they are dropped.
   */
  private async page(
    query: ReportQuery,
    limit: number,
    offset: number,
    finish?: (raw: Record<string, unknown>[]) => Promise<void>
  ): Promise<{ rows: ReportRow[]; total: number }> {
    const result = await this.db.execute(sql`
      SELECT count(*) OVER ()::int AS "__total", r.*
      FROM (${query.inner}) r
      ORDER BY ${query.order}
      LIMIT ${limit} OFFSET ${offset}`);
    const raw = result.rows as Record<string, unknown>[];
    if (finish && raw.length) await finish(raw);
    const rows = raw.map((row) => {
      const out: ReportRow = {};
      for (const [key, value] of Object.entries(row)) {
        if (!key.startsWith("_")) out[key] = value as ReportRow[string];
      }
      return out;
    });
    return { rows, total: raw.length ? Number(raw[0].__total) : 0 };
  }

  /** The filters a report was run with, in words, for the header of a printed (PDF) report. */
  async filterLabels(organizationId: string, q: ReportQueryDto): Promise<string[]> {
    const none = "00000000-0000-0000-0000-000000000000";
    const result = await this.db.execute(sql`SELECT
      (SELECT ${branches.name} FROM ${branches} WHERE ${branches.id} = ${q.branchId ?? none} AND ${branches.organization_id} = ${organizationId}) AS "branch",
      (SELECT ${departments.name} FROM ${departments} WHERE ${departments.id} = ${q.departmentId ?? none} AND ${departments.organization_id} = ${organizationId}) AS "department",
      (SELECT ${member_groups.name} FROM ${member_groups} WHERE ${member_groups.id} = ${q.groupId ?? none} AND ${member_groups.organization_id} = ${organizationId}) AS "group",
      (SELECT concat(${fullName}, ' (', ${members.member_code}, ')') FROM ${members} WHERE ${members.id} = ${q.memberId ?? none} AND ${members.organization_id} = ${organizationId}) AS "member"`);
    const { branch, department, group, member } = (result.rows[0] ?? {}) as {
      branch?: string | null;
      department?: string | null;
      group?: string | null;
      member?: string | null;
    };
    return [
      member && `Member: ${member}`,
      branch && `Branch: ${branch}`,
      department && `Department: ${department}`,
      group && `Group: ${group}`,
      q.search && `Search: ${q.search}`,
    ].filter((label): label is string => Boolean(label));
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
        .select({ value: member_groups.id, label: member_groups.name })
        .from(member_groups)
        .where(
          and(
            eq(member_groups.organization_id, organizationId),
            sql`EXISTS (SELECT 1 FROM member_group_members m JOIN ${members} ON ${members.id} = m.member_id
              WHERE m.member_group_id = ${member_groups.id}
              ${memberWhere(scope) ? sql`AND ${memberWhere(scope)}` : sql``})`
          )
        )
        .orderBy(asc(member_groups.name)),
    ]);
    return { departments: departmentRows, groups: groupRows };
  }
}
