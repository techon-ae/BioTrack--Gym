import { Injectable } from "@nestjs/common";
import { branches, departments, and, asc, eq } from "@biometric/db";
import type { ResolvedScope } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { departmentWhere } from "../../common/scope/scope-filter";

/** Choices for the attendance filter bar, limited to what the person may see. */
@Injectable()
export class AttendanceFiltersService {
  constructor(private readonly databaseService: DatabaseService) {}

  /** Active departments in reach, optionally of one branch: `{ value, label, description }` for a Select. */
  async departments(organizationId: string, scope: ResolvedScope, branchId?: string) {
    return this.databaseService.db
      .select({ value: departments.id, label: departments.name, description: branches.name })
      .from(departments)
      .innerJoin(branches, eq(departments.branch_id, branches.id))
      .where(
        and(
          eq(departments.organization_id, organizationId),
          eq(departments.is_active, true),
          departmentWhere(scope),
          branchId ? eq(departments.branch_id, branchId) : undefined
        )
      )
      .orderBy(asc(branches.name), asc(departments.name));
  }
}
