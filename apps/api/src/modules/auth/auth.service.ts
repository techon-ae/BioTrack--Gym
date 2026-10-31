import {
  Injectable,
  ConflictException,
  UnauthorizedException,
  InternalServerErrorException,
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

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly jwtService: JwtService,
  ) {}

  async register(dto: RegisterDto): Promise<AuthResult> {
    const email = dto.email.toLowerCase().trim();

    // Check if user already exists
    const existing = await this.databaseService.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (existing.length > 0) {
      throw new ConflictException("An account with this email already exists");
    }

    // Hash password and insert new user
    const hashedPassword = await bcrypt.hash(dto.password, 10);

    const newUser: NewUser = {
      name: dto.name.trim(),
      email,
      password: hashedPassword,
      role: dto.role || "EMPLOYEE",
    };

    const [createdUser] = await this.databaseService.db
      .insert(users)
      .values(newUser)
      .returning();

    if (!createdUser) {
      throw new InternalServerErrorException("Failed to create user account");
    }

    const user = this.toUserResponse(createdUser);
    const accessToken = this.generateToken(user);
    return { accessToken, user };
  }

  async login(dto: LoginDto): Promise<AuthResult> {
    const email = dto.email.toLowerCase().trim();

    // Find user by email
    const [foundUser] = await this.databaseService.db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (!foundUser) {
      throw new UnauthorizedException("Invalid email or password");
    }

    // Compare passwords
    const isMatch = await bcrypt.compare(dto.password, foundUser.password);
    if (!isMatch) {
      throw new UnauthorizedException("Invalid email or password");
    }

    const user = this.toUserResponse(foundUser);
    const accessToken = this.generateToken(user);
    return { accessToken, user };
  }

  /** Strip sensitive fields from a database User row */
  private toUserResponse(row: User): UserResponseDto {
    return {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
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
