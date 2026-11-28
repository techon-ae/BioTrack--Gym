import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { audit_logs, branches, custom_roles, employees, rolePermissions, users, and, asc, eq, sql } from "@biometric/db";
import {
  CRUD_ACTIONS,
  FULL_SCOPE,
  MODULE_KEYS,
  PERMISSION_MODULES,
  Role,
  hasPermission,
  normalizeModulePermissions,
  roleForAccessKind,
  type ActionFlags,
  type CustomRoleItem,
  type ModuleKey,
  type ModulePermissions,
} from "@biometric/shared";
import { assertAnotherCompanyAdmin } from "../../common/utils/company-admins";
import { DatabaseService } from "../../database/database.service";
import { resolveCustomRoleModules, resolveRoleModules } from "../../common/permissions/role-permissions.mapper";
import type { ChangeUserRoleDto, CreateCustomRoleDto, UpdateCustomRoleDto } from "./dto/custom-role.dto";
import type { UpdateRolePermissionsDto } from "./dto/role-permissions.dto";
import { UserAccessService } from "./user-access.service";

const sameFlags = (a: ActionFlags, b: ActionFlags) =>
  a.create === b.create && a.read === b.read && a.update === b.update && a.delete === b.delete;

/** Postgres error code, also when the driver wraps the error in `cause`. */
const pgCode = (err: unknown) => {
  const e = err as { code?: string; cause?: { code?: string } };
  return e.code ?? e.cause?.code;
};

const BUILT_IN_ROLES = Object.values(Role) as string[];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Roles a company adds itself. A role says only WHAT its holders may do (its permissions);
 * WHOSE data they see is chosen per account. Only the Company Admin manages them
 * (checked in the controller).
 */
