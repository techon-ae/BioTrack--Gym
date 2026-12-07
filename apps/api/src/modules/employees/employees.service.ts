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
  employee_photos,
  employee_salaries,
  payroll_entries,
  payroll_loans,
  payroll_run_lines,
  audit_logs,
  daily_attendances,
  requests,
  roster_days,
  users,
  eq,
  and,
  sql,
} from "@biometric/db";
import { pinProblem, type ResolvedScope } from "@biometric/shared";
import { profileForCreate, profileForUpdate } from "./employee-profile";
import { DatabaseService } from "../../database/database.service";
import { RECENT_DAYS, RecalcQueueService } from "../attendance-queue/recalc-queue.service";
import { DeviceUsersService } from "../device-users/device-users.service";
import { assertAnotherCompanyAdmin } from "../../common/utils/company-admins";
import { linkOrphanPunches } from "../pins/pin-punches";
import { employeeWhere } from "../../common/scope/scope-filter";
import { nameOrCode } from "../reports/report-sql";
import {
  CreateEmployeeDto,
  UpdateEmployeeDto,
} from "./dto";

export interface EmployeeFilters {
  branchId?: string;
  departmentId?: string;
  status?: string;
  search?: string;
  /** Part of the full name or the code, or the whole User ID: unlike `search`, never matches email or phone. */
  identity?: string;
  /** The signed-in person's data access; only people within it are returned. */
  scope?: ResolvedScope;
}

const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 200;
const OPTIONS_LIMIT = 1000;

