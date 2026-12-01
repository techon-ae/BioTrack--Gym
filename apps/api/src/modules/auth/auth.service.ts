import { ForbiddenException,
  Injectable,
  UnauthorizedException,
  Logger,
} from "@nestjs/common";
import { MOBILE_APP_OFF_MESSAGE } from "../../common/utils/mobile-app";
import { randomUUID } from "crypto";
import { JwtService } from "@nestjs/jwt";
import {
  users,
  organizations,
  sessions,
  audit_logs,
  rolePermissions,
  custom_roles,
  employees,
  eq,
  and,
  sql,
  type User,
  type Organization,
} from "@biometric/db";
import {
  Role,
  type RolePermissionsConfig,
  type CompanyChoice,
  employmentEnded,
} from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { hashToken } from "../../common/utils/extract-token";
import { resolveCustomRoleModules, resolveRoleModules } from "../../common/permissions/role-permissions.mapper";
import { resolveScope } from "../../common/scope/resolve-scope";
import { LoginDto, UserResponseDto } from "./dto";
import { SignInService } from "./sign-in.service";
import { TwoStepService } from "./two-step.service";
import type { TwoStepLoginDto } from "./dto/two-step.dto";
import { countFailedAttempt } from "./failed-attempts";

/** Marks the short ticket between the password and the code, so it can never be taken for anything else. */
const TWO_STEP_PURPOSE = "two-step";

export interface AuthResult {
  accessToken: string;
  user: UserResponseDto;
  rememberMe: boolean;
}

