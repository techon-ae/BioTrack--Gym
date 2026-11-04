import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from "@nestjs/common";
import {
  organizations,
  branches,
  departments,
  designations,
  designation_departments,
  designation_branches,
  employees,
  employee_groups,
  employee_group_members,
  punches,
  eq,
  and,
  sql,
  inArray,
} from "@biometric/db";
import { DatabaseService } from "../../database/database.service";
import {
  CreateEmployeeDto,
  UpdateEmployeeDto,
  CreateGroupDto,
  UpdateGroupDto,
} from "./dto";

@Injectable()
export class EmployeesService {
  constructor(private readonly databaseService: DatabaseService) {}

  // =========================================================================
  // 1. CREATE EMPLOYEE (Area C: Company Lock, Quota, Branch-Dept-Desig Match)
  // =========================================================================
  async createEmployee(organizationId: string, dto: CreateEmployeeDto) {
    return this.databaseService.db.transaction(async (tx) => {
      // 1. Row Lock on Company under transaction to strictly enforce max_employees plan limit
      const [org] = await tx
        .select({
          id: organizations.id,
          maxEmployees: organizations.max_employees,
        })
        .from(organizations)
        .where(eq(organizations.id, organizationId))
        .for("update");

      if (!org) {
        throw new NotFoundException("Organization context not found");
      }

      // Check current ACTIVE employee count against plan quota (only ACTIVE count)
      const targetStatus = dto.status || "ACTIVE";
      const maxEmployeesLimit = org.maxEmployees ?? 1000;
      if (targetStatus === "ACTIVE") {
        const [activeCountRes] = await tx
          .select({ count: sql<number>`count(*)::int` })
          .from(employees)
          .where(
            and(
              eq(employees.organization_id, organizationId),
              eq(employees.status, "ACTIVE")
            )
          );

        if ((activeCountRes?.count ?? 0) >= maxEmployeesLimit) {
          throw new BadRequestException(
            `Company plan limit reached. Maximum active employees allowed: ${maxEmployeesLimit}`
          );
        }
      }

      // 2. Validate employee_code unique per company
      const [existingCode] = await tx
        .select({ id: employees.id })
        .from(employees)
        .where(
          and(
            eq(employees.organization_id, organizationId),
            eq(employees.employee_code, dto.employeeCode.trim())
          )
        );

      if (existingCode) {
        throw new ConflictException(
          `Employee code "${dto.employeeCode}" already exists in this organization`
        );
      }

      // 3. Validate device_pin unique while not TERMINATED
      const [existingPin] = await tx
        .select({ id: employees.id, status: employees.status })
        .from(employees)
        .where(
          and(
            eq(employees.organization_id, organizationId),
            eq(employees.device_pin, dto.devicePin.trim()),
            sql`${employees.status} != 'TERMINATED'`
          )
        );

      if (existingPin) {
        throw new ConflictException(
          `Device PIN "${dto.devicePin}" is already assigned to an active employee. PINs can only be reused once an employee is TERMINATED.`
        );
      }

      // 4. Validate Branch
      const [branch] = await tx
        .select({ id: branches.id, name: branches.name, isActive: branches.is_active })
        .from(branches)
        .where(
          and(
            eq(branches.id, dto.branchId),
            eq(branches.organization_id, organizationId)
          )
        );

      if (!branch) {
        throw new NotFoundException("Selected Branch not found in this organization");
      }

      // 5. Validate Department belongs to the chosen branch
      const [dept] = await tx
        .select({
          id: departments.id,
          branchId: departments.branch_id,
          name: departments.name,
        })
        .from(departments)
        .where(
          and(
            eq(departments.id, dto.departmentId),
            eq(departments.organization_id, organizationId)
          )
        );

      if (!dept) {
        throw new NotFoundException("Selected Department not found in this organization");
      }

      if (dept.branchId !== dto.branchId) {
        throw new BadRequestException(
          `Department "${dept.name}" does not belong to branch "${branch.name}". Company rules require the department to belong to the chosen branch.`
        );
      }

      // 6. Validate Designation if provided (must be allowed in that department and branch)
      if (dto.designationId) {
        const [desig] = await tx
          .select({ id: designations.id, name: designations.name })
          .from(designations)
          .where(
            and(
              eq(designations.id, dto.designationId),
              eq(designations.organization_id, organizationId)
            )
          );

        if (!desig) {
          throw new NotFoundException("Selected Designation not found in this organization");
        }

        // Must be linked to department
        const [deptLink] = await tx
          .select({ designationId: designation_departments.designation_id })
          .from(designation_departments)
          .where(
            and(
              eq(designation_departments.designation_id, dto.designationId),
              eq(designation_departments.department_id, dto.departmentId)
            )
          );

        if (!deptLink) {
          throw new BadRequestException(
            `Designation "${desig.name}" is not permitted in Department "${dept.name}". Please link it first under Organization Setup.`
          );
        }

        // Must be linked to branch
        const [branchLink] = await tx
          .select({ designationId: designation_branches.designation_id })
          .from(designation_branches)
          .where(
            and(
              eq(designation_branches.designation_id, dto.designationId),
              eq(designation_branches.branch_id, dto.branchId)
            )
          );

        if (!branchLink) {
          throw new BadRequestException(
            `Designation "${desig.name}" is not permitted in Branch "${branch.name}". Please link it first under Organization Setup.`
          );
        }
      }

      // 7. Insert Employee record
      const [newEmployee] = await tx
        .insert(employees)
        .values({
          organization_id: organizationId,
          employee_code: dto.employeeCode.trim(),
          device_pin: dto.devicePin.trim(),
          first_name: dto.firstName.trim(),
          last_name: dto.lastName?.trim() || null,
          email: dto.email?.trim().toLowerCase() || null,
          phone: dto.phone?.trim() || null,
          branch_id: dto.branchId,
          department_id: dto.departmentId,
          designation_id: dto.designationId || null,
          join_date: dto.joinDate || null,
          status: targetStatus as "ACTIVE" | "INACTIVE" | "TERMINATED",
        })
        .returning();

      // 8. Link Old Punches that arrived with this PIN without employee (on or after join_date)
      if (dto.joinDate) {
        await tx
          .update(punches)
          .set({ employee_id: newEmployee.id })
          .where(
            and(
              eq(punches.organization_id, organizationId),
              eq(punches.device_pin, newEmployee.device_pin),
              sql`${punches.employee_id} IS NULL`,
              sql`${punches.punched_at} >= ${dto.joinDate}::date`
            )
          );
      } else {
        await tx
          .update(punches)
          .set({ employee_id: newEmployee.id })
          .where(
            and(
              eq(punches.organization_id, organizationId),
              eq(punches.device_pin, newEmployee.device_pin),
              sql`${punches.employee_id} IS NULL`
            )
          );
      }

      return newEmployee;
    });
  }

