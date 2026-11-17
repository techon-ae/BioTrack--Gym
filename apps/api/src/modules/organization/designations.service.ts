import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from "@nestjs/common";
import {
  branches,
  departments,
  designations,
  designation_departments,
  designation_branches,
  employees,
  eq,
  ne,
  or,
  and,
  sql,
  inArray,
} from "@biometric/db";
import { DatabaseService } from "../../database/database.service";
import { CreateDesignationDto, UpdateDesignationDto } from "./dto";

@Injectable()
export class DesignationsService {
  constructor(private readonly databaseService: DatabaseService) {}

  // =========================================================================
  // 3. DESIGNATIONS (Area A: Name, Select Depts, Select Branches, Link Tables)
  // =========================================================================
  async createDesignation(organizationId: string, dto: CreateDesignationDto) {
    // Safety Rule: A designation with no links cannot be given to anyone
    if (!dto.departmentIds?.length || !dto.branchIds?.length) {
      throw new BadRequestException(
        "A designation must be linked to at least one branch and one department."
      );
    }

    return this.databaseService.db.transaction(async (tx) => {
      // Safety Rule: Designation name unique per company
      const [existing] = await tx
        .select({ id: designations.id })
        .from(designations)
        .where(
          and(
            eq(designations.organization_id, organizationId),
            sql`lower(${designations.name}) = lower(${dto.name.trim()})`
          )
        )
        .limit(1);

      if (existing) {
        throw new ConflictException(
          `A designation named "${dto.name.trim()}" already exists in your company.`
        );
      }

      // Verify that all selected departments belong to this company
      const validDepts = await tx
        .select({ id: departments.id })
        .from(departments)
        .where(
          and(
            eq(departments.organization_id, organizationId),
            inArray(departments.id, dto.departmentIds)
          )
        );

      if (validDepts.length !== dto.departmentIds.length) {
        throw new BadRequestException("One or more selected departments are invalid.");
      }

      // Verify that all selected branches belong to this company
      const validBranches = await tx
        .select({ id: branches.id })
        .from(branches)
        .where(
          and(
            eq(branches.organization_id, organizationId),
            inArray(branches.id, dto.branchIds)
          )
        );

      if (validBranches.length !== dto.branchIds.length) {
        throw new BadRequestException("One or more selected branches are invalid.");
      }

      // Insert Designation
      const [newDesig] = await tx
        .insert(designations)
        .values({
          organization_id: organizationId,
          name: dto.name.trim(),
          is_active: true,
        })
        .returning();

      // Populate Link Table 1: designation_departments
      for (const deptId of dto.departmentIds) {
        await tx.insert(designation_departments).values({
          designation_id: newDesig.id,
          department_id: deptId,
          organization_id: organizationId,
        });
      }

      // Populate Link Table 2: designation_branches
      for (const branchId of dto.branchIds) {
        await tx.insert(designation_branches).values({
          designation_id: newDesig.id,
          branch_id: branchId,
          organization_id: organizationId,
        });
      }

      return {
        message: `Designation "${newDesig.name}" created and linked to ${dto.departmentIds.length} departments across ${dto.branchIds.length} branches.`,
        designation: newDesig,
        linkedDepartmentsCount: dto.departmentIds.length,
        linkedBranchesCount: dto.branchIds.length,
      };
    });
  }

  async getDesignations(organizationId: string) {
    const desigs = await this.databaseService.db
      .select({
        id: designations.id,
        name: designations.name,
        isActive: designations.is_active,
        createdAt: designations.created_at,
      })
      .from(designations)
      .where(eq(designations.organization_id, organizationId))
      .orderBy(designations.name);

    // Get linked departments count
    const deptLinks = await this.databaseService.db
      .select({
        designationId: designation_departments.designation_id,
        count: sql<number>`count(*)::int`,
      })
      .from(designation_departments)
      .where(eq(designation_departments.organization_id, organizationId))
      .groupBy(designation_departments.designation_id);

    // Get linked branches count
    const branchLinks = await this.databaseService.db
      .select({
        designationId: designation_branches.designation_id,
        count: sql<number>`count(*)::int`,
      })
      .from(designation_branches)
      .where(eq(designation_branches.organization_id, organizationId))
      .groupBy(designation_branches.designation_id);

    const deptMap = new Map<string, number>();
    deptLinks.forEach((d) => deptMap.set(d.designationId, d.count));

    const branchMap = new Map<string, number>();
    branchLinks.forEach((b) => branchMap.set(b.designationId, b.count));

    // The ids too, for the edit form.
    const deptIds = await this.databaseService.db
      .select({ designationId: designation_departments.designation_id, id: designation_departments.department_id })
      .from(designation_departments)
      .where(eq(designation_departments.organization_id, organizationId));
    const branchIds = await this.databaseService.db
      .select({ designationId: designation_branches.designation_id, id: designation_branches.branch_id })
      .from(designation_branches)
      .where(eq(designation_branches.organization_id, organizationId));

    return desigs.map((d) => ({
      ...d,
      departmentsCount: deptMap.get(d.id) || 0,
      branchesCount: branchMap.get(d.id) || 0,
      departmentIds: deptIds.filter((x) => x.designationId === d.id).map((x) => x.id),
      branchIds: branchIds.filter((x) => x.designationId === d.id).map((x) => x.id),
    }));
  }

