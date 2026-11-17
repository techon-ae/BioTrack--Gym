import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from "@nestjs/common";
import {
  branches,
  departments,
  employees,
  eq,
  ne,
  and,
  sql,
} from "@biometric/db";
import { FULL_SCOPE, type ResolvedScope } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { departmentWhere } from "../../common/scope/scope-filter";
import {
  CreateDepartmentDto,
  UpdateDepartmentDto,
} from "./dto";

@Injectable()
export class DepartmentsService {
  constructor(private readonly databaseService: DatabaseService) {}

  async getDepartmentBranchId(organizationId: string, departmentId: string): Promise<string> {
    const [row] = await this.databaseService.db
      .select({ branchId: departments.branch_id })
      .from(departments)
      .where(
        and(
          eq(departments.id, departmentId),
          eq(departments.organization_id, organizationId)
        )
      )
      .limit(1);

    if (!row) {
      throw new NotFoundException("Department not found in this organization.");
    }
    return row.branchId;
  }

  // =========================================================================
  // 2. DEPARTMENTS (Area A: Name, Select Branch, Select HOD, Unique per branch)
  // =========================================================================
  async createDepartment(organizationId: string, dto: CreateDepartmentDto) {
    // 1. Verify branch belongs to this company and is active
    const [branch] = await this.databaseService.db
      .select({ id: branches.id, name: branches.name })
      .from(branches)
      .where(
        and(
          eq(branches.id, dto.branchId),
          eq(branches.organization_id, organizationId),
          eq(branches.is_active, true)
        )
      )
      .limit(1);

    if (!branch) {
      throw new BadRequestException("Selected branch does not exist or is inactive.");
    }

    // 2. Safety Rule: Department name unique per branch
    const [existingDept] = await this.databaseService.db
      .select({ id: departments.id })
      .from(departments)
      .where(
        and(
          eq(departments.branch_id, dto.branchId),
          sql`lower(${departments.name}) = lower(${dto.name.trim()})`
        )
      )
      .limit(1);

    if (existingDept) {
      throw new ConflictException(
        `A department named "${dto.name.trim()}" already exists in ${branch.name}.`
      );
    }

    // 3. Create Department (HOD left empty initially because employees do not exist yet)
    const [newDept] = await this.databaseService.db
      .insert(departments)
      .values({
        organization_id: organizationId,
        branch_id: dto.branchId,
        name: dto.name.trim(),
        hod_employee_id: dto.hodEmployeeId || null,
        is_active: true,
      })
      .returning();

    return {
      message: `Department "${newDept.name}" created under ${branch.name}.`,
      department: newDept,
    };
  }

  /** Departments the person's data access reaches: chosen departments, or those in their branches. */
  async getDepartments(organizationId: string, scope: ResolvedScope = FULL_SCOPE) {
    const list = await this.databaseService.db
      .select({
        id: departments.id,
        name: departments.name,
        branchId: departments.branch_id,
        branchName: branches.name,
        hodEmployeeId: departments.hod_employee_id,
        isActive: departments.is_active,
        createdAt: departments.created_at,
      })
      .from(departments)
      .innerJoin(branches, eq(departments.branch_id, branches.id))
      .where(and(eq(departments.organization_id, organizationId), departmentWhere(scope)))
      .orderBy(departments.name);

    return list;
  }

  async updateDepartment(
    organizationId: string,
    departmentId: string,
    dto: UpdateDepartmentDto
  ) {
    const [dept] = await this.databaseService.db
      .select()
      .from(departments)
      .where(
        and(
          eq(departments.id, departmentId),
          eq(departments.organization_id, organizationId)
        )
      )
      .limit(1);

    if (!dept) {
      throw new NotFoundException("Department not found in this company.");
    }

    // Safety Rule: The HOD must be an employee of that same department!
    if (dto.hodEmployeeId) {
      const [emp] = await this.databaseService.db
        .select({
          id: employees.id,
          firstName: employees.first_name,
          lastName: employees.last_name,
          departmentId: employees.department_id,
        })
        .from(employees)
        .where(
          and(
            eq(employees.id, dto.hodEmployeeId),
            eq(employees.organization_id, organizationId)
          )
        )
        .limit(1);

      if (!emp) {
        throw new NotFoundException("Selected HOD employee profile not found.");
      }

      if (emp.departmentId !== departmentId) {
        throw new BadRequestException(
          `Safety Violation: The HOD (${emp.firstName} ${emp.lastName || ""}) must be an active member of this same department.`
        );
      }
    }

    const nextName = dto.name ? dto.name.trim() : dept.name;
    const nextBranchId = dto.branchId ?? dept.branch_id;
    const moving = nextBranchId !== dept.branch_id;

    if (moving) {
      const [target] = await this.databaseService.db
        .select({ id: branches.id, name: branches.name, isActive: branches.is_active })
        .from(branches)
        .where(and(eq(branches.id, nextBranchId), eq(branches.organization_id, organizationId)))
        .limit(1);
      if (!target) throw new NotFoundException("Branch not found in this company.");
      if (!target.isActive) throw new BadRequestException(`Branch "${target.name}" is inactive.`);

      // People belong to a branch through their department, so a department with staff cannot just move.
      const [{ n }] = await this.databaseService.db
        .select({ n: sql<number>`count(*)::int` })
        .from(employees)
        .where(and(eq(employees.department_id, departmentId), ne(employees.status, "TERMINATED")));
      if (n > 0) {
        throw new ConflictException(
          `This department has ${n} employee${n === 1 ? "" : "s"}. Transfer them to another department first, then move it.`
        );
      }
    }

    if (moving || nextName !== dept.name) {
      const [clash] = await this.databaseService.db
        .select({ id: departments.id })
        .from(departments)
        .where(
          and(
            eq(departments.organization_id, organizationId),
            eq(departments.branch_id, nextBranchId),
            sql`lower(${departments.name}) = lower(${nextName})`,
            ne(departments.id, departmentId)
          )
        )
        .limit(1);
      if (clash) throw new ConflictException(`That branch already has a department named "${nextName}".`);
    }

    const [updated] = await this.databaseService.db
      .update(departments)
      .set({
        name: nextName,
        branch_id: nextBranchId,
        hod_employee_id:
          dto.hodEmployeeId !== undefined ? dto.hodEmployeeId : dept.hod_employee_id,
        updated_at: new Date(),
      })
      .where(eq(departments.id, departmentId))
      .returning();

    return {
      message: `Department "${updated.name}" updated successfully.`,
      department: updated,
    };
  }

  async deactivateDepartment(organizationId: string, departmentId: string) {
    const [updated] = await this.databaseService.db
      .update(departments)
      .set({ is_active: false, updated_at: new Date() })
      .where(
        and(
          eq(departments.id, departmentId),
          eq(departments.organization_id, organizationId)
        )
      )
      .returning();

    if (!updated) {
      throw new NotFoundException("Department not found.");
    }

    return { message: `Department "${updated.name}" deactivated.` };
  }
}