  // =========================================================================
  // 2. UPDATE / TRANSFER / TERMINATE / REACTIVATE EMPLOYEE
  // =========================================================================
  async updateEmployee(
    organizationId: string,
    employeeId: string,
    dto: UpdateEmployeeDto
  ) {
    return this.databaseService.db.transaction(async (tx) => {
      const [emp] = await tx
        .select()
        .from(employees)
        .where(
          and(
            eq(employees.id, employeeId),
            eq(employees.organization_id, organizationId)
          )
        )
        .for("update");

      if (!emp) {
        throw new NotFoundException("Employee not found in this organization");
      }

      // Check Status Transition Rules
      const newStatus = dto.status || emp.status;

      // 1. Reactivation Rule: INACTIVE/TERMINATED to ACTIVE counts against max_employees
      if (emp.status !== "ACTIVE" && newStatus === "ACTIVE") {
        const [org] = await tx
          .select({ maxEmployees: organizations.max_employees })
          .from(organizations)
          .where(eq(organizations.id, organizationId))
          .for("update");

        const [activeCountRes] = await tx
          .select({ count: sql<number>`count(*)::int` })
          .from(employees)
          .where(
            and(
              eq(employees.organization_id, organizationId),
              eq(employees.status, "ACTIVE")
            )
          );

        const maxEmployeesLimit = org.maxEmployees ?? 1000;
        if ((activeCountRes?.count ?? 0) >= maxEmployeesLimit) {
          throw new BadRequestException(
            `Cannot activate employee: company plan limit reached (${maxEmployeesLimit} active employees allowed)`
          );
        }

        // If previously terminated, ensure device_pin is not held by another non-terminated employee
        if (emp.status === "TERMINATED") {
          const [pinConflict] = await tx
            .select({ id: employees.id })
            .from(employees)
            .where(
              and(
                eq(employees.organization_id, organizationId),
                eq(employees.device_pin, emp.device_pin),
                sql`${employees.id} != ${employeeId}`,
                sql`${employees.status} != 'TERMINATED'`
              )
            );

          if (pinConflict) {
            throw new ConflictException(
              `Device PIN "${emp.device_pin}" has been assigned to another active employee. Please update PIN before activating.`
            );
          }
        }
      }

      // 2. Termination Rule: status TERMINATED needs an end date. End date not before join date.
      if (newStatus === "TERMINATED") {
        const effectiveEndDate = dto.endDate !== undefined ? dto.endDate : emp.end_date;
        if (!effectiveEndDate) {
          throw new BadRequestException(
            "Status TERMINATED requires an end date (endDate)."
          );
        }

        if (emp.join_date && new Date(effectiveEndDate) < new Date(emp.join_date)) {
          throw new BadRequestException("End date cannot be before join date.");
        }

        // Check if employee is currently a Department HOD
        const [hodDept] = await tx
          .select({ id: departments.id, name: departments.name })
          .from(departments)
          .where(
            and(
              eq(departments.organization_id, organizationId),
              eq(departments.hod_employee_id, employeeId)
            )
          );

        if (hodDept) {
          throw new BadRequestException(
            `Cannot terminate employee: They are currently Head of Department (HOD) for "${hodDept.name}". Please reassign the HOD first.`
          );
        }
      }

      // 3. Transfer Rules: Branch or Department change
      const targetBranchId = dto.branchId || emp.branch_id;
      const targetDeptId = dto.departmentId || emp.department_id;
      const targetDesigId =
        dto.designationId !== undefined ? dto.designationId : emp.designation_id;

      const isTransferringDept = targetDeptId !== emp.department_id;
      const isTransferringBranch = targetBranchId !== emp.branch_id;

      if (isTransferringDept || isTransferringBranch) {
        // Transfer safety rule: A transfer is refused if the person is a HOD
        const [hodDept] = await tx
          .select({ id: departments.id, name: departments.name })
          .from(departments)
          .where(
            and(
              eq(departments.organization_id, organizationId),
              eq(departments.hod_employee_id, employeeId)
            )
          );

        if (hodDept && isTransferringDept) {
          throw new BadRequestException(
            `Transfer refused: Employee is currently Head of Department (HOD) of "${hodDept.name}". Moving the HOD to another department is refused until the HOD is changed.`
          );
        }

        // Verify target department belongs to target branch
        const [dept] = await tx
          .select({
            id: departments.id,
            branchId: departments.branch_id,
            name: departments.name,
          })
          .from(departments)
          .where(
            and(
              eq(departments.id, targetDeptId),
              eq(departments.organization_id, organizationId)
            )
          );

        if (!dept || dept.branchId !== targetBranchId) {
          throw new BadRequestException(
            "Transfer refused: Target department does not belong to the selected target branch."
          );
        }

        // Transfer safety rule: A transfer is refused if the designation is not allowed in the new department/branch
        if (targetDesigId) {
          const [deptLink] = await tx
            .select({ designationId: designation_departments.designation_id })
            .from(designation_departments)
            .where(
              and(
                eq(designation_departments.designation_id, targetDesigId),
                eq(designation_departments.department_id, targetDeptId)
              )
            );

          if (!deptLink) {
            throw new BadRequestException(
              "Transfer refused: The employee's designation is not allowed in the target department."
            );
          }

          const [branchLink] = await tx
            .select({ designationId: designation_branches.designation_id })
            .from(designation_branches)
            .where(
              and(
                eq(designation_branches.designation_id, targetDesigId),
                eq(designation_branches.branch_id, targetBranchId)
              )
            );

          if (!branchLink) {
            throw new BadRequestException(
              "Transfer refused: The employee's designation is not allowed in the target branch."
            );
          }
        }
      }

      // Execute update on Employee
      const [updated] = await tx
        .update(employees)
        .set({
          first_name: dto.firstName !== undefined ? dto.firstName.trim() : emp.first_name,
          last_name:
            dto.lastName !== undefined ? (dto.lastName ? dto.lastName.trim() : null) : emp.last_name,
          email:
            dto.email !== undefined
              ? dto.email
                ? dto.email.trim().toLowerCase()
                : null
              : emp.email,
          phone:
            dto.phone !== undefined ? (dto.phone ? dto.phone.trim() : null) : emp.phone,
          branch_id: targetBranchId,
          department_id: targetDeptId,
          designation_id: targetDesigId,
          join_date: dto.joinDate !== undefined ? dto.joinDate : emp.join_date,
          end_date: dto.endDate !== undefined ? dto.endDate : emp.end_date,
          status: newStatus as "ACTIVE" | "INACTIVE" | "TERMINATED",
          updated_at: new Date(),
        })
        .where(eq(employees.id, employeeId))
        .returning();

      return updated;
    });
  }

