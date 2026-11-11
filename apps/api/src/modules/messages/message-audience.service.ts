import { BadRequestException, ForbiddenException, Injectable } from "@nestjs/common";
import {
  branches,
  departments,
  designation_branches,
  designations,
  devices,
  employees,
  and,
  eq,
  inArray,
} from "@biometric/db";
import { DatabaseService } from "../../database/database.service";
import { inIds } from "../../common/scope/scope-filter";

export interface MessageAudience {
  branchIds: string[];
  departmentIds: string[];
  designationIds: string[];
  employeeId?: string;
}

/**
 * Works out which devices must show a message ("Rule A").
 *
 * Every chosen target is mapped to the branches it belongs to, and the message goes to
 * every active device in those branches:
 *  - branch      -> that branch
 *  - department  -> the department's branch
 *  - designation -> the branches the designation is linked to
 *  - employee    -> the employee's branch
 */
@Injectable()
export class MessageAudienceService {
  constructor(private readonly databaseService: DatabaseService) {}

  private get db() {
    return this.databaseService.db;
  }

  /**
   * Validates the targets against the organization and returns the ids of the active
   * devices that must receive the message. A Branch Admin (branchScope) can only reach
   * devices, branches, departments and employees of their own branch.
   */
  async resolveDeviceIds(
    organizationId: string,
    audience: MessageAudience,
    branchScope: string[] | null
  ): Promise<string[]> {
    const branchIds = new Set<string>();

    await this.collectBranchTargets(organizationId, audience.branchIds, branchScope, branchIds);
    await this.collectDepartmentTargets(organizationId, audience.departmentIds, branchScope, branchIds);
    await this.collectDesignationTargets(organizationId, audience.designationIds, branchIds);
    await this.collectEmployeeTarget(organizationId, audience.employeeId, branchScope, branchIds);

    if (branchIds.size === 0) {
      throw new BadRequestException("The selected targets are not linked to any branch.");
    }

    const rows = await this.db
      .select({ id: devices.id })
      .from(devices)
      .where(
        and(
          eq(devices.organization_id, organizationId),
          eq(devices.is_active, true),
          inArray(devices.branch_id, [...branchIds]),
          inIds(devices.branch_id, branchScope)
        )
      );
    return rows.map((r) => r.id);
  }

  /** Every requested id must exist, be active and belong to this organization. */
  private assertAllFound(label: string, requested: string[], found: number) {
    if (found !== requested.length) {
      throw new BadRequestException(`One or more selected ${label} do not exist or are inactive.`);
    }
  }

  /** A Branch Admin may only target their own branch. */
  private assertBranchInScope(branchScope: string[] | null, branchId: string) {
    if (branchScope && !branchScope.includes(branchId)) {
      throw new ForbiddenException("Your data access does not let you message this branch.");
    }
  }

  /** Chosen branches map to themselves. */
  private async collectBranchTargets(
    organizationId: string,
    ids: string[],
    branchScope: string[] | null,
    into: Set<string>
  ) {
    if (ids.length === 0) return;
    const rows = await this.db
      .select({ id: branches.id })
      .from(branches)
      .where(
        and(
          eq(branches.organization_id, organizationId),
          eq(branches.is_active, true),
          inArray(branches.id, ids)
        )
      );
    this.assertAllFound("branches", ids, rows.length);
    for (const { id } of rows) {
      this.assertBranchInScope(branchScope, id);
      into.add(id);
    }
  }

  /** A department maps to the branch it belongs to. */
  private async collectDepartmentTargets(
    organizationId: string,
    ids: string[],
    branchScope: string[] | null,
    into: Set<string>
  ) {
    if (ids.length === 0) return;
    const rows = await this.db
      .select({ branchId: departments.branch_id })
      .from(departments)
      .where(
        and(
          eq(departments.organization_id, organizationId),
          eq(departments.is_active, true),
          inArray(departments.id, ids)
        )
      );
    this.assertAllFound("departments", ids, rows.length);
    for (const { branchId } of rows) {
      this.assertBranchInScope(branchScope, branchId);
      into.add(branchId);
    }
  }

  /**
   * A designation maps to every branch it is linked to.
   * Branch Admin scope is applied later, when devices are selected.
   */
  private async collectDesignationTargets(
    organizationId: string,
    ids: string[],
    into: Set<string>
  ) {
    if (ids.length === 0) return;
    const found = await this.db
      .select({ id: designations.id })
      .from(designations)
      .where(
        and(
          eq(designations.organization_id, organizationId),
          eq(designations.is_active, true),
          inArray(designations.id, ids)
        )
      );
    this.assertAllFound("designations", ids, found.length);

    const links = await this.db
      .select({ branchId: designation_branches.branch_id })
      .from(designation_branches)
      .where(
        and(
          eq(designation_branches.organization_id, organizationId),
          inArray(designation_branches.designation_id, ids)
        )
      );
    for (const { branchId } of links) into.add(branchId);
  }

  /** An employee maps to their own branch; they must be ACTIVE. */
  private async collectEmployeeTarget(
    organizationId: string,
    employeeId: string | undefined,
    branchScope: string[] | null,
    into: Set<string>
  ) {
    if (!employeeId) return;
    const [employee] = await this.db
      .select({ branchId: employees.branch_id })
      .from(employees)
      .where(
        and(
          eq(employees.id, employeeId),
          eq(employees.organization_id, organizationId),
          eq(employees.status, "ACTIVE")
        )
      )
      .limit(1);
    if (!employee) {
      throw new BadRequestException("Selected employee does not exist or is not active.");
    }
    this.assertBranchInScope(branchScope, employee.branchId);
    into.add(employee.branchId);
  }
}