@Injectable()
export class CustomRolesService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly userAccess: UserAccessService
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  async list(organizationId: string): Promise<CustomRoleItem[]> {
    const rows = await this.db
      .select({
        id: custom_roles.id,
        name: custom_roles.name,
        description: custom_roles.description,
        permissions: custom_roles.permissions,
        // Written out in full: inside the subquery an unqualified "id" would mean users.id.
        userCount: sql<number>`(select count(*)::int from users u where u.custom_role_id = "custom_roles"."id")`,
      })
      .from(custom_roles)
      .where(eq(custom_roles.organization_id, organizationId))
      .orderBy(asc(custom_roles.name));
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      modules: resolveCustomRoleModules(r.permissions),
      userCount: r.userCount,
    }));
  }

  private async findOne(organizationId: string, id: string) {
    const [row] = (await this.list(organizationId)).filter((r) => r.id === id);
    if (!row) throw new NotFoundException("Role not found.");
    return row;
  }

  /** 404 unless the custom role belongs to this company. */
  async assertExists(organizationId: string, id: string): Promise<void> {
    const [row] = await this.db
      .select({ id: custom_roles.id })
      .from(custom_roles)
      .where(and(eq(custom_roles.id, id), eq(custom_roles.organization_id, organizationId)));
    if (!row) throw new NotFoundException("Selected role does not belong to this company.");
  }

  /**
   * The role of a new account, built-in or custom: every right in it must be one the giver holds (a
   * Company Admin holds all). Otherwise anyone who can add accounts could make a login with more rights
   * than their own and sign in with it, the same way data access may never widen.
   */
  async assertWithinOwnRights(
    organizationId: string,
    wanted: { role: Role; customRoleId?: string | null },
    giver: { role: string; modules: Partial<ModulePermissions> | undefined },
    refusal = "This role has rights you do not have, so you cannot give it"
  ): Promise<void> {
    if (giver.role === Role.COMPANY_ADMIN) return;
    const rights = wanted.customRoleId
      ? await this.customRoleModules(organizationId, wanted.customRoleId)
      : await this.builtInModules(organizationId, wanted.role);
    const missing = this.rightsBeyond(rights, giver.modules);
    if (missing.length > 0) {
      throw new ForbiddenException(
        `${refusal}: ${missing.slice(0, 5).join(", ")}${
          missing.length > 5 ? ` and ${missing.length - 5} more` : ""
        }. Ask a Company Admin.`
      );
    }
  }

  /** The built-in roles this person may give a new account (the same rule as above, for the form). */
  async givableBuiltInRoles(
    organizationId: string,
    giver: { role: string; modules: Partial<ModulePermissions> | undefined }
  ): Promise<Role[]> {
    if (giver.role === Role.COMPANY_ADMIN) return Object.values(Role);
    // Nor may a Branch Admin make another Branch Admin.
    const others = Object.values(Role).filter(
      (role) => role !== Role.COMPANY_ADMIN && !(role === Role.BRANCH_ADMIN && giver.role === Role.BRANCH_ADMIN)
    );
    const beyond = await Promise.all(
      others.map(async (role) => this.rightsBeyond(await this.builtInModules(organizationId, role), giver.modules))
    );
    return others.filter((_, i) => beyond[i].length === 0);
  }

  /** The rights in `wanted` that `held` lacks, as "Shifts (create)". */
  private rightsBeyond(wanted: Partial<ModulePermissions>, held: Partial<ModulePermissions> | undefined): string[] {
    return PERMISSION_MODULES.flatMap((m) =>
      CRUD_ACTIONS.filter((a) => hasPermission(wanted, m.key, a) && !hasPermission(held, m.key, a)).map((a) => `${m.label} (${a})`)
    );
  }

  private async customRoleModules(organizationId: string, id: string) {
    const [row] = await this.db
      .select({ permissions: custom_roles.permissions })
      .from(custom_roles)
      .where(and(eq(custom_roles.id, id), eq(custom_roles.organization_id, organizationId)));
    if (!row) throw new NotFoundException("Selected role does not belong to this company.");
    return resolveCustomRoleModules(row.permissions as Record<string, Record<string, boolean>> | null);
  }

  private async builtInModules(organizationId: string, role: Role) {
    const [row] = await this.db
      .select()
      .from(rolePermissions)
      .where(and(eq(rolePermissions.organization_id, organizationId), eq(rolePermissions.role, role)))
      .limit(1);
    return resolveRoleModules(role, row);
  }

  /** Name must be free among custom roles (case-insensitive). Built-in names are kept for the built-ins. */
  private async assertNameFree(organizationId: string, name: string, exceptId?: string) {
    const reserved = ["company admin", "hr admin", "branch admin", "manager", "department manager", "employee"];
    if (reserved.includes(name.toLowerCase())) {
      throw new ConflictException(`"${name}" is a built-in role name. Choose another name.`);
    }
    const [clash] = await this.db
      .select({ id: custom_roles.id })
      .from(custom_roles)
      .where(
        and(
          eq(custom_roles.organization_id, organizationId),
          sql`lower(${custom_roles.name}) = ${name.toLowerCase()}`,
          exceptId ? sql`${custom_roles.id} <> ${exceptId}` : undefined
        )
      );
    if (clash) throw new ConflictException(`A role named "${name}" already exists.`);
  }

  /** Starting permissions: a built-in role's (as set in this company), another custom role's, or none. */
  private async startingRights(organizationId: string, copyFrom?: string): Promise<ModulePermissions> {
    if (!copyFrom) return normalizeModulePermissions({});
    if (BUILT_IN_ROLES.includes(copyFrom)) {
      const role = copyFrom as Role;
      const [row] = await this.db
        .select()
        .from(rolePermissions)
        .where(and(eq(rolePermissions.organization_id, organizationId), eq(rolePermissions.role, role)));
      return resolveRoleModules(role, row);
    }
    if (UUID.test(copyFrom)) return (await this.findOne(organizationId, copyFrom)).modules;
    throw new BadRequestException("Copy permissions from a built-in role or one of your roles.");
  }

  async create(organizationId: string, actorId: string, dto: CreateCustomRoleDto): Promise<CustomRoleItem> {
    const name = dto.name.trim();
    await this.assertNameFree(organizationId, name);
    const permissions = await this.startingRights(organizationId, dto.copyFrom);

    try {
      const id = await this.db.transaction(async (tx) => {
        const [created] = await tx
          .insert(custom_roles)
          .values({ organization_id: organizationId, name, description: dto.description?.trim() || null, permissions })
          .returning({ id: custom_roles.id });
        await tx.insert(audit_logs).values({
          organization_id: organizationId,
          user_id: actorId,
          action: "CUSTOM_ROLE_CREATED",
          entity: "custom_roles",
          entity_id: created.id,
          details: { name, copyFrom: dto.copyFrom ?? null },
        });
        return created.id;
      });
      return this.findOne(organizationId, id);
    } catch (err) {
      if (pgCode(err) === "23505") throw new ConflictException(`A role named "${name}" already exists.`);
      throw err;
    }
  }

  async update(organizationId: string, actorId: string, id: string, dto: UpdateCustomRoleDto): Promise<CustomRoleItem> {
    const current = await this.findOne(organizationId, id);
    const name = dto.name?.trim() ?? current.name;
    if (name.toLowerCase() !== current.name.toLowerCase()) await this.assertNameFree(organizationId, name, id);
    await this.db.transaction(async (tx) => {
      await tx
        .update(custom_roles)
        .set({
          name,
          description: dto.description !== undefined ? dto.description?.trim() || null : current.description,
          updated_at: new Date(),
        })
        .where(and(eq(custom_roles.id, id), eq(custom_roles.organization_id, organizationId)));
      await tx.insert(audit_logs).values({
        organization_id: organizationId,
        user_id: actorId,
        action: "CUSTOM_ROLE_UPDATED",
        entity: "custom_roles",
        entity_id: id,
        details: { from: current.name, to: name },
      });
    });
    return this.findOne(organizationId, id);
  }

  async updatePermissions(
    organizationId: string,
    actorId: string,
    id: string,
    dto: UpdateRolePermissionsDto
  ): Promise<CustomRoleItem> {
    const current = await this.findOne(organizationId, id);
    const before = current.modules;
    const merged: Record<string, Partial<ActionFlags>> = { ...before };
    for (const [key, flags] of Object.entries(dto.modules ?? {})) {
      if (key in before) merged[key] = { ...before[key as ModuleKey], ...flags };
    }
    const after = normalizeModulePermissions(merged, before);
    await this.db.transaction(async (tx) => {
      await tx
        .update(custom_roles)
        .set({ permissions: after, updated_at: new Date() })
        .where(and(eq(custom_roles.id, id), eq(custom_roles.organization_id, organizationId)));
      await tx.insert(audit_logs).values({
        organization_id: organizationId,
        user_id: actorId,
        action: "CUSTOM_ROLE_PERMISSIONS_UPDATED",
        entity: "custom_roles",
        entity_id: id,
        details: { name: current.name, changedModules: MODULE_KEYS.filter((k) => !sameFlags(before[k], after[k])) },
      });
    });
    return this.findOne(organizationId, id);
  }

  /** Only a role nobody has can be deleted. */
  async remove(organizationId: string, actorId: string, id: string) {
    const current = await this.findOne(organizationId, id);
    if (current.userCount > 0) {
      throw new ConflictException(
        `${current.userCount} ${current.userCount === 1 ? "account has" : "accounts have"} this role. Give them another role first.`
      );
    }
    try {
      await this.db.transaction(async (tx) => {
        await tx.delete(custom_roles).where(and(eq(custom_roles.id, id), eq(custom_roles.organization_id, organizationId)));
        await tx.insert(audit_logs).values({
          organization_id: organizationId,
          user_id: actorId,
          action: "CUSTOM_ROLE_DELETED",
          entity: "custom_roles",
          entity_id: id,
          details: { name: current.name },
        });
      });
    } catch (err) {
      // An account was given the role in the meantime (users.custom_role_id is ON DELETE RESTRICT).
      if (pgCode(err) === "23503") throw new ConflictException("Accounts still have this role. Give them another role first.");
      throw err;
    }
    return { message: `Role "${current.name}" deleted.` };
  }

  /**
   * Give an existing account another role and/or other data access (Company Admin only).
   * Nobody changes their own role, and the last active Company Admin stays.
   */
  async changeUserRole(organizationId: string, actorId: string, userId: string, dto: ChangeUserRoleDto) {
    if (userId === actorId) throw new ForbiddenException("You cannot change your own role.");
    const [target] = await this.db
      .select({
        id: users.id,
        username: users.username,
        role: users.role,
        branchId: users.branch_id,
        employeeId: users.employee_id,
      })
      .from(users)
      .where(and(eq(users.id, userId), eq(users.organization_id, organizationId)));
    if (!target) throw new NotFoundException("User not found.");

    if (dto.customRoleId) {
      await this.assertExists(organizationId, dto.customRoleId);
      if (!dto.access) throw new BadRequestException("Choose whose data this person can see.");
    }
    const employeeId = dto.employeeId ?? target.employeeId;
    if (dto.employeeId) {
      const [e] = await this.db
        .select({ id: employees.id })
        .from(employees)
        .where(and(eq(employees.id, dto.employeeId), eq(employees.organization_id, organizationId)));
      if (!e) throw new NotFoundException("Selected employee record does not belong to this company.");
    }

    const builtIn = dto.customRoleId ? null : dto.role;
    const requested =
      builtIn === Role.COMPANY_ADMIN
        ? { kind: "ALL" as const, ids: [] }
        : (dto.access ?? this.userAccess.defaultFor(builtIn ?? Role.EMPLOYEE, dto.branchId ?? target.branchId));
    // Only the Company Admin calls this, so any access in the company may be given.
    const access = await this.userAccess.check(organizationId, FULL_SCOPE, requested, employeeId);
    const role = builtIn ?? roleForAccessKind(access.kind);

    const branchId = dto.branchId ?? (access.kind === "BRANCHES" ? access.ids[0] : target.branchId);
    if (role === Role.BRANCH_ADMIN) {
      if (!branchId) throw new BadRequestException("A Branch Admin needs a home branch. Choose the branch.");
      const [b] = await this.db
        .select({ id: branches.id })
        .from(branches)
        .where(and(eq(branches.id, branchId), eq(branches.organization_id, organizationId)));
      if (!b) throw new NotFoundException("Selected branch does not belong to this company.");
    }
    if (role === Role.EMPLOYEE && !employeeId) {
      throw new BadRequestException("This role sees only the person's own records. Link an employee record.");
    }
    await this.db.transaction(async (tx) => {
      if (target.role === Role.COMPANY_ADMIN && role !== Role.COMPANY_ADMIN) {
        await assertAnotherCompanyAdmin(tx, organizationId, { userId });
      }
      await tx
        .update(users)
        .set({
          role,
          custom_role_id: dto.customRoleId ?? null,
          branch_id: role === Role.BRANCH_ADMIN ? branchId : target.branchId,
          employee_id: employeeId,
          updated_at: new Date(),
        })
        .where(and(eq(users.id, userId), eq(users.organization_id, organizationId)));
      await this.userAccess.save(tx, organizationId, userId, access);
      await tx.insert(audit_logs).values({
        organization_id: organizationId,
        user_id: actorId,
        action: "USER_ROLE_CHANGED",
        entity: "users",
        entity_id: userId,
        details: {
          username: target.username,
          from: target.role,
          to: role,
          customRoleId: dto.customRoleId ?? null,
          access: { kind: access.kind, ids: access.ids },
        },
      });
    });
    return { message: `Role of "${target.username}" changed.` };
  }
}
