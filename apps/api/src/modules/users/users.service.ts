import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  ForbiddenException,
} from "@nestjs/common";
import * as bcrypt from "bcryptjs";
import {
  users,
  branches,
  employees,
  rolePermissions,
  audit_logs,
  rule_sets,
  eq,
  and,
  desc,
} from "@biometric/db";
import {
  Role,
  RolePermissionsConfig,
  DEFAULT_ROLE_PERMISSIONS,
  AuditLogItem,
  PolicyRuleSetConfig,
} from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { CreateUserDto } from "./dto/create-user.dto";

export interface UserListItem {
  id: string;
  username: string;
  email: string | null;
  role: Role;
  isActive: boolean;
  branchId: string | null;
  branchName: string | null;
  employeeId: string | null;
  employeeName: string | null;
  employeeCode: string | null;
  lastLoginAt: Date | null;
  createdAt: Date;
}

@Injectable()
export class UsersService {
  constructor(private readonly databaseService: DatabaseService) {}

  // =========================================================================
  // 1. GET ALL USERS FOR COMPANY
  // =========================================================================
  async getUsers(organizationId: string, branchScope: string | null = null): Promise<UserListItem[]> {
    const rows = await this.databaseService.db
      .select({
        id: users.id,
        username: users.username,
        email: users.email,
        role: users.role,
        isActive: users.is_active,
        branchId: users.branch_id,
        branchName: branches.name,
        employeeId: users.employee_id,
        employeeFirstName: employees.first_name,
        employeeLastName: employees.last_name,
        employeeCode: employees.employee_code,
        lastLoginAt: users.last_login_at,
        createdAt: users.created_at,
      })
      .from(users)
      .leftJoin(branches, eq(users.branch_id, branches.id))
      .leftJoin(employees, eq(users.employee_id, employees.id))
      .where(
        and(
          eq(users.organization_id, organizationId),
          branchScope ? eq(users.branch_id, branchScope) : undefined,
        ),
      )
      .orderBy(desc(users.created_at));

    return rows.map((r) => ({
      id: r.id,
      username: r.username,
      email: r.email,
      role: r.role as Role,
      isActive: r.isActive,
      branchId: r.branchId,
      branchName: r.branchName || null,
      employeeId: r.employeeId,
      employeeName: r.employeeFirstName
        ? `${r.employeeFirstName} ${r.employeeLastName || ""}`.trim()
        : null,
      employeeCode: r.employeeCode || null,
      lastLoginAt: r.lastLoginAt,
      createdAt: r.createdAt,
    }));
  }

