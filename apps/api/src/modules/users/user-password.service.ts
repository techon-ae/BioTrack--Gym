import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { audit_logs, employees, user_access_items, users, and, eq } from "@biometric/db";
import { Role, type ResolvedScope, type RolePermissionsConfig } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { assertPasswordAllowed } from "../../common/utils/password-policy";
import { AuthService } from "../auth/auth.service";
import { PasswordService } from "../auth/password.service";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { UserAccessService } from "./user-access.service";
import { userWhere } from "./user-visibility";

/**
 * An administrator sets a new password for someone else. Setting a password is taking over the account,
 * so nobody may do it to an account that can do or see more than they can themselves.
 */
@Injectable()
export class UserPasswordService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly passwords: PasswordService,
    private readonly auth: AuthService,
    private readonly userAccess: UserAccessService
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  async reset(organizationId: string, actor: UserResponseDto, scope: ResolvedScope, targetId: string, password: string) {
    if (targetId === actor.id) throw new BadRequestException("To change your own password, use Change password in your menu.");

    const [target] = await this.db
      .select({
        id: users.id,
        username: users.username,
        role: users.role,
        customRoleId: users.custom_role_id,
        accessScope: users.access_scope,
        branchId: users.branch_id,
        employeeId: users.employee_id,
      })
      .from(users)
      .leftJoin(employees, eq(users.employee_id, employees.id))
      .where(and(eq(users.id, targetId), eq(users.organization_id, organizationId), userWhere(scope)))
      .limit(1);
    if (!target) throw new NotFoundException("User account not found.");

    if (actor.role !== Role.COMPANY_ADMIN) await this.assertNotAbove(organizationId, actor, scope, target);
    await assertPasswordAllowed(this.db, organizationId, password, target.username);

    await this.db.transaction(async (tx) => {
      await this.passwords.apply(tx, target.id, password);
      await tx.insert(audit_logs).values({
        organization_id: organizationId,
        user_id: actor.id,
        action: "USER_PASSWORD_RESET",
        entity: "users",
        entity_id: target.id,
        details: { username: target.username, role: target.role },
      });
    });
    return { message: `Password set for "${target.username}". They were signed out everywhere.` };
  }

  /** Throws unless the target's rights and data access both fit inside the actor's. */
  private async assertNotAbove(
    organizationId: string,
    actor: UserResponseDto,
    scope: ResolvedScope,
    target: { id: string; role: Role | string; customRoleId: string | null; accessScope: UserAccessKind; branchId: string | null; employeeId: string | null }
  ) {
    const refuse = () => new ForbiddenException("Only a Company Administrator can reset the password of this account.");
    if (target.role === Role.COMPANY_ADMIN) throw refuse();
    if (scope.kind !== "ALL" && target.role === Role.BRANCH_ADMIN) throw refuse();

    const theirs: RolePermissionsConfig = await this.auth.getEffectivePermissions(organizationId, target.role, target.customRoleId);
    const mine = actor.permissions?.modules as Record<string, Record<string, boolean>> | undefined;
    for (const [module, actions] of Object.entries(theirs.modules as Record<string, Record<string, boolean>>)) {
      for (const [action, allowed] of Object.entries(actions)) {
        if (allowed && !mine?.[module]?.[action]) throw refuse();
      }
    }

    if (scope.kind === "ALL") return;
    const items = await this.db
      .select({
        branchId: user_access_items.branch_id,
        departmentId: user_access_items.department_id,
        groupId: user_access_items.employee_group_id,
      })
      .from(user_access_items)
      .where(and(eq(user_access_items.user_id, target.id), eq(user_access_items.organization_id, organizationId)));
    const requested = target.accessScope
      ? { kind: target.accessScope, ids: items.map((i) => (i.branchId ?? i.departmentId ?? i.groupId)!) }
      : this.userAccess.defaultFor(target.role, target.branchId);
    try {
      await this.userAccess.check(organizationId, scope, requested, target.employeeId);
    } catch {
      throw refuse();
    }
  }
}

type UserAccessKind = (typeof users.$inferSelect)["access_scope"];