/** Where a sign-in comes from. `mobile`: the phone app. */
export interface SignInClient {
  ip?: string;
  userAgent?: string;
  mobile?: boolean;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly jwtService: JwtService,
    private readonly signIn: SignInService,
    private readonly twoStep: TwoStepService,
  ) {}

  /**
   * Signs in with a username or email. When they fit accounts in several companies the list comes back,
   * and the person signs in again with the chosen company.
   */
  async login(
    dto: LoginDto,
    meta?: SignInClient,
  ): Promise<AuthResult | { companies: CompanyChoice[] } | { twoStep: { ticket: string } }> {
    const found = await this.signIn.resolve(dto.identifier.toLowerCase().trim(), dto.password, dto.companyId);
    if ("companies" in found) return found;
    const { user, org } = found.account;
    // The password is right, but nothing opens until the code is: the ticket only says who passed step one.
    if (user.totp_enabled_at) {
      return { twoStep: { ticket: this.jwtService.sign({ sub: user.id, purpose: TWO_STEP_PURPOSE }, { expiresIn: "5m" }) } };
    }
    return this.openSession(user, org, dto, meta);
  }

  /** Step two: the code from the authenticator app (or a recovery code) opens the session. */
  async completeTwoStep(dto: TwoStepLoginDto, meta?: SignInClient): Promise<AuthResult> {
    let userId: string | null = null;
    try {
      const payload = this.jwtService.verify<{ sub?: string; purpose?: string }>(dto.ticket);
      if (payload.purpose === TWO_STEP_PURPOSE) userId = payload.sub ?? null;
    } catch {
      userId = null;
    }
    const again = () => new UnauthorizedException("That took too long. Sign in with your password again.");
    if (!userId) throw again();
    const [account] = await this.databaseService.db
      .select({ user: users, org: organizations, employment: employees.status, endDate: employees.end_date })
      .from(users)
      .innerJoin(organizations, eq(users.organization_id, organizations.id))
      .leftJoin(employees, eq(users.employee_id, employees.id))
      .where(eq(users.id, userId));
    if (!account) throw again();
    const { user, org } = account;
    if (user.locked_until && user.locked_until > new Date()) {
      throw new UnauthorizedException("Too many wrong tries. The account is locked for 15 minutes.");
    }
    // Things may have changed since the password step.
    if (
      !user.is_active ||
      org.status === "SUSPENDED" ||
      org.status === "CANCELLED" ||
      employmentEnded(account.employment, account.endDate, org.default_timezone)
    ) {
      throw again();
    }
    if (!(await this.twoStep.accept(user, dto.code))) {
      await countFailedAttempt(this.databaseService.db, [user.id]);
      throw new UnauthorizedException("That code is not right. After 5 wrong tries the account is locked for 15 minutes.");
    }
    return this.openSession(user, org, dto, meta);
  }

  /** Records the sign-in and returns the session token of an account whose password was just checked. */
  private async openSession(
    foundUser: User,
    org: Organization,
    dto: Pick<LoginDto, "rememberMe">,
    meta?: SignInClient,
  ): Promise<AuthResult> {
    const orgId = org.id;
    // Checked only after the password, and before a session exists.
    if (meta?.mobile && !org.mobile_app_enabled) throw new ForbiddenException(MOBILE_APP_OFF_MESSAGE);

    // 4. Success: Reset lockout and update login timestamp
    await this.databaseService.db
      .update(users)
      .set({
        failed_login_count: 0,
        locked_until: null,
        last_login_at: new Date(),
      })
      .where(eq(users.id, foundUser.id));

    // 5. Generate Token and Record Session
    const permissions = await this.getEffectivePermissions(orgId, foundUser.role as Role, foundUser.custom_role_id);
    const user = this.toUserResponse(foundUser, permissions);
    user.mobileApp = org.mobile_app_enabled;
    if (foundUser.custom_role_id) {
      const [customRole] = await this.databaseService.db
        .select({ name: custom_roles.name })
        .from(custom_roles)
        .where(eq(custom_roles.id, foundUser.custom_role_id))
        .limit(1);
      user.customRoleName = customRole?.name ?? null;
    }
    user.scope = await resolveScope(this.databaseService.db, {
      id: foundUser.id,
      organizationId: orgId,
      role: foundUser.role,
      branchId: foundUser.branch_id,
      employeeId: foundUser.employee_id,
      accessScope: foundUser.access_scope,
    });
    const rememberMe = Boolean(dto.rememberMe);
    const sessionDurationDays = rememberMe ? 30 : 7;
    const expiresAt = new Date(Date.now() + sessionDurationDays * 24 * 60 * 60 * 1000);

    const accessToken = this.generateToken(user, rememberMe);
    const tokenHash = hashToken(accessToken);

    // Persist Session
    await this.databaseService.db.insert(sessions).values({
      organization_id: orgId,
      user_id: foundUser.id,
      token_hash: tokenHash,
      remember_me: rememberMe,
      expires_at: expiresAt,
      ip_address: meta?.ip,
      user_agent: meta?.userAgent ? meta.userAgent.slice(0, 255) : undefined,
    });

    // Record Audit Log
    await this.databaseService.db.insert(audit_logs).values({
      organization_id: orgId,
      user_id: foundUser.id,
      action: "LOGIN",
      entity: "users",
      entity_id: foundUser.id,
      ip_address: meta?.ip,
      details: {
        username: foundUser.username,
        role: foundUser.role,
        rememberMe,
      },
    });

    return { accessToken, user, rememberMe };
  }

  /** Revoke the session behind a token so it stops working immediately (logout). */
  async revokeSession(token: string): Promise<void> {
    await this.databaseService.db
      .update(sessions)
      .set({ revoked_at: new Date() })
      .where(eq(sessions.token_hash, hashToken(token)));
  }

  /**
   * Calculate effective per-module permissions, with the saved database row applied.
   * A user with a custom role gets that role's permissions instead of their base role's.
   */
  public async getEffectivePermissions(
    organizationId: string,
    role: Role | string,
    customRoleId?: string | null
  ): Promise<RolePermissionsConfig> {
    const roleKey = role as Role;
    if (customRoleId) {
      const [customRole] = await this.databaseService.db
        .select({ permissions: custom_roles.permissions })
        .from(custom_roles)
        .where(and(eq(custom_roles.id, customRoleId), eq(custom_roles.organization_id, organizationId)))
        .limit(1);
      if (customRole) {
        return { role: roleKey, modules: resolveCustomRoleModules(customRole.permissions) };
      }
    }
    if (roleKey === Role.COMPANY_ADMIN) {
      return { role: roleKey, modules: resolveRoleModules(roleKey) };
    }

    const [custom] = await this.databaseService.db
      .select()
      .from(rolePermissions)
      .where(
        and(
          eq(rolePermissions.organization_id, organizationId),
          eq(rolePermissions.role, roleKey)
        )
      )
      .limit(1);

    return { role: roleKey, modules: resolveRoleModules(roleKey, custom) };
  }

  /** The signed-in person's own display choices. */
  async updatePreferences(userId: string, timeFormat: "12h" | "24h") {
    await this.databaseService.db.update(users).set({ time_format: timeFormat, updated_at: new Date() }).where(eq(users.id, userId));
    return { timeFormat };
  }

  /** Strip sensitive fields from a database User row */
  private toUserResponse(row: User, permissions?: RolePermissionsConfig): UserResponseDto {
    return {
      id: row.id,
      username: row.username,
      email: row.email,
      organizationId: row.organization_id,
      role: row.role,
      branchId: row.branch_id || null,
      employeeId: row.employee_id || null,
      customRoleId: row.custom_role_id || null,
      timeFormat: row.time_format,
      permissions,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  private generateToken(user: UserResponseDto, rememberMe: boolean): string {
    const payload = {
      sub: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      organizationId: user.organizationId,
    };
    return this.jwtService.sign(payload, {
      expiresIn: rememberMe ? "30d" : "7d",
      // Unique per login: two logins in the same second must not produce the same token (sessions.token_hash is unique).
      jwtid: randomUUID(),
    });
  }
}
