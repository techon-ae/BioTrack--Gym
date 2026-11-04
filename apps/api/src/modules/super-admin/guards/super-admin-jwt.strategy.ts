import { Injectable, UnauthorizedException } from "@nestjs/common";
import { PassportStrategy } from "@nestjs/passport";
import { ExtractJwt, Strategy } from "passport-jwt";
import { ConfigService } from "@nestjs/config";
import { Request } from "express";
import { superAdmins, eq } from "@biometric/db";
import { DatabaseService } from "../../../database/database.service";

export interface SuperAdminJwtPayload {
  sub: string;
  email: string;
  isSuperAdmin: boolean;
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
      secretOrKey: configService.get<string>(
        "JWT_SECRET",
        "biometric-mphasis-super-secret-jwt-key-dev",
      ),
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
      })
      .from(superAdmins)
      .where(eq(superAdmins.id, payload.sub))
      .limit(1);

    if (!admin || !admin.isActive) {
      throw new UnauthorizedException("Super Admin account invalid or deactivated");
    }

    return admin;
  }
}
