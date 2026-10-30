import {
  Injectable,
  ConflictException,
  UnauthorizedException,
  Logger,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import * as bcrypt from "bcryptjs";
import { PrismaService } from "../../prisma/prisma.service";
import { LoginDto } from "./dto/login.dto";
import { RegisterDto } from "./dto/register.dto";
import type { AuthResponse, AuthUser } from "@biometric/shared";

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  // In-memory fallback map for dev when DB is not running
  private readonly memoryUsers = new Map<string, any>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async register(dto: RegisterDto): Promise<AuthResponse> {
    const email = dto.email.toLowerCase().trim();

    // Check if user already exists
    let existingUser: any = null;
    try {
      existingUser = await this.prisma.user.findUnique({
        where: { email },
      });
    } catch {
      existingUser = this.memoryUsers.get(email);
    }

    if (existingUser) {
      throw new ConflictException("A user with this email already exists");
    }

    const hashedPassword = await bcrypt.hash(dto.password, 10);
    let createdUser: any = null;

    try {
      createdUser = await this.prisma.user.create({
        data: {
          name: dto.name.trim(),
          email,
          password: hashedPassword,
          role: dto.role || "EMPLOYEE",
        },
      });
    } catch (dbErr) {
      this.logger.warn(`Prisma write failed (${(dbErr as Error).message}), storing in-memory fallback`);
      createdUser = {
        id: "mem_" + Math.random().toString(36).substring(2, 9),
        name: dto.name.trim(),
        email,
        password: hashedPassword,
        role: dto.role || "EMPLOYEE",
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      this.memoryUsers.set(email, createdUser);
    }

    const authUser: AuthUser = {
      id: createdUser.id,
      email: createdUser.email,
      name: createdUser.name,
      role: createdUser.role,
      createdAt: createdUser.createdAt,
      updatedAt: createdUser.updatedAt,
    };

    const accessToken = this.generateToken(authUser);

    return {
      accessToken,
      user: authUser,
    };
  }

  async login(dto: LoginDto): Promise<AuthResponse> {
    const email = dto.email.toLowerCase().trim();

    let user: any = null;
    try {
      user = await this.prisma.user.findUnique({
        where: { email },
      });
    } catch {
      user = this.memoryUsers.get(email);
    }

    if (!user) {
      user = this.memoryUsers.get(email);
    }

    if (!user) {
      throw new UnauthorizedException("Invalid email or password");
    }

    const isMatch = await bcrypt.compare(dto.password, user.password);
    if (!isMatch) {
      throw new UnauthorizedException("Invalid email or password");
    }

    const authUser: AuthUser = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };

    const accessToken = this.generateToken(authUser);

    return {
      accessToken,
      user: authUser,
    };
  }

  private generateToken(user: AuthUser): string {
    const payload = {
      sub: user.id,
      email: user.email,
      role: user.role,
    };
    return this.jwtService.sign(payload);
  }
}