  // =========================================================================
  // 3. QUERY EMPLOYEES (With Branch, Dept, Designation, and Status Filters)
  // =========================================================================
  async getEmployees(
    organizationId: string,
    filters?: {
      branchId?: string;
      departmentId?: string;
      status?: string;
      search?: string;
    }
  ) {
    const conditions = [eq(employees.organization_id, organizationId)];

    if (filters?.branchId && filters.branchId !== "ALL") {
      conditions.push(eq(employees.branch_id, filters.branchId));
    }

    if (filters?.departmentId && filters.departmentId !== "ALL") {
      conditions.push(eq(employees.department_id, filters.departmentId));
    }

    if (filters?.status && filters.status !== "ALL") {
      conditions.push(
        eq(employees.status, filters.status as "ACTIVE" | "INACTIVE" | "TERMINATED")
      );
    }

    if (filters?.search && filters.search.trim()) {
      const q = `%${filters.search.trim()}%`;
      conditions.push(
        sql`(${employees.first_name} ILIKE ${q} OR ${employees.last_name} ILIKE ${q} OR ${employees.employee_code} ILIKE ${q} OR ${employees.device_pin} ILIKE ${q})`
      );
    }

    const rows = await this.databaseService.db
      .select({
        id: employees.id,
        organizationId: employees.organization_id,
        employeeCode: employees.employee_code,
        devicePin: employees.device_pin,
        firstName: employees.first_name,
        lastName: employees.last_name,
        email: employees.email,
        phone: employees.phone,
        branchId: employees.branch_id,
        branchName: branches.name,
        departmentId: employees.department_id,
        departmentName: departments.name,
        designationId: employees.designation_id,
        designationName: designations.name,
        joinDate: employees.join_date,
        endDate: employees.end_date,
        status: employees.status,
        createdAt: employees.created_at,
        updatedAt: employees.updated_at,
      })
      .from(employees)
      .innerJoin(branches, eq(employees.branch_id, branches.id))
      .innerJoin(departments, eq(employees.department_id, departments.id))
      .leftJoin(designations, eq(employees.designation_id, designations.id))
      .where(and(...conditions))
      .orderBy(sql`${employees.created_at} DESC`);

    return rows;
  }

