import { Injectable } from "@nestjs/common";
import { daily_attendances, and, eq, sql } from "@biometric/db";
import { computeDay, isLocked, type AttendanceOutcome } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import type { DbOrTx } from "../attendance-queue/recalc-queue.service";
import { AttendanceEventsService } from "../attendance-live/attendance-events.service";
import { AttendanceInputsService, type DayInputs, type OrgSnapshot } from "./attendance-inputs.service";

/** What happened to one employee-day. */
export interface DayRun {
  outcome: AttendanceOutcome;
  inputs: DayInputs;
  saved: "UPSERTED" | "DELETED" | "NONE";
}

/**
 * Runs the attendance engine for one employee-day and saves the result.
 *
 * Each day runs in its own transaction holding a lock on that employee-day, so two
 * workers (or two API instances) never write the same day at once. The result replaces
 * the old row; a day that gets no result (before joining, after leaving, no shift) has
 * its old row removed. Raw punches are only read, never changed.
 */
@Injectable()
export class AttendanceEngineService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly inputsService: AttendanceInputsService,
    private readonly events: AttendanceEventsService
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  /** A snapshot for a single day (the explain view and "recalculate now"). */
  snapshotFor(organizationId: string, employeeId: string, workDate: string): Promise<OrgSnapshot> {
    return this.inputsService.snapshot(organizationId, [employeeId], workDate, workDate);
  }

  /** Works out a day without saving anything. */
  async preview(snap: OrgSnapshot, employeeId: string, workDate: string): Promise<DayRun | null> {
    const inputs = await this.inputsService.loadDay(this.db, snap, employeeId, workDate, new Date());
    return inputs ? { inputs, outcome: computeDay(inputs.input), saved: "NONE" } : null;
  }

  /**
   * Works out a day and saves it. Returns null when the employee no longer exists, or the day is in a
   * locked period (its saved result stays as it was). After the commit, open live streams are told the day changed.
   */
  async recalculate(snap: OrgSnapshot, employeeId: string, workDate: string): Promise<DayRun | null> {
    if (isLocked(workDate, snap.lockedBefore)) return null;
    const run = await this.db.transaction(async (tx): Promise<DayRun | null> => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${`${employeeId}:${workDate}`}, 0))`);
      const inputs = await this.inputsService.loadDay(tx, snap, employeeId, workDate, new Date());
      if (!inputs) return null;
      const outcome = computeDay(inputs.input);
      const saved = await this.save(tx, snap.organizationId, employeeId, workDate, inputs, outcome);
      return { inputs, outcome, saved };
    });
    if (run && run.saved !== "NONE") {
      this.events.dayChanged({
        orgId: snap.organizationId,
        employeeId,
        workDate,
        branchId: run.inputs.branchId,
        departmentId: run.inputs.departmentId,
      });
    }
    return run;
  }

  private async save(
    tx: DbOrTx,
    organizationId: string,
    employeeId: string,
    workDate: string,
    inputs: DayInputs,
    outcome: AttendanceOutcome
  ): Promise<DayRun["saved"]> {
    if (outcome.kind === "SKIP") {
      const removed = await tx
        .delete(daily_attendances)
        .where(
          and(
            eq(daily_attendances.organization_id, organizationId),
            eq(daily_attendances.employee_id, employeeId),
            eq(daily_attendances.work_date, workDate)
          )
        )
        .returning({ id: daily_attendances.id });
      return removed.length ? "DELETED" : "NONE";
    }

    const r = outcome.result;
    const values = {
      branch_id: inputs.branchId,
      department_id: inputs.departmentId,
      shift_id: inputs.shiftId,
      rule_set_id: r.ruleSetId,
      status: r.status,
      day_type: r.dayType,
      provisional: r.provisional,
      shift_over: r.shiftOver,
      first_in_at: r.firstInAt,
      last_out_at: r.lastOutAt,
      scheduled_minutes: r.scheduledMinutes,
      worked_minutes: r.workedMinutes,
      break_minutes: r.breakMinutes,
      late_minutes: r.lateMinutes,
      early_leave_minutes: r.earlyLeaveMinutes,
      overtime_minutes: r.overtimeMinutes,
      ot_level1_minutes: r.overtimeLevels[0],
      ot_level2_minutes: r.overtimeLevels[1],
      ot_level3_minutes: r.overtimeLevels[2],
      leave_request_id: r.leaveRequestId,
      calculated_at: new Date(),
    };
    await tx
      .insert(daily_attendances)
      .values({ organization_id: organizationId, employee_id: employeeId, work_date: workDate, ...values })
      .onConflictDoUpdate({ target: [daily_attendances.employee_id, daily_attendances.work_date], set: values });
    return "UPSERTED";
  }
}
