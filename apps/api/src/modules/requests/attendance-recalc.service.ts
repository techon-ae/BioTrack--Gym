import { Injectable } from "@nestjs/common";
import { attendance_recalc_queue } from "@biometric/db";
import type { DatabaseService } from "../../database/database.service";

type Tx = Parameters<Parameters<DatabaseService["db"]["transaction"]>[0]>[0];

/**
 * Stand-in for "recalculate these days" until the attendance engine (Module 12) exists:
 * the days go into the same queue new punches already fill, and Module 12 works through
 * it. Called inside the caller's transaction so a decision and its recalculation land
 * together or not at all.
 */
@Injectable()
export class AttendanceRecalcService {
  async queueDays(tx: Tx, organizationId: string, employeeId: string, workDates: string[]): Promise<void> {
    if (workDates.length === 0) return;
    await tx
      .insert(attendance_recalc_queue)
      .values(workDates.map((work_date) => ({ organization_id: organizationId, employee_id: employeeId, work_date })))
      .onConflictDoNothing();
  }
}
