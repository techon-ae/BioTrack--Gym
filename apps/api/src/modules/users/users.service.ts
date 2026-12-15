import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  ForbiddenException,
} from "@nestjs/common";
import * as bcrypt from "bcryptjs";
import { assertAnotherCompanyAdmin } from "../../common/utils/company-admins";
import {
  users,
  branches,
  departments,
  members,
  rolePermissions,
  custom_roles,
  audit_logs,
  sessions,
  eq,
  and,
  desc,
  sql,
  inArray,
} from "@biometric/db";
import {
  FULL_SCOPE,
  Role,
  RolePermissionsConfig,
  MODULE_KEYS,
  canWriteBranches,
  normalizeModulePermissions,
  type AccessSummary,
  type ActionFlags,
  type ModuleKey,
  type ResolvedScope,
  AuditLogItem,
} from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { CreateUserDto } from "./dto/create-user.dto";
import { UpdateRolePermissionsDto } from "./dto/role-permissions.dto";
import { resolveRoleModules } from "../../common/permissions/role-permissions.mapper";
import { memberWhere } from "../../common/scope/scope-filter";
import { UserAccessService, type CheckedAccess } from "./user-access.service";
import { userWhere } from "./user-visibility";
import { assertPasswordAllowed } from "../../common/utils/password-rule";
import { usernameFor } from "../../common/utils/internal-username";

const sameFlags = (a: ActionFlags, b: ActionFlags) =>
  a.create === b.create && a.read === b.read && a.update === b.update && a.delete === b.delete;

export interface UserListItem {
  id: string;
  username: string;
  email: string | null;
  role: Role;
  customRoleId: string | null;
  customRoleName: string | null;
  /** Whose data the account sees, with names. */
  access: AccessSummary;
  isActive: boolean;
  twoStepEnabled: boolean;
  branchId: string | null;
  branchName: string | null;
  memberId: string | null;
  memberName: string | null;
  memberCode: string | null;
  lastLoginAt: Date | null;
  createdAt: Date;
}