  // =========================================================================
  // 2. CREATE NEW USER ACCOUNT
  // =========================================================================
  async createUser(
    organizationId: string,
    input: CreateUserDto,
    branchScope: string | null = null,
  ) {
    // A Branch Admin's accounts always belong to that branch, whatever the request says.
    const dto: CreateUserDto = branchScope ? { ...input, branchId: branchScope } : input;
    const normalizedUsername = dto.username.toLowerCase().trim();
    const normalizedEmail = dto.email ? dto.email.toLowerCase().trim() : null;

    // Safety Rule 0: a linked employee record must be in the Branch Admin's branch
    if (branchScope && dto.employeeId) {
      const [linked] = await this.databaseService.db
        .select({ branchId: employees.branch_id })
        .from(employees)
        .where(and(eq(employees.id, dto.employeeId), eq(employees.organization_id, organizationId)))
        .limit(1);

      if (!linked) {
        throw new NotFoundException("Selected employee record does not belong to this company.");
      }
      if (linked.branchId !== branchScope) {
        throw new ForbiddenException("Branch Admins can only link employees from their own branch.");
      }
    }

    // Safety Rule 1: BRANCH_ADMIN requires branchId
    if (dto.role === Role.BRANCH_ADMIN) {
      if (!dto.branchId) {
        throw new BadRequestException("BRANCH_ADMIN role requires an assigned branch.");
      }
      const [branchExists] = await this.databaseService.db
        .select({ id: branches.id })
        .from(branches)
        .where(and(eq(branches.id, dto.branchId), eq(branches.organization_id, organizationId)))
        .limit(1);

      if (!branchExists) {
        throw new NotFoundException("Selected branch does not belong to this company.");
      }
    }

    // Safety Rule 2: EMPLOYEE requires employeeId
    if (dto.role === Role.EMPLOYEE) {
      if (!dto.employeeId) {
        throw new BadRequestException("EMPLOYEE role requires linking to an employee record.");
      }
      const [empExists] = await this.databaseService.db
        .select({ id: employees.id })
        .from(employees)
        .where(and(eq(employees.id, dto.employeeId), eq(employees.organization_id, organizationId)))
        .limit(1);

      if (!empExists) {
        throw new NotFoundException("Selected employee record does not belong to this company.");
      }
    }

    // Safety Rule 3: Username uniqueness per organization
    const [existingUser] = await this.databaseService.db
      .select({ id: users.id })
      .from(users)
      .where(
        and(
          eq(users.organization_id, organizationId),
          eq(users.username, normalizedUsername)
        )
      )
      .limit(1);

    if (existingUser) {
      throw new ConflictException(`Username "${normalizedUsername}" is already taken in this company.`);
    }

    // Safety Rule 4: Email uniqueness per organization if provided
    if (normalizedEmail) {
      const [existingEmail] = await this.databaseService.db
        .select({ id: users.id })
        .from(users)
        .where(
          and(
            eq(users.organization_id, organizationId),
            eq(users.email, normalizedEmail)
          )
        )
        .limit(1);

      if (existingEmail) {
        throw new ConflictException(`Email "${normalizedEmail}" is already registered in this company.`);
      }
    }

    // Hash password securely
    const passwordHash = await bcrypt.hash(dto.password, 10);

    const [created] = await this.databaseService.db
      .insert(users)
      .values({
        organization_id: organizationId,
        username: normalizedUsername,
        email: normalizedEmail,
        password_hash: passwordHash,
        role: dto.role,
        branch_id: dto.branchId || null,
        employee_id: dto.employeeId || null,
        is_active: true,
      })
      .returning({
        id: users.id,
        username: users.username,
        email: users.email,
        role: users.role,
        isActive: users.is_active,
        createdAt: users.created_at,
      });

    await this.logAuditEvent({
      organizationId,
      action: "USER_CREATED",
      entity: "users",
      entityId: created.id,
      details: {
        username: created.username,
        role: created.role,
        branchId: dto.branchId || null,
        employeeId: dto.employeeId || null,
      },
    });

    return {
      message: `User account "${created.username}" created successfully with role ${created.role}.`,
      user: created,
    };
  }

  // =========================================================================
  // 3. TOGGLE USER STATUS
  // =========================================================================
  async toggleUserStatus(
    organizationId: string,
    userId: string,
    isActive: boolean,
    actorRole: Role,
    branchScope: string | null = null,
  ) {
    const [existing] = await this.databaseService.db
      .select({
        id: users.id,
        username: users.username,
        role: users.role,
        branchId: users.branch_id,
      })
      .from(users)
      .where(and(eq(users.id, userId), eq(users.organization_id, organizationId)))
      .limit(1);

    if (!existing) {
      throw new NotFoundException("User account not found.");
    }

    if (existing.role === Role.COMPANY_ADMIN && actorRole !== Role.COMPANY_ADMIN) {
      throw new ForbiddenException("Only Company Administrators can change a Company Administrator's status.");
    }

    // Branch Admins manage only the accounts in their own branch, below their own level.
    if (branchScope) {
      if (existing.branchId !== branchScope) {
        throw new ForbiddenException("Branch Admins can only manage users in their own branch.");
      }
      if (existing.role === Role.COMPANY_ADMIN || existing.role === Role.BRANCH_ADMIN) {
        throw new ForbiddenException("Branch Admins cannot change administrator accounts.");
      }
    }

    await this.databaseService.db
      .update(users)
      .set({
        is_active: isActive,
        updated_at: new Date(),
      })
      .where(eq(users.id, userId));

    await this.logAuditEvent({
      organizationId,
      action: isActive ? "USER_ACTIVATED" : "USER_SUSPENDED",
      entity: "users",
      entityId: userId,
      details: {
        username: existing.username,
        role: existing.role,
        status: isActive ? "ACTIVE" : "SUSPENDED",
      },
    });

    return {
      message: `User "${existing.username}" is now ${isActive ? "ACTIVE" : "SUSPENDED"}.`,
      userId,
      isActive,
    };
  }

