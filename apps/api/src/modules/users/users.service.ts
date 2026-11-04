import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from "@nestjs/common";
import * as bcrypt from "bcryptjs";
import {
  users,
  branches,
  employees,
  eq,
  and,
  desc,
} from "@biometric/db";
import { Role } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { CreateUserDto } from "./dto/create-user.dto";

export interface UserListItem {
  id: string;
  username: string;
  email: string | null;
  role: Role;
  isActive: boolean;
  branchId: string | null;
  branchName: string | null;
  employeeId: string | null;
  employeeName: string | null;
  employeeCode: string | null;
  lastLoginAt: Date | null;
  createdAt: Date;
}

@Injectable()
export class UsersService {
  constructor(private readonly databaseService: DatabaseService) {}

  // =========================================================================
  // 1. GET ALL USERS FOR COMPANY
  // =========================================================================
  async getUsers(organizationId: string): Promise<UserListItem[]> {
    const rows = await this.databaseService.db
      .select({
        id: users.id,
        username: users.username,
        email: users.email,
        role: users.role,
        isActive: users.is_active,
        branchId: users.branch_id,
        branchName: branches.name,
        employeeId: users.employee_id,
        employeeFirstName: employees.first_name,
        employeeLastName: employees.last_name,
        employeeCode: employees.employee_code,
        lastLoginAt: users.last_login_at,
        createdAt: users.created_at,
      })
      .from(users)
      .leftJoin(branches, eq(users.branch_id, branches.id))
      .leftJoin(employees, eq(users.employee_id, employees.id))
      .where(eq(users.organization_id, organizationId))
      .orderBy(desc(users.created_at));

    return rows.map((r) => ({
      id: r.id,
      username: r.username,
      email: r.email,
      role: r.role as Role,
      isActive: r.isActive,
      branchId: r.branchId,
      branchName: r.branchName || null,
      employeeId: r.employeeId,
      employeeName: r.employeeFirstName
        ? `${r.employeeFirstName} ${r.employeeLastName || ""}`.trim()
        : null,
      employeeCode: r.employeeCode || null,
      lastLoginAt: r.lastLoginAt,
      createdAt: r.createdAt,
    }));
  }

  // =========================================================================
  // 2. CREATE NEW USER ACCOUNT
  // =========================================================================
  async createUser(organizationId: string, dto: CreateUserDto) {
    const normalizedUsername = dto.username.toLowerCase().trim();
    const normalizedEmail = dto.email ? dto.email.toLowerCase().trim() : null;

    // Safety Rule 1: BRANCH_ADMIN requires branchId
    if (dto.role === Role.BRANCH_ADMIN) {
      if (!dto.branchId) {
        throw new BadRequestException("BRANCH_ADMIN role requires an assigned branch.");
      }
      const [branchExists] = await this.databaseService.db
        .select({ id: branches.id })
        .from(branches)
        .where(and(eq(branches.id, dto.branchId), eq(branches.organization_id, organizationId)))
        .limit(1);

      if (!branchExists) {
        throw new NotFoundException("Selected branch does not belong to this company.");
      }
    }

    // Safety Rule 2: EMPLOYEE requires employeeId
    if (dto.role === Role.EMPLOYEE) {
      if (!dto.employeeId) {
        throw new BadRequestException("EMPLOYEE role requires linking to an employee record.");
      }
      const [empExists] = await this.databaseService.db
        .select({ id: employees.id })
        .from(employees)
        .where(and(eq(employees.id, dto.employeeId), eq(employees.organization_id, organizationId)))
        .limit(1);

      if (!empExists) {
        throw new NotFoundException("Selected employee record does not belong to this company.");
      }
    }

    // Safety Rule 3: Username uniqueness per organization
    const [existingUser] = await this.databaseService.db
      .select({ id: users.id })
      .from(users)
      .where(
        and(
          eq(users.organization_id, organizationId),
          eq(users.username, normalizedUsername)
        )
      )
      .limit(1);

    if (existingUser) {
      throw new ConflictException(`Username "${normalizedUsername}" is already taken in this company.`);
    }

    // Safety Rule 4: Email uniqueness per organization if provided
    if (normalizedEmail) {
      const [existingEmail] = await this.databaseService.db
        .select({ id: users.id })
        .from(users)
        .where(
          and(
            eq(users.organization_id, organizationId),
            eq(users.email, normalizedEmail)
          )
        )
        .limit(1);

      if (existingEmail) {
        throw new ConflictException(`Email "${normalizedEmail}" is already registered in this company.`);
      }
    }

    // Hash password securely
    const passwordHash = await bcrypt.hash(dto.password, 10);

    const [created] = await this.databaseService.db
      .insert(users)
      .values({
        organization_id: organizationId,
        username: normalizedUsername,
        email: normalizedEmail,
        password_hash: passwordHash,
        role: dto.role,
        branch_id: dto.branchId || null,
        employee_id: dto.employeeId || null,
        is_active: true,
      })
      .returning({
        id: users.id,
        username: users.username,
        email: users.email,
        role: users.role,
        isActive: users.is_active,
        createdAt: users.created_at,
      });

    return {
      message: `User account "${created.username}" created successfully with role ${created.role}.`,
      user: created,
    };
  }

  // =========================================================================
  // 3. TOGGLE USER STATUS
  // =========================================================================
  async toggleUserStatus(organizationId: string, userId: string, isActive: boolean) {
    const [existing] = await this.databaseService.db
      .select({ id: users.id, username: users.username, role: users.role })
      .from(users)
      .where(and(eq(users.id, userId), eq(users.organization_id, organizationId)))
      .limit(1);

    if (!existing) {
      throw new NotFoundException("User account not found.");
    }

    await this.databaseService.db
      .update(users)
      .set({
        is_active: isActive,
        updated_at: new Date(),
      })
      .where(eq(users.id, userId));

    return {
      message: `User "${existing.username}" is now ${isActive ? "ACTIVE" : "SUSPENDED"}.`,
      userId,
      isActive,
    };
  }
}

