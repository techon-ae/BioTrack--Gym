import { Injectable, UnauthorizedException } from "@nestjs/common";
import { PassportStrategy } from "@nestjs/passport";
import { Strategy } from "passport-jwt";
import { ConfigService } from "@nestjs/config";
import { Request } from "express";
import { superAdmins, eq } from "@biometric/db";
import { DatabaseService } from "../../../database/database.service";
import { getJwtSecret } from "../../../common/config/jwt-secret";

export interface SuperAdminJwtPayload {
  sub: string;
  email: string;
  isSuperAdmin: boolean;
  version?: number;
  iat?: number;
  exp?: number;
}

@Injectable()
export class SuperAdminJwtStrategy extends PassportStrategy(Strategy, "super-admin-jwt") {
  constructor(
    private readonly databaseService: DatabaseService,
    configService: ConfigService,
  ) {
    super({
      jwtFromRequest: (req: Request) => {
        let token: string | null = null;
        if (req && req.cookies) {
          token = req.cookies["super_admin_token"] || null;
        }
        if (!token) {
          const authHeader = req?.headers?.authorization;
          if (authHeader && authHeader.startsWith("Bearer ")) {
            token = authHeader.substring(7);
          }
        }
        return token;
      },
      ignoreExpiration: false,
      secretOrKey: getJwtSecret(configService),
    });
  }

  async validate(payload: SuperAdminJwtPayload) {
    if (!payload.isSuperAdmin) {
      throw new UnauthorizedException("Access denied: Super Admin privileges required");
    }

    const [admin] = await this.databaseService.db
      .select({
        id: superAdmins.id,
        name: superAdmins.name,
        email: superAdmins.email,
        isActive: superAdmins.is_active,
        lastLoginAt: superAdmins.last_login_at,
        tokenVersion: superAdmins.token_version,
      })
      .from(superAdmins)
      .where(eq(superAdmins.id, payload.sub))
      .limit(1);

    if (!admin || !admin.isActive) {
      throw new UnauthorizedException("Super Admin account invalid or deactivated");
    }

    const { tokenVersion, ...signedIn } = admin;
    if ((payload.version ?? 0) !== tokenVersion) {
      throw new UnauthorizedException("You signed out. Please sign in again.");
    }
    return signedIn;
  }
}
