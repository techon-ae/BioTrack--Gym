import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from "@nestjs/common";
import * as bcrypt from "bcryptjs";
import {
  organizations,
  branches,
  departments,
  designations,
  designation_departments,
  designation_branches,
  users,
  employees,
  eq,
  and,
  sql,
  inArray,
} from "@biometric/db";
import { DatabaseService } from "../../database/database.service";
import {
  CreateBranchDto,
  CreateDepartmentDto,
  CreateDesignationDto,
  UpdateDepartmentDto,
} from "./dto";

@Injectable()
export class OrganizationService {
  constructor(private readonly databaseService: DatabaseService) {}

  // =========================================================================
  // 1. BRANCHES (Area A: Branch Name, Username, Password, Timezone Copy, Tx)
  // =========================================================================
  async createBranch(organizationId: string, dto: CreateBranchDto) {
    return this.databaseService.db.transaction(async (tx) => {
      // 1. Row Lock on Company under transaction to strictly enforce max_branches plan limit
      const [org] = await tx
        .select({
          id: organizations.id,
          defaultTimezone: organizations.default_timezone,
          maxBranches: organizations.max_branches,
        })
        .from(organizations)
        .where(eq(organizations.id, organizationId))
        .for("update");

      if (!org) {
        throw new NotFoundException("Organization context not found");
      }

      // Check current active branch count against company plan quota
      const [activeBranches] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(branches)
        .where(
          and(
            eq(branches.organization_id, organizationId),
            eq(branches.is_active, true)
          )
        );

      if (org.maxBranches && activeBranches.count >= org.maxBranches) {
        throw new BadRequestException(
          `Company branch limit of ${org.maxBranches} reached for your subscription plan. Contact Super Admin to upgrade.`
        );
      }

      // Safety Rule: Branch name unique per company
      const [existingBranch] = await tx
        .select({ id: branches.id })
        .from(branches)
        .where(
          and(
            eq(branches.organization_id, organizationId),
            sql`lower(${branches.name}) = lower(${dto.name.trim()})`
          )
        )
        .limit(1);

      if (existingBranch) {
        throw new ConflictException(
          `A branch named "${dto.name.trim()}" already exists in your organization.`
        );
      }

      // Safety Rule: Check username collision within this company
      const [existingUser] = await tx
        .select({ id: users.id })
        .from(users)
        .where(
          and(
            eq(users.organization_id, organizationId),
            sql`lower(${users.username}) = lower(${dto.username.trim()})`
          )
        )
        .limit(1);

      if (existingUser) {
        throw new ConflictException(
          `Username "${dto.username.trim()}" is already assigned to a user in this organization.`
        );
      }

      // Timezone copied directly from the company
      const [newBranch] = await tx
        .insert(branches)
        .values({
          organization_id: organizationId,
          name: dto.name.trim(),
          timezone: org.defaultTimezone,
          is_active: true,
        })
        .returning();

      // Create its BRANCH_ADMIN login in the same atomic transaction
      const hashedPassword = await bcrypt.hash(dto.password, 10);
      const [newAdmin] = await tx
        .insert(users)
        .values({
          organization_id: organizationId,
          branch_id: newBranch.id,
          username: dto.username.trim(),
          password_hash: hashedPassword,
          role: "BRANCH_ADMIN",
          is_active: true,
        })
        .returning();

      return {
        message: `Branch "${newBranch.name}" created with Branch Admin "${newAdmin.username}".`,
        branch: newBranch,
        admin: {
          id: newAdmin.id,
          username: newAdmin.username,
          role: newAdmin.role,
        },
      };
    });
  }

  async getBranches(organizationId: string) {
    const branchList = await this.databaseService.db
      .select({
        id: branches.id,
        name: branches.name,
        timezone: branches.timezone,
        isActive: branches.is_active,
        createdAt: branches.created_at,
      })
      .from(branches)
      .where(eq(branches.organization_id, organizationId))
      .orderBy(branches.name);

    // Get staff counts per branch
    const staffCounts = await this.databaseService.db
      .select({
        branchId: employees.branch_id,
        count: sql<number>`count(*)::int`,
      })
      .from(employees)
      .where(eq(employees.organization_id, organizationId))
      .groupBy(employees.branch_id);

    const countsMap = new Map<string, number>();
    staffCounts.forEach((s) => countsMap.set(s.branchId, s.count));

    return branchList.map((b) => ({
      ...b,
      employeeCount: countsMap.get(b.id) || 0,
    }));
  }

  /** Branch a department belongs to (used to enforce Branch Admin scope). */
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

  async deactivateBranch(organizationId: string, branchId: string) {
    // Soft delete: switch is_active off
    const [updated] = await this.databaseService.db
      .update(branches)
      .set({ is_active: false, updated_at: new Date() })
      .where(
        and(
          eq(branches.id, branchId),
          eq(branches.organization_id, organizationId)
        )
      )
      .returning();

    if (!updated) {
      throw new NotFoundException("Branch not found in this organization.");
    }

    return { message: `Branch "${updated.name}" deactivated successfully.` };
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

  async getDepartments(organizationId: string) {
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
      .where(eq(departments.organization_id, organizationId))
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

    const [updated] = await this.databaseService.db
      .update(departments)
      .set({
        name: dto.name ? dto.name.trim() : dept.name,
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

    return desigs.map((d) => ({
      ...d,
      departmentsCount: deptMap.get(d.id) || 0,
      branchesCount: branchMap.get(d.id) || 0,
    }));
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