@Injectable()
export class EmployeesService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly recalc: RecalcQueueService,
    private readonly deviceUsers: DeviceUsersService
  ) {}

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
      const maxEmployeesLimit = org.maxEmployees ?? Infinity; // empty: no limit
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

      // 3. Validate device_pin: format, then unique while not TERMINATED
      const pinError = pinProblem(dto.devicePin);
      if (pinError) throw new BadRequestException(pinError);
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
          `User ID "${dto.devicePin}" is already assigned to an active employee. A User ID can only be reused once that employee has left.`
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
          ...profileForCreate(dto),
          branch_id: dto.branchId,
          department_id: dto.departmentId,
          designation_id: dto.designationId || null,
          join_date: dto.joinDate || null,
          status: targetStatus as "ACTIVE" | "INACTIVE" | "TERMINATED",
        })
        .returning();

      // 8. Punches that arrived with this PIN before anyone owned it (inside the employment
      // dates, in the machine's local time) become this person's, and those days recalculate.
      await linkOrphanPunches(tx, organizationId, newEmployee.id);

      // 9. Put the person on the machines of their branch that receive employees.
      await this.deviceUsers.planEmployees(tx, organizationId, [newEmployee.id]);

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

        const maxEmployeesLimit = org.maxEmployees ?? Infinity; // empty: no limit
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
              `User ID "${emp.device_pin}" has been assigned to another active employee, so this person cannot be reactivated with it.`
            );
          }
        }
      }

      // 2. Termination Rule: status TERMINATED needs an end date. End date not before join date.
      if (newStatus === "TERMINATED" && emp.status !== "TERMINATED") {
        // Their sign-in ends with the employment, so they cannot be the only Company Admin.
        await assertAnotherCompanyAdmin(tx, organizationId, { employeeId });
      }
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
          ...profileForUpdate(dto, emp),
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

      // Branch, department, join or end date or status may have changed: work out this
      // person's recent days again. Days outside the new employment dates are included so
      // their old results are removed.
      await this.recalc.queueRange(tx, organizationId, { employeeIds: [employeeId] }, RECENT_DAYS.from, RECENT_DAYS.to, {
        keepOutsideEmployment: true,
      });

      // Name, branch or status may have changed: add, update or remove them on the machines.
      await this.deviceUsers.planEmployees(tx, organizationId, [employeeId]);

      return updated;
    });
  }

  // =========================================================================
  // 3. QUERY EMPLOYEES (With Branch, Dept, Designation, and Status Filters)
  // =========================================================================
  /** WHERE conditions shared by the page query, its count, and the options query. */
  private employeeConditions(organizationId: string, filters?: EmployeeFilters) {
    const conditions = [eq(employees.organization_id, organizationId)];

    const inScope = filters?.scope ? employeeWhere(filters.scope) : undefined;
    if (inScope) conditions.push(inScope);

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
        sql`(${employees.first_name} ILIKE ${q} OR ${employees.last_name} ILIKE ${q} OR ${employees.employee_code} ILIKE ${q} OR ${employees.device_pin} ILIKE ${q} OR ${employees.email} ILIKE ${q} OR ${employees.phone} ILIKE ${q})`
      );
    }

    const identity = filters?.identity?.trim();
    if (identity) conditions.push(sql`(${nameOrCode(identity)} OR ${employees.device_pin} = ${identity})`);

    return conditions;
  }

  private queryEmployees(
    conditions: ReturnType<EmployeesService["employeeConditions"]>,
    window: { limit: number; offset: number }
  ) {
    return this.databaseService.db
      .select({
        id: employees.id,
        organizationId: employees.organization_id,
        employeeCode: employees.employee_code,
        devicePin: employees.device_pin,
        firstName: employees.first_name,
        lastName: employees.last_name,
        email: employees.email,
        phone: employees.phone,
        mobile: employees.mobile,
        gender: employees.gender,
        birthDate: employees.birth_date,
        passportNo: employees.passport_no,
        cardNo: employees.card_no,
        devicePrivilege: employees.device_privilege,
        photoUpdatedAt: employee_photos.updated_at,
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
      .leftJoin(employee_photos, eq(employee_photos.employee_id, employees.id))
      .where(and(...conditions))
      // id breaks ties so pages never overlap or skip rows
      .orderBy(sql`${employees.created_at} DESC, ${employees.id} DESC`)
      .limit(window.limit)
      .offset(window.offset);
  }

  /**
   * Deletes an employee who never worked (no attendance days, requests or locked roster days) and
   * has no login linked. Anyone with history must be ended instead, so payroll records are never
   * lost. Their punches stay in the log, unmatched. Returns what the caller needs to clean up.
   */
  async deleteEmployee(organizationId: string, employeeId: string, actorUserId: string) {
    return this.databaseService.db.transaction(async (tx) => {
      const [emp] = await tx
        .select({ id: employees.id, code: employees.employee_code, pin: employees.device_pin, branchId: employees.branch_id, firstName: employees.first_name, lastName: employees.last_name })
        .from(employees)
        .where(and(eq(employees.id, employeeId), eq(employees.organization_id, organizationId)))
        .for("update");
      if (!emp) throw new NotFoundException("Employee not found in this organization");

      const countOf = async (table: typeof daily_attendances | typeof requests | typeof roster_days | typeof users, column: unknown) => {
        const [row] = await tx
          .select({ n: sql<number>`count(*)::int` })
          .from(table as typeof daily_attendances)
          .where(eq(column as typeof daily_attendances.employee_id, employeeId));
        return row.n;
      };
      const days = await countOf(daily_attendances, daily_attendances.employee_id);
      const reqs = await countOf(requests, requests.employee_id);
      const roster = await countOf(roster_days, roster_days.employee_id);
      if (days + reqs + roster > 0) {
        throw new ConflictException(
          "This employee has attendance history, so deleting would erase payroll records. Use End employment instead."
        );
      }
      const [pay] = await tx.select({ n: sql<number>`count(*)::int` }).from(employee_salaries).where(eq(employee_salaries.employee_id, employeeId));
      const [paid] = await tx.select({ n: sql<number>`count(*)::int` }).from(payroll_run_lines).where(eq(payroll_run_lines.employee_id, employeeId));
      const [oneOff] = await tx.select({ n: sql<number>`count(*)::int` }).from(payroll_entries).where(eq(payroll_entries.employee_id, employeeId));
      const [loans] = await tx.select({ n: sql<number>`count(*)::int` }).from(payroll_loans).where(eq(payroll_loans.employee_id, employeeId));
      if (pay.n + paid.n + oneOff.n + loans.n > 0) {
        throw new ConflictException("This employee has payroll records. Use End employment instead.");
      }
      const logins = await countOf(users, users.employee_id);
      if (logins > 0) {
        throw new ConflictException("A login account is linked to this employee. Unlink or delete the account first (Settings > Accounts).");
      }

      await tx.delete(employees).where(eq(employees.id, employeeId));
      await tx.insert(audit_logs).values({
        organization_id: organizationId,
        user_id: actorUserId,
        action: "EMPLOYEE_DELETED",
        entity: "employees",
        entity_id: employeeId,
        details: { employeeCode: emp.code, devicePin: emp.pin, name: [emp.firstName, emp.lastName].filter(Boolean).join(" ") },
      });
      return { employeeCode: emp.code, devicePin: emp.pin, branchId: emp.branchId };
    });
  }

  /** One page of employees plus the total number of matches. */
  async getEmployees(
    organizationId: string,
    filters?: EmployeeFilters,
    page = 1,
    pageSize = DEFAULT_PAGE_SIZE
  ) {
    const size = Math.min(Math.max(Math.floor(pageSize) || DEFAULT_PAGE_SIZE, 1), MAX_PAGE_SIZE);
    const current = Math.max(Math.floor(page) || 1, 1);
    const conditions = this.employeeConditions(organizationId, filters);

    const [items, [{ total }]] = await Promise.all([
      this.queryEmployees(conditions, { limit: size, offset: (current - 1) * size }),
      this.databaseService.db
        .select({ total: sql<number>`count(*)::int` })
        .from(employees)
        .where(and(...conditions)),
    ]);

    return { items, total, page: current, pageSize: size };
  }

  /**
   * Compact, capped list for pickers (group members, user-to-employee link) that
   * need every employee rather than one page.
   */
  async getEmployeeOptions(organizationId: string, scope?: ResolvedScope) {
    return this.queryEmployees(this.employeeConditions(organizationId, { scope }), {
      limit: OPTIONS_LIMIT,
      offset: 0,
    });
  }

  /** Is this employee within the person's data access (branch, department, group or self)? */
  async isInScope(organizationId: string, employeeId: string, scope: ResolvedScope): Promise<boolean> {
    const [row] = await this.databaseService.db
      .select({ id: employees.id })
      .from(employees)
      .where(and(eq(employees.id, employeeId), eq(employees.organization_id, organizationId), employeeWhere(scope)))
      .limit(1);
    return Boolean(row);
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
        mobile: employees.mobile,
        gender: employees.gender,
        birthDate: employees.birth_date,
        passportNo: employees.passport_no,
        cardNo: employees.card_no,
        devicePrivilege: employees.device_privilege,
        photoUpdatedAt: employee_photos.updated_at,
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
      .leftJoin(employee_photos, eq(employee_photos.employee_id, employees.id))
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
}
