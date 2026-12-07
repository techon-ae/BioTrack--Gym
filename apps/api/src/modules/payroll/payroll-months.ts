import { ConflictException } from "@nestjs/common";
import { payroll_runs, and, eq, inArray, sql } from "@biometric/db";
import type { DatabaseService } from "../../database/database.service";

export type PayrollTx = Parameters<Parameters<DatabaseService["db"]["transaction"]>[0]>[0];
type Db = DatabaseService["db"] | PayrollTx;

/** The same lock calculating, finalising and reopening take, so one-off pay never races them. */
export async function lockPayroll(tx: PayrollTx, organizationId: string) {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`payroll-run:${organizationId}`}))`);
}

/** The company's finalised months (YYYY-MM). */
export async function finalMonths(db: Db, organizationId: string): Promise<Set<string>> {
  const rows = await db
    .select({ month: payroll_runs.month })
    .from(payroll_runs)
    .where(and(eq(payroll_runs.organization_id, organizationId), eq(payroll_runs.status, "FINAL")));
  return new Set(rows.map((r) => r.month));
}

/** Refuses a change to the pay of a finalised month. */
export async function assertMonthsOpen(tx: PayrollTx, organizationId: string, months: readonly string[]) {
  if (!months.length) return;
  const final = await finalMonths(tx, organizationId);
  const closed = months.filter((m) => final.has(m)).sort();
  if (closed.length) {
    throw new ConflictException(`The payroll of ${closed.join(", ")} is finalised. A Company Admin must reopen it before this can change.`);
  }
}

/** A draft of a changed month must be calculated again before it can be finalised. */
export async function markMonthsChanged(tx: PayrollTx, organizationId: string, months: readonly string[]) {
  if (!months.length) return;
  await tx
    .update(payroll_runs)
    .set({ inputs_changed_at: new Date() })
    .where(and(eq(payroll_runs.organization_id, organizationId), eq(payroll_runs.status, "DRAFT"), inArray(payroll_runs.month, [...months])));
}
