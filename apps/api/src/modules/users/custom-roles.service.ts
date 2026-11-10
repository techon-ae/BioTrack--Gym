import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  audit_logs,
  branches,
  custom_roles,
  employees,
  rolePermissions,
  users,
  and,
  asc,
  eq,
  sql,
} from "@biometric/db";
import {
  MODULE_KEYS,
  Role,
  normalizeModulePermissions,
  type ActionFlags,
  type CustomRoleItem,
  type ModuleKey,
} from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { resolveCustomRoleModules, resolveRoleModules } from "../../common/permissions/role-permissions.mapper";
import type { ChangeUserRoleDto, CreateCustomRoleDto, UpdateCustomRoleDto } from "./dto/custom-role.dto";
import type { UpdateRolePermissionsDto } from "./dto/role-permissions.dto";

const sameFlags = (a: ActionFlags, b: ActionFlags) =>
  a.create === b.create && a.read === b.read && a.update === b.update && a.delete === b.delete;

/** Postgres error code, also when the driver wraps the error in `cause`. */
const pgCode = (err: unknown) => {
  const e = err as { code?: string; cause?: { code?: string } };
  return e.code ?? e.cause?.code;
};

/**
 * Roles a company adds itself. Each has a base (its reach: whole company, one branch,
 * own department, only themselves) that never changes, and its own permissions.
 * Only the Company Admin manages them (checked in the controller).
 */
@Injectable()
export class CustomRolesService {
  constructor(private readonly databaseService: DatabaseService) {}

  private get db() {
    return this.databaseService.db;
  }

  async list(organizationId: string): Promise<CustomRoleItem[]> {
    const rows = await this.db
      .select({
        id: custom_roles.id,
        name: custom_roles.name,
        description: custom_roles.description,
        baseRole: custom_roles.base_role,
        permissions: custom_roles.permissions,
        // Written out in full: inside the subquery an unqualified "id" would mean users.id.
        userCount: sql<number>`(select count(*)::int from users u where u.custom_role_id = "custom_roles"."id")`,
      })
      .from(custom_roles)
      .where(eq(custom_roles.organization_id, organizationId))
      .orderBy(asc(custom_roles.name));
    return rows.map((r) => this.toItem(r));
  }

  private toItem(r: {
    id: string;
    name: string;
    description: string | null;
    baseRole: string;
    permissions: Record<string, Record<string, boolean>>;
    userCount: number;
  }): CustomRoleItem {
    return {
      id: r.id,
      name: r.name,
      description: r.description,
      baseRole: r.baseRole as Role,
      modules: resolveCustomRoleModules(r.baseRole as Role, r.permissions),
      userCount: r.userCount,
    };
  }

  private async findOne(organizationId: string, id: string) {
    const [row] = (await this.list(organizationId)).filter((r) => r.id === id);
    if (!row) throw new NotFoundException("Role not found.");
    return row;
  }

  /** The base (reach) of a custom role in this company; 404 for another company's id. */
  async baseOf(organizationId: string, id: string): Promise<Role> {
    const [row] = await this.db
      .select({ baseRole: custom_roles.base_role })
      .from(custom_roles)
      .where(and(eq(custom_roles.id, id), eq(custom_roles.organization_id, organizationId)));
    if (!row) throw new NotFoundException("Selected role does not belong to this company.");
    return row.baseRole as Role;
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

  /** A new role starts with its base role's current permissions in this company. */
  async create(organizationId: string, actorId: string, dto: CreateCustomRoleDto): Promise<CustomRoleItem> {
    const name = dto.name.trim();
    await this.assertNameFree(organizationId, name);
    const [baseRow] = await this.db
      .select()
      .from(rolePermissions)
      .where(and(eq(rolePermissions.organization_id, organizationId), eq(rolePermissions.role, dto.baseRole)));
    const startingRights = resolveRoleModules(dto.baseRole, baseRow);

    try {
      const id = await this.db.transaction(async (tx) => {
        const [created] = await tx
          .insert(custom_roles)
          .values({
            organization_id: organizationId,
            name,
            description: dto.description?.trim() || null,
            base_role: dto.baseRole,
            permissions: startingRights,
          })
          .returning({ id: custom_roles.id });
        await tx.insert(audit_logs).values({
          organization_id: organizationId,
          user_id: actorId,
          action: "CUSTOM_ROLE_CREATED",
          entity: "custom_roles",
          entity_id: created.id,
          details: { name, baseRole: dto.baseRole },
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
          description: dto.description !== undefined ? dto.description.trim() || null : current.description,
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
   * Give an existing account another role. One branch needs a branch, only-themselves needs
   * an employee record. Nobody changes their own role, and the last active Company Admin stays.
   */
  async changeUserRole(organizationId: string, actorId: string, userId: string, dto: ChangeUserRoleDto) {
    if (userId === actorId) throw new ForbiddenException("You cannot change your own role.");
    const [target] = await this.db
      .select({
        id: users.id,
        username: users.username,
        role: users.role,
        isActive: users.is_active,
        branchId: users.branch_id,
        employeeId: users.employee_id,
      })
      .from(users)
      .where(and(eq(users.id, userId), eq(users.organization_id, organizationId)));
    if (!target) throw new NotFoundException("User not found.");

    const role = dto.customRoleId ? await this.baseOf(organizationId, dto.customRoleId) : dto.role;
    const branchId = dto.branchId ?? target.branchId;
    const employeeId = dto.employeeId ?? target.employeeId;

    if (role === Role.BRANCH_ADMIN) {
      if (!branchId) throw new BadRequestException("This role works on one branch. Choose the branch.");
      const [b] = await this.db
        .select({ id: branches.id })
        .from(branches)
        .where(and(eq(branches.id, branchId), eq(branches.organization_id, organizationId)));
      if (!b) throw new NotFoundException("Selected branch does not belong to this company.");
    }
    if (role === Role.EMPLOYEE && !employeeId) {
      throw new BadRequestException("This role sees only the person's own records. Link an employee record.");
    }
    if (employeeId && dto.employeeId) {
      const [e] = await this.db
        .select({ id: employees.id })
        .from(employees)
        .where(and(eq(employees.id, employeeId), eq(employees.organization_id, organizationId)));
      if (!e) throw new NotFoundException("Selected employee record does not belong to this company.");
    }
    if (target.role === Role.COMPANY_ADMIN && role !== Role.COMPANY_ADMIN) {
      const [{ n }] = await this.db
        .select({ n: sql<number>`count(*)::int` })
        .from(users)
        .where(and(eq(users.organization_id, organizationId), eq(users.role, Role.COMPANY_ADMIN), eq(users.is_active, true)));
      if (n <= 1) throw new ConflictException("This is the last active Company Admin. Make someone else Company Admin first.");
    }

    await this.db.transaction(async (tx) => {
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
      await tx.insert(audit_logs).values({
        organization_id: organizationId,
        user_id: actorId,
        action: "USER_ROLE_CHANGED",
        entity: "users",
        entity_id: userId,
        details: { username: target.username, from: target.role, to: role, customRoleId: dto.customRoleId ?? null },
      });
    });
    return { message: `Role of "${target.username}" changed.` };
  }
}