  // =========================================================================
  // 4. GET ROLE PERMISSIONS MATRIX (Area B & Industry Standard RBAC)
  // =========================================================================
  async getRolePermissions(organizationId: string): Promise<RolePermissionsConfig[]> {
    const customRows = await this.databaseService.db
      .select()
      .from(rolePermissions)
      .where(eq(rolePermissions.organization_id, organizationId));

    const customByRole = new Map(customRows.map((r) => [r.role, r]));

    const allRoles: Role[] = [
      Role.COMPANY_ADMIN,
      Role.BRANCH_ADMIN,
      Role.HR_ADMIN,
      Role.MANAGER,
      Role.EMPLOYEE,
    ];

    return allRoles.map((role) => {
      // Company Admin always has 100% permissions
      if (role === Role.COMPANY_ADMIN) {
        return {
          role,
          ...DEFAULT_ROLE_PERMISSIONS[Role.COMPANY_ADMIN],
        };
      }

      const custom = customByRole.get(role);
      if (custom) {
        return {
          role,
          canManageStructure: custom.can_manage_structure,
          canManageWorkforce: custom.can_manage_workforce,
          canManageDevices: custom.can_manage_devices,
          canManageShifts: custom.can_manage_shifts,
          canApproveRequests: custom.can_approve_requests,
          canExportReports: custom.can_export_reports,
          canViewPunches: custom.can_view_punches,
        };
      }

      const defaults = DEFAULT_ROLE_PERMISSIONS[role] || {
        canManageStructure: false,
        canManageWorkforce: false,
        canManageDevices: false,
        canManageShifts: false,
        canApproveRequests: false,
        canExportReports: false,
        canViewPunches: false,
      };

      return {
        role,
        ...defaults,
      };
    });
  }

  // =========================================================================
  // 5. UPDATE ROLE PERMISSIONS (Area B & Industry Standard RBAC)
  // =========================================================================
  async updateRolePermissions(
    organizationId: string,
    role: Role,
    dto: Partial<RolePermissionsConfig>
  ): Promise<RolePermissionsConfig> {
    if (role === Role.COMPANY_ADMIN) {
      throw new BadRequestException("Company Admin master permissions cannot be altered or restricted.");
    }

    const [existing] = await this.databaseService.db
      .select()
      .from(rolePermissions)
      .where(and(eq(rolePermissions.organization_id, organizationId), eq(rolePermissions.role, role)))
      .limit(1);

    const defaults = DEFAULT_ROLE_PERMISSIONS[role] || {
      canManageStructure: false,
      canManageWorkforce: false,
      canManageDevices: false,
      canManageShifts: false,
      canApproveRequests: false,
      canExportReports: false,
      canViewPunches: false,
    };

    if (existing) {
      const [updated] = await this.databaseService.db
        .update(rolePermissions)
        .set({
          can_manage_structure:
            dto.canManageStructure !== undefined ? dto.canManageStructure : existing.can_manage_structure,
          can_manage_workforce:
            dto.canManageWorkforce !== undefined ? dto.canManageWorkforce : existing.can_manage_workforce,
          can_manage_devices:
            dto.canManageDevices !== undefined ? dto.canManageDevices : existing.can_manage_devices,
          can_manage_shifts:
            dto.canManageShifts !== undefined ? dto.canManageShifts : existing.can_manage_shifts,
          can_approve_requests:
            dto.canApproveRequests !== undefined ? dto.canApproveRequests : existing.can_approve_requests,
          can_export_reports:
            dto.canExportReports !== undefined ? dto.canExportReports : existing.can_export_reports,
          can_view_punches:
            dto.canViewPunches !== undefined ? dto.canViewPunches : existing.can_view_punches,
          updated_at: new Date(),
        })
        .where(eq(rolePermissions.id, existing.id))
        .returning();

      const result = {
        role: updated.role as Role,
        canManageStructure: updated.can_manage_structure,
        canManageWorkforce: updated.can_manage_workforce,
        canManageDevices: updated.can_manage_devices,
        canManageShifts: updated.can_manage_shifts,
        canApproveRequests: updated.can_approve_requests,
        canExportReports: updated.can_export_reports,
        canViewPunches: updated.can_view_punches,
      };

      await this.logAuditEvent({
        organizationId,
        action: "ROLE_PERMISSIONS_UPDATED",
        entity: "role_permissions",
        entityId: role,
        details: { role, updatedFlags: dto },
      });

      return result;
    } else {
      const [created] = await this.databaseService.db
        .insert(rolePermissions)
        .values({
          organization_id: organizationId,
          role,
          can_manage_structure:
            dto.canManageStructure !== undefined ? dto.canManageStructure : defaults.canManageStructure,
          can_manage_workforce:
            dto.canManageWorkforce !== undefined ? dto.canManageWorkforce : defaults.canManageWorkforce,
          can_manage_devices:
            dto.canManageDevices !== undefined ? dto.canManageDevices : defaults.canManageDevices,
          can_manage_shifts:
            dto.canManageShifts !== undefined ? dto.canManageShifts : defaults.canManageShifts,
          can_approve_requests:
            dto.canApproveRequests !== undefined ? dto.canApproveRequests : defaults.canApproveRequests,
          can_export_reports:
            dto.canExportReports !== undefined ? dto.canExportReports : defaults.canExportReports,
          can_view_punches:
            dto.canViewPunches !== undefined ? dto.canViewPunches : defaults.canViewPunches,
        })
        .returning();

      const result = {
        role: created.role as Role,
        canManageStructure: created.can_manage_structure,
        canManageWorkforce: created.can_manage_workforce,
        canManageDevices: created.can_manage_devices,
        canManageShifts: created.can_manage_shifts,
        canApproveRequests: created.can_approve_requests,
        canExportReports: created.can_export_reports,
        canViewPunches: created.can_view_punches,
      };

      await this.logAuditEvent({
        organizationId,
        action: "ROLE_PERMISSIONS_UPDATED",
        entity: "role_permissions",
        entityId: role,
        details: { role, updatedFlags: dto },
      });

      return result;
    }
  }

