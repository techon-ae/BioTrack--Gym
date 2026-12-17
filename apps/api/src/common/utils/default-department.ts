import { and, departments, eq } from "@biometric/db";
import type { DbOrTx } from "./db-or-tx";

/** The department a member gets when nobody picks one. Terminal imports use it too. */
export const UNASSIGNED_DEPARTMENT = "Unassigned";

/**
 * The branch's "Unassigned" department, made on first use. Call it before opening a transaction
 * that holds the company row lock: a department insert inside it would wait on that lock.
 */
export async function defaultDepartmentId(db: DbOrTx, organizationId: string, branchId: string): Promise<string> {
  await db
    .insert(departments)
    .values({ organization_id: organizationId, branch_id: branchId, name: UNASSIGNED_DEPARTMENT })
    .onConflictDoNothing();
  const [row] = await db
    .select({ id: departments.id })
    .from(departments)
    .where(and(eq(departments.organization_id, organizationId), eq(departments.branch_id, branchId), eq(departments.name, UNASSIGNED_DEPARTMENT)));
  return row.id;
}
