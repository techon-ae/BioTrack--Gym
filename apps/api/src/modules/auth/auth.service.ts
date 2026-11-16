import {
  Injectable,
  UnauthorizedException,
  Logger,
} from "@nestjs/common";
import { randomUUID } from "crypto";
import { JwtService } from "@nestjs/jwt";
import * as bcrypt from "bcryptjs";
import {
  users,
  organizations,
  sessions,
  audit_logs,
  rolePermissions,
  custom_roles,
  eq,
  and,
  or,
  sql,
  type User,
} from "@biometric/db";
import {
  Role,
  type RolePermissionsConfig,
} from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { hashToken } from "../../common/utils/extract-token";
import { resolveCustomRoleModules, resolveRoleModules } from "../../common/permissions/role-permissions.mapper";
import { resolveScope } from "../../common/scope/resolve-scope";
import { LoginDto, UserResponseDto } from "./dto";

export interface AuthResult {
  accessToken: string;
  user: UserResponseDto;
  rememberMe: boolean;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly jwtService: JwtService,
  ) {}

  async login(
    dto: LoginDto,
    meta?: { ip?: string; userAgent?: string },
  ): Promise<AuthResult> {
    const identifier = dto.identifier.toLowerCase().trim();

    // 1. Resolve Company / Corporate ID (required: never guess a tenant)
    const corporateId = dto.corporateId.toLowerCase().trim();
    const [org] = await this.databaseService.db
      .select()
      .from(organizations)
      .where(eq(organizations.slug, corporateId))
      .limit(1);

    if (!org) {
      throw new UnauthorizedException(`Corporate ID '${corporateId}' not found`);
    }

    if (org.status === "SUSPENDED") {
      throw new UnauthorizedException(
        "Your organization account is suspended. Please contact your billing administrator.",
      );
    }

    if (org.status === "CANCELLED") {
      throw new UnauthorizedException("This organization account has been closed.");
    }

    const orgId = org.id;
    const orgSlug = org.slug;

    // 2. Find User within this specific organization
    const [foundUser] = await this.databaseService.db
      .select()
      .from(users)
      .where(
        and(
          eq(users.organization_id, orgId),
          or(eq(users.username, identifier), eq(users.email, identifier)),
        ),
      )
      .limit(1);

    if (!foundUser) {
      throw new UnauthorizedException("Invalid username, email, or password");
    }

    if (!foundUser.is_active) {
      throw new UnauthorizedException("Account is disabled. Please contact your HR department.");
    }

    if (foundUser.locked_until && new Date(foundUser.locked_until) > new Date()) {
      throw new UnauthorizedException("Account is temporarily locked due to too many failed attempts. Try again in 15 minutes.");
    }

    // 3. Compare passwords against password_hash
    const isMatch = await bcrypt.compare(dto.password, foundUser.password_hash);
    if (!isMatch) {
      // Counted in the database in one statement: attempts sent at the same moment must each
      // count, or a burst of parallel guesses would never reach the lock (both sides of SET read
      // the old row, so the lock decision matches the new count).
      await this.databaseService.db
        .update(users)
        .set({
          failed_login_count: sql`coalesce(${users.failed_login_count}, 0) + 1`,
          locked_until: sql`case when coalesce(${users.failed_login_count}, 0) + 1 >= 5 then now() + interval '15 minutes' else null end`,
        })
        .where(eq(users.id, foundUser.id));

      throw new UnauthorizedException("Invalid username, email, or password");
    }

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

    const accessToken = this.generateToken(user, orgSlug, rememberMe);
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

  private generateToken(user: UserResponseDto, corporateId: string, rememberMe: boolean): string {
    const payload = {
      sub: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      organizationId: user.organizationId,
      corporateId,
    };
    return this.jwtService.sign(payload, {
      expiresIn: rememberMe ? "30d" : "7d",
      // Unique per login: two logins in the same second must not produce the same token (sessions.token_hash is unique).
      jwtid: randomUUID(),
    });
  }
}
