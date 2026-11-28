import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { audit_logs, employees, password_reset_tokens, users, and, eq, sql } from "@biometric/db";
import { Role, type ResolvedScope, type RolePermissionsConfig } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { assertPasswordAllowed } from "../../common/utils/password-rule";
import { clearTwoStep } from "../../common/utils/clear-two-step";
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

  /** The account, if the person can see it and (unless Company Admin) it is not above them. */
  private async findManageable(organizationId: string, actor: UserResponseDto, scope: ResolvedScope, targetId: string) {
    const [target] = await this.db
      .select({
        id: users.id,
        username: users.username,
        email: users.email,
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
    return target;
  }

  /** Changes the email an account signs in with. Reset links go there, so the same limits as a password reset. */
  async setEmail(organizationId: string, actor: UserResponseDto, scope: ResolvedScope, targetId: string, input: string) {
    if (targetId === actor.id && actor.role !== Role.COMPANY_ADMIN) {
      throw new ForbiddenException("Ask a Company Administrator to change your email.");
    }
    const target = await this.findManageable(organizationId, actor, scope, targetId);
    const email = input.trim().toLowerCase();
    const [taken] = await this.db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.organization_id, organizationId), sql`lower(${users.email}) = ${email}`, sql`${users.id} <> ${targetId}`))
      .limit(1);
    if (taken) throw new ConflictException(`Email "${email}" is already registered in this company.`);

    await this.db.transaction(async (tx) => {
      await tx.update(users).set({ email, updated_at: new Date() }).where(eq(users.id, target.id));
      // Links sent to the old address stop working.
      await tx
        .update(password_reset_tokens)
        .set({ used_at: new Date() })
        .where(and(eq(password_reset_tokens.user_id, target.id), sql`${password_reset_tokens.used_at} IS NULL`));
      await tx.insert(audit_logs).values({
        organization_id: organizationId,
        user_id: actor.id,
        action: "USER_EMAIL_CHANGED",
        entity: "users",
        entity_id: target.id,
        details: { username: email, previousEmail: target.email ?? target.username },
      });
    });
    return { message: `"${email}" is now the sign-in email of this account.` };
  }

  async reset(organizationId: string, actor: UserResponseDto, scope: ResolvedScope, targetId: string, password: string) {
    if (targetId === actor.id) throw new BadRequestException("To change your own password, use Change password on your profile page.");
    const target = await this.findManageable(organizationId, actor, scope, targetId);
    assertPasswordAllowed(password);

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
    return { message: `Password set for "${target.email ?? target.username}". They were signed out everywhere.` };
  }

  /** For someone who lost their phone and recovery codes. The same limits as a password reset. */
  async disableTwoStep(organizationId: string, actor: UserResponseDto, scope: ResolvedScope, targetId: string) {
    if (targetId === actor.id) throw new BadRequestException("Turn your own off on your profile page, with your password.");
    const target = await this.findManageable(organizationId, actor, scope, targetId);
    await this.db.transaction(async (tx) => {
      await clearTwoStep(tx, target.id);
      await tx.insert(audit_logs).values({
        organization_id: organizationId,
        user_id: actor.id,
        action: "USER_TWO_STEP_DISABLED",
        entity: "users",
        entity_id: target.id,
        details: { username: target.username, role: target.role },
      });
    });
    return { message: `Two-step sign-in is off for "${target.email ?? target.username}".` };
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

    if (!(await this.userAccess.isWithin(organizationId, scope, target))) throw refuse();
  }
}

type UserAccessKind = (typeof users.$inferSelect)["access_scope"];