  // =========================================================================
  // 6. RESET ROLE PERMISSIONS TO DEFAULT
  // =========================================================================
  async resetRolePermissions(organizationId: string, role: Role): Promise<RolePermissionsConfig> {
    if (role === Role.COMPANY_ADMIN) {
      return {
        role,
        ...DEFAULT_ROLE_PERMISSIONS[Role.COMPANY_ADMIN],
      };
    }

    await this.databaseService.db
      .delete(rolePermissions)
      .where(and(eq(rolePermissions.organization_id, organizationId), eq(rolePermissions.role, role)));

    await this.logAuditEvent({
      organizationId,
      action: "ROLE_PERMISSIONS_RESET",
      entity: "role_permissions",
      entityId: role,
      details: {
        role,
        restoredTo: "BIOSTAR_STANDARD_DEFAULTS",
      },
    });

    const defaults = DEFAULT_ROLE_PERMISSIONS[role] || {
      canManageStructure: false,
      canManageWorkforce: false,
      canManageDevices: false,
      canManageShifts: false,
      canApproveRequests: false,
      canExportReports: false,
      canViewPunches: false,
    };

    return {
      role,
      ...defaults,
    };
  }

  // =========================================================================
  // 7. AUDIT LOGGING HELPER & QUERY
  // =========================================================================
  async logAuditEvent(data: {
    organizationId: string;
    userId?: string | null;
    action: string;
    entity: string;
    entityId?: string | null;
    details?: Record<string, any> | null;
    ipAddress?: string | null;
  }) {
    try {
      await this.databaseService.db.insert(audit_logs).values({
        organization_id: data.organizationId,
        user_id: data.userId || null,
        action: data.action,
        entity: data.entity,
        entity_id: data.entityId || null,
        details: data.details || null,
        ip_address: data.ipAddress || null,
      });
    } catch (err) {
      console.warn("Could not record audit log:", err);
    }
  }

  async getAuditLogs(organizationId: string): Promise<AuditLogItem[]> {
    const rows = await this.databaseService.db
      .select({
        id: audit_logs.id,
        action: audit_logs.action,
        entity: audit_logs.entity,
        entityId: audit_logs.entity_id,
        details: audit_logs.details,
        ipAddress: audit_logs.ip_address,
        createdAt: audit_logs.created_at,
        userId: audit_logs.user_id,
        username: users.username,
        userRole: users.role,
      })
      .from(audit_logs)
      .leftJoin(users, eq(audit_logs.user_id, users.id))
      .where(eq(audit_logs.organization_id, organizationId))
      .orderBy(desc(audit_logs.created_at))
      .limit(200);

    return rows.map((r) => ({
      id: Number(r.id),
      action: r.action,
      entity: r.entity,
      entityId: r.entityId,
      details: r.details as AuditLogItem["details"],
      ipAddress: r.ipAddress,
      createdAt: r.createdAt,
      userId: r.userId,
      username: r.username || (r.userId ? "Company Admin" : "System Daemon"),
      userRole: (r.userRole as Role) || (r.userId ? Role.COMPANY_ADMIN : null),
    }));
  }

