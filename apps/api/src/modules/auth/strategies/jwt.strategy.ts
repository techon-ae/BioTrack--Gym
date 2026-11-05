import { Injectable, UnauthorizedException } from "@nestjs/common";
import { PassportStrategy } from "@nestjs/passport";
import { ExtractJwt, Strategy } from "passport-jwt";
import { ConfigService } from "@nestjs/config";
import { Request } from "express";
import { users, eq } from "@biometric/db";
import { DatabaseService } from "../../../database/database.service";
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

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, "jwt") {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly authService: AuthService,
    configService: ConfigService,
  ) {
    super({
      jwtFromRequest: (req: Request) => {
        let token: string | null = null;
        if (req && req.cookies) {
          token = req.cookies["access_token"] || null;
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

  async validate(payload: JwtPayload): Promise<UserResponseDto> {
    const [user] = await this.databaseService.db
      .select({
        id: users.id,
        username: users.username,
        email: users.email,
        organizationId: users.organization_id,
        role: users.role,
        branchId: users.branch_id,
        employeeId: users.employee_id,
        createdAt: users.created_at,
        updatedAt: users.updated_at,
      })
      .from(users)
      .where(eq(users.id, payload.sub))
      .limit(1);

    if (!user) {
      throw new UnauthorizedException(
        "User session is invalid or user no longer exists",
      );
    }

    const permissions = user.organizationId
      ? await this.authService.getEffectivePermissions(user.organizationId, user.role)
      : undefined;

    return {
      ...user,
      permissions,
    };
  }
}
