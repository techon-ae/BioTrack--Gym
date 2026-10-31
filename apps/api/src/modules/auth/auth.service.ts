import {
  Injectable,
  ConflictException,
  UnauthorizedException,
  Logger,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import * as bcrypt from "bcryptjs";
import { users, eq, type User, type NewUser } from "@biometric/db";
import { DatabaseService } from "../../database/database.service";
import { LoginDto, RegisterDto, UserResponseDto } from "./dto";

export interface AuthResult {
  accessToken: string;
  user: UserResponseDto;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly memoryUsers = new Map<string, User>();

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly jwtService: JwtService,
  ) {}

  async register(dto: RegisterDto): Promise<AuthResult> {
    const email = dto.email.toLowerCase().trim();

    // Check if user already exists
    let existingUser: User | undefined;
    try {
      const results = await this.databaseService.db
        .select()
        .from(users)
        .where(eq(users.email, email))
        .limit(1);
      existingUser = results[0];
    } catch {
      existingUser = this.memoryUsers.get(email);
    }

    if (existingUser) {
      throw new ConflictException("An account with this email already exists");
    }

    const hashedPassword = await bcrypt.hash(dto.password, 10);
    let createdUser: User;

    try {
      const newUser: NewUser = {
        name: dto.name.trim(),
        email,
        password: hashedPassword,
        role: dto.role || "EMPLOYEE",
      };
      const [inserted] = await this.databaseService.db
        .insert(users)
        .values(newUser)
        .returning();
      createdUser = inserted;
    } catch (dbErr) {
      this.logger.warn(
        `Database write deferred (${(dbErr as Error).message}), storing in-memory fallback`,
      );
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

    const user: UserResponseDto = {
      id: createdUser.id,
      email: createdUser.email,
      name: createdUser.name,
      role: createdUser.role,
      createdAt: createdUser.createdAt,
      updatedAt: createdUser.updatedAt,
    };

    const accessToken = this.generateToken(user);
    return { accessToken, user };
  }

  async login(dto: LoginDto): Promise<AuthResult> {
    const email = dto.email.toLowerCase().trim();

    let user: User | undefined;
    try {
      const results = await this.databaseService.db
        .select()
        .from(users)
        .where(eq(users.email, email))
        .limit(1);
      user = results[0];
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

    const userDto: UserResponseDto = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };

    const accessToken = this.generateToken(userDto);
    return { accessToken, user: userDto };
  }

  private generateToken(user: UserResponseDto): string {
    const payload = {
      sub: user.id,
      email: user.email,
      role: user.role,
    };
    return this.jwtService.sign(payload);
  }
}