  // =========================================================================
  // 8. POLICY RULES (AREA G)
  // =========================================================================
  async getPolicyRules(organizationId: string): Promise<PolicyRuleSetConfig> {
    const [existing] = await this.databaseService.db
      .select()
      .from(rule_sets)
      .where(and(eq(rule_sets.organization_id, organizationId), eq(rule_sets.scope, "GLOBAL")))
      .limit(1);

    if (existing) {
      return {
        id: existing.id,
        name: existing.name,
        scope: existing.scope,
        gracePeriodMinutes: 15,
        halfDayLateMinutes: existing.late_half_day_from_min || 120,
        fullDayLateMinutes: existing.late_full_day_from_min || 240,
        earlyLeaveMinutes: existing.early_half_day_from_min || 60,
        missingCheckoutResult: (existing.missing_checkout_result as PolicyRuleSetConfig["missingCheckoutResult"]) || "INCOMPLETE",
        overtimeMode: (existing.overtime_mode as PolicyRuleSetConfig["overtimeMode"]) || "APPROVAL",
        weekendOtEnabled: existing.weekend_ot_enabled,
        holidayOtEnabled: existing.holiday_ot_enabled,
        isActive: existing.is_active,
      };
    }

    return {
      name: "Global Company Attendance Policy",
      scope: "GLOBAL",
      gracePeriodMinutes: 15,
      halfDayLateMinutes: 120,
      fullDayLateMinutes: 240,
      earlyLeaveMinutes: 60,
      missingCheckoutResult: "INCOMPLETE",
      overtimeMode: "APPROVAL",
      weekendOtEnabled: true,
      holidayOtEnabled: true,
      isActive: true,
    };
  }

  async updatePolicyRules(
    organizationId: string,
    dto: Partial<PolicyRuleSetConfig>,
    userId?: string
  ): Promise<PolicyRuleSetConfig> {
    const [existing] = await this.databaseService.db
      .select()
      .from(rule_sets)
      .where(and(eq(rule_sets.organization_id, organizationId), eq(rule_sets.scope, "GLOBAL")))
      .limit(1);

    if (existing) {
      await this.databaseService.db
        .update(rule_sets)
        .set({
          name: dto.name || existing.name,
          late_half_day_from_min: dto.halfDayLateMinutes ?? existing.late_half_day_from_min,
          late_full_day_from_min: dto.fullDayLateMinutes ?? existing.late_full_day_from_min,
          early_half_day_from_min: dto.earlyLeaveMinutes ?? existing.early_half_day_from_min,
          missing_checkout_result: dto.missingCheckoutResult ?? existing.missing_checkout_result,
          overtime_mode: dto.overtimeMode ?? existing.overtime_mode,
          weekend_ot_enabled: dto.weekendOtEnabled ?? existing.weekend_ot_enabled,
          holiday_ot_enabled: dto.holidayOtEnabled ?? existing.holiday_ot_enabled,
          updated_at: new Date(),
        })
        .where(eq(rule_sets.id, existing.id));
    } else {
      await this.databaseService.db.insert(rule_sets).values({
        organization_id: organizationId,
        scope: "GLOBAL",
        name: dto.name || "Global Company Attendance Policy",
        late_half_day_from_min: dto.halfDayLateMinutes ?? 120,
        late_full_day_from_min: dto.fullDayLateMinutes ?? 240,
        early_half_day_from_min: dto.earlyLeaveMinutes ?? 60,
        missing_checkout_result: dto.missingCheckoutResult ?? "INCOMPLETE",
        overtime_mode: dto.overtimeMode ?? "APPROVAL",
        weekend_ot_enabled: dto.weekendOtEnabled ?? true,
        holiday_ot_enabled: dto.holidayOtEnabled ?? true,
        is_active: true,
      });
    }

    await this.logAuditEvent({
      organizationId,
      userId,
      action: "POLICY_RULES_UPDATED",
      entity: "rule_sets",
      details: dto,
    });

    return this.getPolicyRules(organizationId);
  }
}