@Injectable()
export class UsersService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly userAccess: UserAccessService,
  ) {}

  // =========================================================================
  // 1. GET ALL USERS FOR COMPANY
  // =========================================================================
  /**
   * Accounts the person may see: everyone's for whole-company access; for chosen branches the
   * accounts of those branches; otherwise the accounts of the people they can see.
   */
  async getUsers(organizationId: string, scope: ResolvedScope = FULL_SCOPE): Promise<UserListItem[]> {
    const rows = await this.databaseService.db
      .select({
        id: users.id,
        username: users.username,
        email: users.email,
        role: users.role,
        customRoleId: users.custom_role_id,
        customRoleName: custom_roles.name,
        accessScope: users.access_scope,
        isActive: users.is_active,
        twoStepAt: users.totp_enabled_at,
        branchId: users.branch_id,
        branchName: branches.name,
        memberId: users.member_id,
        memberFirstName: members.first_name,
        memberLastName: members.last_name,
        memberCode: members.member_code,
        memberDepartmentId: members.department_id,
        memberDepartmentName: departments.name,
        lastLoginAt: users.last_login_at,
        createdAt: users.created_at,
      })
      .from(users)
      .leftJoin(branches, eq(users.branch_id, branches.id))
      .leftJoin(members, eq(users.member_id, members.id))
      .leftJoin(departments, eq(members.department_id, departments.id))
      .leftJoin(custom_roles, eq(users.custom_role_id, custom_roles.id))
      .where(and(eq(users.organization_id, organizationId), userWhere(scope)))
      .orderBy(desc(users.created_at));

    const access = await this.userAccess.summaries(
      organizationId,
      rows.map((r) => ({
        id: r.id,
        role: r.role,
        accessScope: r.accessScope,
        branchId: r.branchId,
        branchName: r.branchName,
        memberDepartmentId: r.memberDepartmentId,
        memberDepartmentName: r.memberDepartmentName,
      }))
    );

    return rows.map((r) => ({
      access: access.get(r.id) ?? { kind: "SELF", items: [] },
      id: r.id,
      username: r.username,
      email: r.email,
      role: r.role as Role,
      customRoleId: r.customRoleId,
      customRoleName: r.customRoleName ?? null,
      isActive: r.isActive,
      twoStepEnabled: Boolean(r.twoStepAt),
      branchId: r.branchId,
      branchName: r.branchName || null,
      memberId: r.memberId,
      memberName: r.memberFirstName
        ? `${r.memberFirstName} ${r.memberLastName || ""}`.trim()
        : null,
      memberCode: r.memberCode || null,
      lastLoginAt: r.lastLoginAt,
      createdAt: r.createdAt,
    }));
  }

  // =========================================================================
  // 2. CREATE NEW USER ACCOUNT
  // =========================================================================
  /**
   * Creates an account with an already checked data access (UserAccessService.check).
   * A person limited to some branches can only create accounts in those branches and link
   * members they can see.
   */
  async createUser(
    organizationId: string,
    input: CreateUserDto,
    actor: ResolvedScope,
    access: CheckedAccess,
    actorId?: string,
  ) {
    // A Branch Admin account's home branch is its first chosen branch unless one is given.
    const dto: CreateUserDto = {
      ...input,
      branchId: input.branchId || (access.kind === "BRANCHES" ? access.ids[0] : undefined),
    };
    const email = dto.email.toLowerCase().trim();

    if (dto.branchId && !canWriteBranches(actor, [dto.branchId])) {
      throw new ForbiddenException("You can only create accounts in branches within your access.");
    }

    // Safety Rule 0: a linked member record must be someone the creator can see
    if (dto.memberId) {
      const [linked] = await this.databaseService.db
        .select({ id: members.id })
        .from(members)
        .where(and(eq(members.id, dto.memberId), eq(members.organization_id, organizationId), memberWhere(actor)))
        .limit(1);

      if (!linked) {
        throw new NotFoundException("Selected member record does not belong to this company or is outside your access.");
      }
    }

    // Safety Rule 1: roles that work inside one branch need a branch
    if (dto.role === Role.BRANCH_ADMIN || dto.role === Role.TRAINER || dto.role === Role.MONITOR) {
      if (!dto.branchId) {
        throw new BadRequestException(`The ${dto.role} role requires an assigned branch.`);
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

    // Safety Rule 2: the self-service portal roles need a member record
    if (dto.role === Role.EMPLOYEE || dto.role === Role.CUSTOMER) {
      if (!dto.memberId) {
        throw new BadRequestException(`The ${dto.role} role requires linking to a member record.`);
      }
      const [empExists] = await this.databaseService.db
        .select({ id: members.id })
        .from(members)
        .where(and(eq(members.id, dto.memberId), eq(members.organization_id, organizationId)))
        .limit(1);

      if (!empExists) {
        throw new NotFoundException("Selected member record does not belong to this company.");
      }
    }

    // Safety Rule 3: one account per email in a company.
    const [existingEmail] = await this.databaseService.db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.organization_id, organizationId), sql`lower(${users.email}) = ${email}`))
      .limit(1);
    if (existingEmail) {
      throw new ConflictException(`Email "${email}" is already registered in this company.`);
    }

    assertPasswordAllowed(dto.password);

    // Hash password securely
    const passwordHash = await bcrypt.hash(dto.password, 10);

    const created = await this.databaseService.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(users)
        .values({
          organization_id: organizationId,
          username: usernameFor(email),
          email,
          password_hash: passwordHash,
          role: dto.role,
          custom_role_id: dto.customRoleId || null,
          branch_id: dto.branchId || null,
          member_id: dto.memberId || null,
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
      await this.userAccess.save(tx, organizationId, row.id, access);
      return row;
    });

    await this.logAuditEvent({
      organizationId,
      userId: actorId,
      action: "USER_CREATED",
      entity: "users",
      entityId: created.id,
      details: {
        username: email,
        role: created.role,
        branchId: dto.branchId || null,
        memberId: dto.memberId || null,
        access: { kind: access.kind, ids: access.ids },
      },
    });

    return {
      message: `User account "${email}" created successfully with role ${created.role}.`,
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
    actor: ResolvedScope = FULL_SCOPE,
    actorId?: string,
  ) {
    if (!isActive && userId === actorId) {
      throw new BadRequestException("You cannot suspend your own account. Another administrator can.");
    }
    // Only accounts the person can see in the list can be switched on or off.
    const [existing] = await this.databaseService.db
      .select({
        id: users.id,
        username: users.username,
        role: users.role,
      })
      .from(users)
      .leftJoin(members, eq(users.member_id, members.id))
      .where(and(eq(users.id, userId), eq(users.organization_id, organizationId), userWhere(actor)))
      .limit(1);

    if (!existing) {
      throw new NotFoundException("User account not found.");
    }

    if (existing.role === Role.COMPANY_ADMIN && actorRole !== Role.COMPANY_ADMIN) {
      throw new ForbiddenException("Only Company Administrators can change a Company Administrator's status.");
    }

    // People limited to part of the company manage accounts below administrator level only.
    if (actor.kind !== "ALL" && (existing.role === Role.COMPANY_ADMIN || existing.role === Role.BRANCH_ADMIN)) {
      throw new ForbiddenException("Only accounts that see the whole company can change administrator accounts.");
    }

    await this.databaseService.db.transaction(async (tx) => {
      if (!isActive) await assertAnotherCompanyAdmin(tx, organizationId, { userId });
      await tx
        .update(users)
        .set({
          is_active: isActive,
          updated_at: new Date(),
        })
        .where(eq(users.id, userId));
      // Signed out for good: switching the account on again must not bring old sign-ins back.
      if (!isActive) await tx.update(sessions).set({ revoked_at: new Date() }).where(eq(sessions.user_id, userId));
    });

    await this.logAuditEvent({
      organizationId,
      userId: actorId,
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
  // 4. GET ROLE PERMISSIONS (per-module Create / Read / Update / Delete)
  // =========================================================================
  async getRolePermissions(organizationId: string): Promise<RolePermissionsConfig[]> {
    const rows = await this.databaseService.db
      .select()
      .from(rolePermissions)
      .where(eq(rolePermissions.organization_id, organizationId));

    const rowByRole = new Map(rows.map((r) => [r.role, r]));
    const allRoles: Role[] = [
      Role.COMPANY_ADMIN,
      Role.BRANCH_ADMIN,
      Role.HR_ADMIN,
      Role.MANAGER,
      Role.EMPLOYEE,
      Role.CUSTOMER,
      Role.TRAINER,
      Role.MONITOR,
    ];

    return allRoles.map((role) => ({
      role,
      modules: resolveRoleModules(role, rowByRole.get(role)),
    }));
  }

  // =========================================================================
  // 5. UPDATE ROLE PERMISSIONS
  // =========================================================================
  async updateRolePermissions(
    organizationId: string,
    role: Role,
    dto: UpdateRolePermissionsDto,
    actorId?: string
  ): Promise<RolePermissionsConfig> {
    if (role === Role.COMPANY_ADMIN) {
      throw new BadRequestException("Company Admin master permissions cannot be altered or restricted.");
    }
    if (role === Role.EMPLOYEE || role === Role.CUSTOMER) {
      throw new BadRequestException(
        "The Member login is the self-service portal and cannot be changed. To give a member more, make a custom role."
      );
    }

    const [existing] = await this.databaseService.db
      .select()
      .from(rolePermissions)
      .where(and(eq(rolePermissions.organization_id, organizationId), eq(rolePermissions.role, role)))
      .limit(1);

    const before = resolveRoleModules(role, existing);
    const merged: Record<string, Partial<ActionFlags>> = { ...before };
    for (const [key, flags] of Object.entries(dto.modules ?? {})) {
      if (key in before) merged[key] = { ...before[key as ModuleKey], ...flags };
    }
    const after = normalizeModulePermissions(merged, before);

    if (existing) {
      await this.databaseService.db
        .update(rolePermissions)
        .set({ permissions: after, updated_at: new Date() })
        .where(eq(rolePermissions.id, existing.id));
    } else {
      await this.databaseService.db
        .insert(rolePermissions)
        .values({ organization_id: organizationId, role, permissions: after });
    }

    await this.logAuditEvent({
      organizationId,
      userId: actorId,
      action: "ROLE_PERMISSIONS_UPDATED",
      entity: "role_permissions",
      entityId: role,
      details: { role, changedModules: MODULE_KEYS.filter((k) => !sameFlags(before[k], after[k])) },
    });

    return { role, modules: after };
  }

  // =========================================================================
  // 6. RESET ROLE PERMISSIONS TO DEFAULT
  // =========================================================================
  async resetRolePermissions(organizationId: string, role: Role, actorId?: string): Promise<RolePermissionsConfig> {
    if (role === Role.COMPANY_ADMIN || role === Role.EMPLOYEE || role === Role.CUSTOMER) {
      return { role, modules: resolveRoleModules(role) };
    }

    await this.databaseService.db
      .delete(rolePermissions)
      .where(and(eq(rolePermissions.organization_id, organizationId), eq(rolePermissions.role, role)));

    await this.logAuditEvent({
      organizationId,
      userId: actorId,
      action: "ROLE_PERMISSIONS_RESET",
      entity: "role_permissions",
      entityId: role,
      details: { role, restoredTo: "BIOSTAR_STANDARD_DEFAULTS" },
    });

    return { role, modules: resolveRoleModules(role) };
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

  /**
   * The latest 200 events. Someone who does not see the whole company gets only what was done by
   * themselves and by accounts whose data access fits inside theirs.
   */
  async getAuditLogs(organizationId: string, viewer: { id: string; scope: ResolvedScope }): Promise<AuditLogItem[]> {
    const actors = viewer.scope.kind === "ALL" ? null : await this.actorsWithin(organizationId, viewer);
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
        username: sql<string | null>`coalesce(${users.email}, ${users.username})`,
        userRole: users.role,
      })
      .from(audit_logs)
      .leftJoin(users, eq(audit_logs.user_id, users.id))
      .where(and(eq(audit_logs.organization_id, organizationId), actors ? inArray(audit_logs.user_id, actors) : undefined))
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
      username: r.username ?? null,
      userRole: (r.userRole as Role) ?? null,
    }));
  }

  /** The viewer, and every account they can see whose own access is no wider than theirs. */
  private async actorsWithin(organizationId: string, viewer: { id: string; scope: ResolvedScope }): Promise<string[]> {
    const accounts = await this.databaseService.db
      .select({
        id: users.id,
        role: users.role,
        accessScope: users.access_scope,
        branchId: users.branch_id,
        memberId: users.member_id,
      })
      .from(users)
      .leftJoin(members, eq(users.member_id, members.id))
      .where(
        and(
          eq(users.organization_id, organizationId),
          userWhere(viewer.scope),
          // Only accounts that have done something are worth checking.
          sql`EXISTS (SELECT 1 FROM audit_logs a WHERE a.organization_id = ${organizationId}::uuid AND a.user_id = ${users.id})`
        )
      );
    const within = await Promise.all(accounts.map((a) => this.userAccess.isWithin(organizationId, viewer.scope, a)));
    return [viewer.id, ...accounts.filter((_, i) => within[i]).map((a) => a.id)];
  }
}

