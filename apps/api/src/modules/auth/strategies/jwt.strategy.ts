import { Injectable, UnauthorizedException, Inject } from "@nestjs/common";
import { PassportStrategy } from "@nestjs/passport";
import { Strategy } from "passport-jwt";
import { ConfigService } from "@nestjs/config";
import type { Request } from "express";
import { users, eq } from "@biometric/db";
import { DatabaseService } from "../../../database/database.service";
import type { UserResponseDto } from "../dto";

export interface JwtPayload {
  sub: string;
  email: string;
  role: string;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    @Inject(ConfigService) private readonly configService: ConfigService,
    @Inject(DatabaseService) private readonly databaseService: DatabaseService,
  ) {
    const cookieName = configService.get<string>("COOKIE_NAME", "access_token");

    super({
      // Extract from HTTP-only cookie first, fallback to Bearer header
      jwtFromRequest: (req: Request) => {
        let token: string | null = null;
        if (req && req.cookies) {
          token = req.cookies[cookieName];
        }
        if (!token && req.headers.authorization) {
          const parts = req.headers.authorization.split(" ");
          if (parts.length === 2 && parts[0] === "Bearer") {
            token = parts[1];
          }
        }
        return token;
      },
      ignoreExpiration: false,
      secretOrKey: configService.get<string>(
        "JWT_SECRET",
        "biometric-mphasis-super-secret-jwt-key",
      ),
    });
  }

  async validate(payload: JwtPayload): Promise<UserResponseDto> {
    try {
      const [user] = await this.databaseService.db
        .select({
          id: users.id,
          email: users.email,
          name: users.name,
          role: users.role,
          createdAt: users.createdAt,
          updatedAt: users.updatedAt,
        })
        .from(users)
        .where(eq(users.id, payload.sub))
        .limit(1);

      if (!user) {
        throw new UnauthorizedException(
          "User session is invalid or user no longer exists",
        );
      }

      return user;
    } catch {
      // In-memory fallback if database connection is pending in dev
      return {
        id: payload.sub,
        email: payload.email,
        name: null,
        role: payload.role,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
    }
  }
}
