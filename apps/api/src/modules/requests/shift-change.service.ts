import { BadRequestException, Injectable } from "@nestjs/common";
import { requests, schedule_assignments, and, eq, sql, type Database } from "@biometric/db";
import { addDays } from "@biometric/shared";
import { AssignmentsService } from "../shifts/assignments.service";
import { RosterService } from "../shifts/roster.service";

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

export interface ShiftChange {
  employeeId: string;
  shiftId: string;
  startDate: string;
  endDate: string;
}

/**
 * What an approved shift change does: it gives the employee the asked shift as a temporary shift for
 * those days. Revoking takes the days that have not happened yet away again.
 */
@Injectable()
export class ShiftChangeService {
  constructor(
    private readonly assignments: AssignmentsService,
    private readonly roster: RosterService
  ) {}

  /** Throws when the change cannot be made: the days are over, no such shift, or another temporary shift is there. */
  async check(organizationId: string, change: ShiftChange): Promise<void> {
    const today = await this.roster.today(organizationId);
    if (change.startDate < today) {
      throw new BadRequestException(`A shift change can start today (${today}) or later: finished days are locked for payroll.`);
    }
    await this.assignments.assertTemporaryFree(organizationId, change);
  }

  /** Saves the temporary shift inside the approval's transaction and remembers it on the request. */
  async apply(tx: Tx, organizationId: string, requestId: string, change: ShiftChange, actorId: string): Promise<void> {
    // One at a time per person, so two approvals cannot both put a shift on the same days.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`shift-change:${change.employeeId}`}))`);
    await this.check(organizationId, change);
    const [row] = await tx
      .insert(schedule_assignments)
      .values({
        organization_id: organizationId,
        shift_id: change.shiftId,
        target_type: "EMPLOYEE",
        employee_id: change.employeeId,
        start_date: change.startDate,
        end_date: change.endDate,
        is_temporary: true,
        created_by_user_id: actorId,
      })
      .returning({ id: schedule_assignments.id });
    await tx
      .update(requests)
      .set({ assignment_id: row.id })
      .where(and(eq(requests.organization_id, organizationId), eq(requests.id, requestId)));
  }

  /** Removes the temporary shift, or ends it yesterday when it has already started. Past days stay. */
  async undo(tx: Tx, organizationId: string, requestId: string): Promise<void> {
    const [row] = await tx
      .select({ id: schedule_assignments.id, startDate: schedule_assignments.start_date, endDate: schedule_assignments.end_date })
      .from(requests)
      .innerJoin(schedule_assignments, eq(schedule_assignments.id, requests.assignment_id))
      .where(and(eq(requests.organization_id, organizationId), eq(requests.id, requestId)));
    if (!row) return;
    const today = await this.roster.today(organizationId);
    const mine = and(eq(schedule_assignments.organization_id, organizationId), eq(schedule_assignments.id, row.id));
    if (row.startDate >= today) {
      await tx.delete(schedule_assignments).where(mine);
    } else if (row.endDate === null || row.endDate >= today) {
      await tx.update(schedule_assignments).set({ end_date: addDays(today, -1), updated_at: new Date() }).where(mine);
    }
  }
}