  async getEmployeeById(organizationId: string, employeeId: string) {
    const [row] = await this.databaseService.db
      .select({
        id: employees.id,
        organizationId: employees.organization_id,
        employeeCode: employees.employee_code,
        devicePin: employees.device_pin,
        firstName: employees.first_name,
        lastName: employees.last_name,
        email: employees.email,
        phone: employees.phone,
        branchId: employees.branch_id,
        branchName: branches.name,
        departmentId: employees.department_id,
        departmentName: departments.name,
        designationId: employees.designation_id,
        designationName: designations.name,
        joinDate: employees.join_date,
        endDate: employees.end_date,
        status: employees.status,
        createdAt: employees.created_at,
        updatedAt: employees.updated_at,
      })
      .from(employees)
      .innerJoin(branches, eq(employees.branch_id, branches.id))
      .innerJoin(departments, eq(employees.department_id, departments.id))
      .leftJoin(designations, eq(employees.designation_id, designations.id))
      .where(
        and(
          eq(employees.id, employeeId),
          eq(employees.organization_id, organizationId)
        )
      );

    if (!row) {
      throw new NotFoundException("Employee not found in this organization");
    }

    return row;
  }

  // =========================================================================
  // 4. EMPLOYEE GROUPS & MEMBERS (Area C)
  // =========================================================================
  async createGroup(organizationId: string, dto: CreateGroupDto) {
    return this.databaseService.db.transaction(async (tx) => {
      // 1. Group name unique per company
      const [existing] = await tx
        .select({ id: employee_groups.id })
        .from(employee_groups)
        .where(
          and(
            eq(employee_groups.organization_id, organizationId),
            eq(employee_groups.name, dto.name.trim())
          )
        );

      if (existing) {
        throw new ConflictException(
          `Employee group named "${dto.name}" already exists in this company`
        );
      }

      // 2. Insert Group
      const [newGroup] = await tx
        .insert(employee_groups)
        .values({
          organization_id: organizationId,
          name: dto.name.trim(),
          description: dto.description?.trim() || null,
        })
        .returning();

      // 3. Add members if provided
      if (dto.memberIds && dto.memberIds.length > 0) {
        // Validate all members belong to this organization
        const validMembers = await tx
          .select({ id: employees.id })
          .from(employees)
          .where(
            and(
              eq(employees.organization_id, organizationId),
              inArray(employees.id, dto.memberIds)
            )
          );

        if (validMembers.length > 0) {
          await tx.insert(employee_group_members).values(
            validMembers.map((m) => ({
              employee_group_id: newGroup.id,
              employee_id: m.id,
              organization_id: organizationId,
            }))
          );
        }
      }

      return newGroup;
    });
  }

