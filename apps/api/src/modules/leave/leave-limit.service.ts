import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import {
  branches,
  employee_group_members,
  employees,
  leave_adjustments,
  leave_policies,
  requests,
  and,
  eq,
  inArray,
  sql,
  type Database,
} from "@biometric/db";
import { balanceFor, dateRange, leaveShortfall, leaveTypeLabel, storedToInput, type LeaveType } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { PreviewService } from "../shifts/preview.service";

type DbOrTx = Database | Parameters<Parameters<Database["transaction"]>[0]>[0];

export interface LeaveAsked {
  employeeId: string;
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  /** The request being decided, so it is not counted against itself. */
  excludeRequestId?: string;
}

/** Throws when the days are not there. `countPending`: waiting requests hold their days too. */
export type LeaveLimit = (db: DbOrTx, opts: { countPending: boolean }) => Promise<void>;

/**
 * Stops leave beyond the balance. Days used are the working days (not weekends or holidays) of
 * approved requests, past and coming, and for a new request also of waiting ones. A leave type
 * with no yearly allowance is never limited.
 */
@Injectable()
export class LeaveLimitService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly preview: PreviewService
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  /** Does the company limit any leave type? Then a new leave has to say which kind it is. */
  async limitsAnyType(organizationId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: leave_policies.id })
      .from(leave_policies)
      .where(and(eq(leave_policies.organization_id, organizationId), sql`${leave_policies.days_per_year} IS NOT NULL`))
      .limit(1);
    return Boolean(row);
  }

  /**
   * Reads what stays the same (allowance, calendar) and returns the check to run inside the
   * transaction that saves the request. Null when this leave type has no limit.
   */
  async prepare(organizationId: string, asked: LeaveAsked): Promise<LeaveLimit | null> {
    const [policy] = await this.db
      .select({ days: leave_policies.days_per_year })
      .from(leave_policies)
      .where(and(eq(leave_policies.organization_id, organizationId), eq(leave_policies.leave_type, asked.leaveType)));
    if (!policy || policy.days === null) return null;

    const [person] = await this.db
      .select({ joinDate: employees.join_date, endDate: employees.end_date, departmentId: employees.department_id, timezone: branches.timezone })
      .from(employees)
      .innerJoin(branches, eq(branches.id, employees.branch_id))
      .where(and(eq(employees.organization_id, organizationId), eq(employees.id, asked.employeeId)));
    if (!person) throw new NotFoundException("Employee not found.");
    const groups = await this.db
      .select({ id: employee_group_members.employee_group_id })
      .from(employee_group_members)
      .where(and(eq(employee_group_members.organization_id, organizationId), eq(employee_group_members.employee_id, asked.employeeId)));
    const context = { employeeId: asked.employeeId, departmentId: person.departmentId, groupIds: groups.map((g) => g.id) };

    const askedDates = dateRange(asked.startDate, asked.endDate);
    const years = [...new Set(askedDates.map((d) => Number(d.slice(0, 4))))];
    const working = new Map<number, Set<string>>();
    for (const year of years) {
      const calendar = await this.preview.dayCalendar(organizationId, dateRange(`${year}-01-01`, `${year}-12-31`));
      working.set(year, new Set(calendar.daysFor(context).filter((d) => d.dayType === "WORKING").map((d) => d.date)));
    }

    return async (db, { countPending }) => {
      // One check at a time per person, so two requests sent together cannot both take the last days.
      await db.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`leave:${asked.employeeId}`}))`);
      const others = await db
        .select({ id: requests.id, startAt: requests.start_at, endAt: requests.end_at })
        .from(requests)
        .where(
          and(
            eq(requests.organization_id, organizationId),
            eq(requests.employee_id, asked.employeeId),
            eq(requests.type, "LEAVE"),
            eq(requests.leave_type, asked.leaveType),
            inArray(requests.status, countPending ? ["APPROVED", "PENDING"] : ["APPROVED"])
          )
        );
      const booked = others
        .filter((r) => r.id !== asked.excludeRequestId)
        .flatMap((r) => {
          const days = storedToInput({ type: "LEAVE", employeeId: asked.employeeId, punchTime: null, punchState: null, ...r }, person.timezone);
          return days.startDate && days.endDate ? dateRange(days.startDate, days.endDate) : [];
        });

      for (const year of years) {
        const [adjusted] = await db
          .select({ days: sql<number>`coalesce(sum(${leave_adjustments.days}), 0)::float` })
          .from(leave_adjustments)
          .where(
            and(
              eq(leave_adjustments.organization_id, organizationId),
              eq(leave_adjustments.employee_id, asked.employeeId),
              eq(leave_adjustments.leave_type, asked.leaveType),
              eq(leave_adjustments.year, year)
            )
          );
        const { entitled } = balanceFor({ leaveType: asked.leaveType, daysPerYear: Number(policy.days) }, year, person, { adjusted: 0, taken: 0, booked: 0, pending: 0 });
        const short = leaveShortfall({
          allowance: (entitled ?? 0) + Number(adjusted?.days ?? 0),
          booked,
          asked: askedDates,
          working: working.get(year)!,
        });
        if (!short) continue;
        throw new ConflictException(
          `Not enough ${leaveTypeLabel(asked.leaveType)} for ${year}: ${short.available} ${short.available === 1 ? "day" : "days"} available, ` +
            `this request needs ${short.needed}. Approved${countPending ? " and waiting" : ""} requests already count. ` +
            `HR can add days under Employee Leave > Balances.`
        );
      }
    };
  }

  /** The kind of leave is required once the company limits any of them. */
  async assertKindChosen(organizationId: string, leaveType: string | null | undefined): Promise<void> {
    if (!leaveType && (await this.limitsAnyType(organizationId))) throw new BadRequestException("Choose the kind of leave.");
  }
}
