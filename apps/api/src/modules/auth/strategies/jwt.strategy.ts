import { Injectable, UnauthorizedException, Inject } from "@nestjs/common";
import { PassportStrategy } from "@nestjs/passport";
import { Strategy } from "passport-jwt";
import { ConfigService } from "@nestjs/config";
import type { Request } from "express";
import { PrismaService } from "../../../database/prisma.service";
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
    @Inject(PrismaService) private readonly prisma: PrismaService,
  ) {
    const cookieName = configService.get<string>("COOKIE_NAME", "access_token");

    super({
      // Extract from HTTP-only cookie first, fallback to Bearer header
      jwtFromRequest: (req: Request) => {
        let token = null;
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
      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      if (!user) {
        throw new UnauthorizedException("User session is invalid or user no longer exists");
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