  /** Rename a designation and/or replace where it can be used. People who hold it keep it, so a place in use cannot be removed. */
  async updateDesignation(organizationId: string, designationId: string, dto: UpdateDesignationDto) {
    return this.databaseService.db.transaction(async (tx) => {
      const [desig] = await tx
        .select()
        .from(designations)
        .where(and(eq(designations.id, designationId), eq(designations.organization_id, organizationId)))
        .limit(1);
      if (!desig) throw new NotFoundException("Designation not found.");

      const name = dto.name ? dto.name.trim() : desig.name;
      if (name !== desig.name) {
        const [clash] = await tx
          .select({ id: designations.id })
          .from(designations)
          .where(
            and(
              eq(designations.organization_id, organizationId),
              sql`lower(${designations.name}) = lower(${name})`,
              ne(designations.id, designationId)
            )
          )
          .limit(1);
        if (clash) throw new ConflictException(`A designation named "${name}" already exists in your company.`);
      }

      if (dto.departmentIds !== undefined) {
        if (dto.departmentIds.length === 0) throw new BadRequestException("A designation must be usable in at least one department.");
        const valid = await tx
          .select({ id: departments.id })
          .from(departments)
          .where(and(eq(departments.organization_id, organizationId), inArray(departments.id, dto.departmentIds)));
        if (valid.length !== dto.departmentIds.length) throw new BadRequestException("One or more selected departments are invalid.");
        const current = await tx
          .select({ id: designation_departments.department_id })
          .from(designation_departments)
          .where(eq(designation_departments.designation_id, designationId));
        const removed = current.map((c) => c.id).filter((id) => !dto.departmentIds!.includes(id));
        if (removed.length > 0) {
          const [{ n }] = await tx
            .select({ n: sql<number>`count(*)::int` })
            .from(employees)
            .where(and(eq(employees.designation_id, designationId), inArray(employees.department_id, removed), ne(employees.status, "TERMINATED")));
          if (n > 0) {
            throw new ConflictException(
              `${n} employee${n === 1 ? "" : "s"} hold this designation in a department you are removing. Change their designation first.`
            );
          }
        }
        await tx.delete(designation_departments).where(eq(designation_departments.designation_id, designationId));
        for (const departmentId of dto.departmentIds) {
          await tx.insert(designation_departments).values({ designation_id: designationId, department_id: departmentId, organization_id: organizationId });
        }
      }

      if (dto.branchIds !== undefined) {
        if (dto.branchIds.length === 0) throw new BadRequestException("A designation must be usable in at least one branch.");
        const valid = await tx
          .select({ id: branches.id })
          .from(branches)
          .where(and(eq(branches.organization_id, organizationId), inArray(branches.id, dto.branchIds)));
        if (valid.length !== dto.branchIds.length) throw new BadRequestException("One or more selected branches are invalid.");
        const current = await tx
          .select({ id: designation_branches.branch_id })
          .from(designation_branches)
          .where(eq(designation_branches.designation_id, designationId));
        const removed = current.map((c) => c.id).filter((id) => !dto.branchIds!.includes(id));
        if (removed.length > 0) {
          const [{ n }] = await tx
            .select({ n: sql<number>`count(*)::int` })
            .from(employees)
            .where(and(eq(employees.designation_id, designationId), inArray(employees.branch_id, removed), ne(employees.status, "TERMINATED")));
          if (n > 0) {
            throw new ConflictException(
              `${n} employee${n === 1 ? "" : "s"} hold this designation in a branch you are removing. Change their designation first.`
            );
          }
        }
        await tx.delete(designation_branches).where(eq(designation_branches.designation_id, designationId));
        for (const branchId of dto.branchIds) {
          await tx.insert(designation_branches).values({ designation_id: designationId, branch_id: branchId, organization_id: organizationId });
        }
      }

      const [updated] = await tx
        .update(designations)
        .set({ name, updated_at: new Date() })
        .where(eq(designations.id, designationId))
        .returning();
      return { message: `Designation "${updated.name}" updated.` };
    });
  }

  async deactivateDesignation(organizationId: string, designationId: string) {
    const [updated] = await this.databaseService.db
      .update(designations)
      .set({ is_active: false, updated_at: new Date() })
      .where(
        and(
          eq(designations.id, designationId),
          eq(designations.organization_id, organizationId)
        )
      )
      .returning();

    if (!updated) {
      throw new NotFoundException("Designation not found.");
    }

    return { message: `Designation "${updated.name}" deactivated.` };
  }
}
