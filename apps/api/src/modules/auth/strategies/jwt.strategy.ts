import { Injectable, UnauthorizedException } from "@nestjs/common";
import { PassportStrategy } from "@nestjs/passport";
import { Strategy } from "passport-jwt";
import { ConfigService } from "@nestjs/config";
import type { Request } from "express";
import { users, organizations, sessions, custom_roles, employees, eq, and } from "@biometric/db";
import type { Role } from "@biometric/shared";
import { resolveCustomRoleModules } from "../../../common/permissions/role-permissions.mapper";
import { resolveScope } from "../../../common/scope/resolve-scope";
import { DatabaseService } from "../../../database/database.service";
import { getJwtSecret } from "../../../common/config/jwt-secret";
import { extractToken, hashToken } from "../../../common/utils/extract-token";
import { MOBILE_APP_OFF_MESSAGE, isMobileClient } from "../../../common/utils/mobile-app";
import { employmentEnded } from "@biometric/shared";
import { EMPLOYMENT_ENDED_MESSAGE } from "../../../common/utils/employment";
import { AuthService } from "../auth.service";
import { UserResponseDto } from "../dto";

export interface JwtPayload {
  sub: string;
  email?: string | null;
  username: string;
  role: string;
  organizationId?: string;
  iat?: number;
  exp?: number;
}

const ACCESS_COOKIE = "access_token";

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, "jwt") {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly authService: AuthService,
    configService: ConfigService,
  ) {
    super({
      jwtFromRequest: (req: Request) => extractToken(req, ACCESS_COOKIE),
      ignoreExpiration: false,
      secretOrKey: getJwtSecret(configService),
      passReqToCallback: true,
    });
  }

  /**
   * A valid signature is not enough: the account must still be active, its
   * organization not suspended/cancelled, the employment not over, and the session not
   * revoked. One joined query covers all the checks.
   */
  async validate(req: Request, payload: JwtPayload): Promise<UserResponseDto> {
    const token = extractToken(req, ACCESS_COOKIE);
    if (!token) throw new UnauthorizedException("Missing session token");

    const [row] = await this.databaseService.db
      .select({
        id: users.id,
        username: users.username,
        email: users.email,
        organizationId: users.organization_id,
        role: users.role,
        branchId: users.branch_id,
        employeeId: users.employee_id,
        customRoleId: users.custom_role_id,
        customRoleName: custom_roles.name,
        customRolePermissions: custom_roles.permissions,
        accessScope: users.access_scope,
        timeFormat: users.time_format,
        createdAt: users.created_at,
        updatedAt: users.updated_at,
        isActive: users.is_active,
        orgStatus: organizations.status,
        orgTimeZone: organizations.default_timezone,
        mobileApp: organizations.mobile_app_enabled,
        employment: employees.status,
        employmentEndDate: employees.end_date,
        sessionExpiresAt: sessions.expires_at,
        sessionRevokedAt: sessions.revoked_at,
      })
      .from(users)
      .leftJoin(organizations, eq(users.organization_id, organizations.id))
      .leftJoin(custom_roles, eq(users.custom_role_id, custom_roles.id))
      .leftJoin(employees, eq(users.employee_id, employees.id))
      .leftJoin(
        sessions,
        and(eq(sessions.user_id, users.id), eq(sessions.token_hash, hashToken(token))),
      )
      .where(eq(users.id, payload.sub))
      .limit(1);

    if (!row) {
      throw new UnauthorizedException("User session is invalid or user no longer exists");
    }
    if (!row.isActive) {
      throw new UnauthorizedException("Account is disabled. Please contact your administrator.");
    }
    if (row.orgStatus === "SUSPENDED" || row.orgStatus === "CANCELLED") {
      throw new UnauthorizedException("Your organization account is not active.");
    }
    // The app may be switched off while someone is signed in on a phone.
    if (isMobileClient(req) && !row.mobileApp) {
      throw new UnauthorizedException(MOBILE_APP_OFF_MESSAGE);
    }
    if (employmentEnded(row.employment, row.employmentEndDate, row.orgTimeZone)) {
      throw new UnauthorizedException(EMPLOYMENT_ENDED_MESSAGE);
    }
    if (
      !row.sessionExpiresAt ||
      row.sessionRevokedAt ||
      row.sessionExpiresAt.getTime() <= Date.now()
    ) {
      throw new UnauthorizedException("Session expired or revoked. Please sign in again.");
    }

    const {
      isActive: _isActive,
      orgStatus: _orgStatus,
      orgTimeZone: _orgTimeZone,
      employment: _employment,
      employmentEndDate: _employmentEndDate,
      sessionExpiresAt: _expiresAt,
      sessionRevokedAt: _revokedAt,
      customRolePermissions,
      accessScope,
      mobileApp,
      ...user
    } = row;

    // A custom role's permissions come straight from the join above; others need their role row.
    const permissions = user.customRoleId
      ? { role: user.role as Role, modules: resolveCustomRoleModules(customRolePermissions) }
      : user.organizationId
        ? await this.authService.getEffectivePermissions(user.organizationId, user.role)
        : undefined;

    // Whose data this person sees, used by every module's filters (common/scope).
    const scope = user.organizationId
      ? await resolveScope(this.databaseService.db, {
          id: user.id,
          organizationId: user.organizationId,
          role: user.role,
          branchId: user.branchId,
          employeeId: user.employeeId,
          accessScope,
        })
      : undefined;

    return {
      ...user,
      mobileApp: Boolean(mobileApp),
      permissions,
      scope,
    };
  }
}