  async updateGroup(
    organizationId: string,
    groupId: string,
    dto: UpdateGroupDto
  ) {
    return this.databaseService.db.transaction(async (tx) => {
      const [grp] = await tx
        .select()
        .from(employee_groups)
        .where(
          and(
            eq(employee_groups.id, groupId),
            eq(employee_groups.organization_id, organizationId)
          )
        );

      if (!grp) {
        throw new NotFoundException("Employee group not found");
      }

      if (dto.name && dto.name.trim() !== grp.name) {
        const [conflict] = await tx
          .select({ id: employee_groups.id })
          .from(employee_groups)
          .where(
            and(
              eq(employee_groups.organization_id, organizationId),
              eq(employee_groups.name, dto.name.trim())
            )
          );
        if (conflict) {
          throw new ConflictException(
            `Another group named "${dto.name}" already exists`
          );
        }
      }

      const [updatedGroup] = await tx
        .update(employee_groups)
        .set({
          name: dto.name !== undefined ? dto.name.trim() : grp.name,
          description:
            dto.description !== undefined ? dto.description?.trim() || null : grp.description,
          updated_at: new Date(),
        })
        .where(eq(employee_groups.id, groupId))
        .returning();

      if (dto.memberIds !== undefined) {
        // Replace members
        await tx
          .delete(employee_group_members)
          .where(eq(employee_group_members.employee_group_id, groupId));

        if (dto.memberIds.length > 0) {
          const validMembers = await tx
            .select({ id: employees.id })
            .from(employees)
            .where(
              and(
                eq(employees.organization_id, organizationId),
                inArray(employees.id, dto.memberIds)
              )
            );

          if (validMembers.length > 0) {
            await tx.insert(employee_group_members).values(
              validMembers.map((m) => ({
                employee_group_id: groupId,
                employee_id: m.id,
                organization_id: organizationId,
              }))
            );
          }
        }
      }

      return updatedGroup;
    });
  }

  async deleteGroup(organizationId: string, groupId: string) {
    const [deleted] = await this.databaseService.db
      .delete(employee_groups)
      .where(
        and(
          eq(employee_groups.id, groupId),
          eq(employee_groups.organization_id, organizationId)
        )
      )
      .returning();

    if (!deleted) {
      throw new NotFoundException("Employee group not found");
    }

    return { message: "Group deleted successfully", id: groupId };
  }

  async getGroups(organizationId: string) {
    const groupsList = await this.databaseService.db
      .select({
        id: employee_groups.id,
        organizationId: employee_groups.organization_id,
        name: employee_groups.name,
        description: employee_groups.description,
        createdAt: employee_groups.created_at,
        updatedAt: employee_groups.updated_at,
      })
      .from(employee_groups)
      .where(eq(employee_groups.organization_id, organizationId))
      .orderBy(sql`${employee_groups.name} ASC`);

    // Fetch member details for all groups
    const members = await this.databaseService.db
      .select({
        groupId: employee_group_members.employee_group_id,
        employeeId: employees.id,
        employeeCode: employees.employee_code,
        firstName: employees.first_name,
        lastName: employees.last_name,
      })
      .from(employee_group_members)
      .innerJoin(employees, eq(employee_group_members.employee_id, employees.id))
      .where(eq(employee_group_members.organization_id, organizationId));

    const membersByGroup = new Map<string, typeof members>();
    for (const m of members) {
      const list = membersByGroup.get(m.groupId) || [];
      list.push(m);
      membersByGroup.set(m.groupId, list);
    }

    return groupsList.map((g) => {
      const grpMembers = membersByGroup.get(g.id) || [];
      return {
        ...g,
        memberCount: grpMembers.length,
        members: grpMembers,
      };
    });
  }
}
