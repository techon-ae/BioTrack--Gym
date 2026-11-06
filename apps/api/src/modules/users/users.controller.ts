import {
  Controller,
  Post,
  Get,
  Patch,
  Body,
  Param,
  UseGuards,
  HttpCode,
  HttpStatus,
  UnauthorizedException,
  ForbiddenException,
} from "@nestjs/common";
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiCookieAuth,
} from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequireRoles } from "../../common/decorators/access.decorator";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { UsersService } from "./users.service";
import { CreateUserDto, UpdateUserStatusDto } from "./dto/create-user.dto";
import { UpdateRolePermissionsDto } from "./dto/role-permissions.dto";
import { UpdatePolicyRulesDto } from "./dto/policy-rules.dto";
import { Role } from "@biometric/shared";

/** Roles allowed to manage portal accounts and read policy rules (mirrors the web Settings Hub). */
const ACCOUNT_MANAGERS = [Role.COMPANY_ADMIN, Role.HR_ADMIN, Role.BRANCH_ADMIN];

/** Roles a Branch Admin may create (always inside their own branch). */
const BRANCH_ADMIN_CREATABLE_ROLES: Role[] = [Role.HR_ADMIN, Role.MANAGER, Role.EMPLOYEE];

@ApiTags("User & Role Management (Area B)")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("users")
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  private getOrgId(user: UserResponseDto): string {
    if (!user.organizationId) {
      throw new UnauthorizedException("User does not belong to an active company context.");
    }
    return user.organizationId;
  }

  /** Branch Admins are pinned to their own branch; everyone else is unrestricted (null). */
  private getBranchScope(user: UserResponseDto): string | null {
    if (user.role !== Role.BRANCH_ADMIN) return null;
    if (!user.branchId) {
      throw new ForbiddenException("Branch Admin account is not assigned to a branch.");
    }
    return user.branchId;
  }

  // ==========================================
  // GET ALL USERS FOR COMPANY
  // ==========================================
  @Get()
  @RequireRoles(...ACCOUNT_MANAGERS)
  @ApiOperation({
    summary: "List all portal user accounts (Area B)",
    description: "Returns all company users with their assigned role, status, branch, and linked employee record.",
  })
  @ApiResponse({ status: 200, description: "List of company portal users" })
  async getUsers(@CurrentUser() user: UserResponseDto) {
    const orgId = this.getOrgId(user);
    return this.usersService.getUsers(orgId, this.getBranchScope(user));
  }

  // ==========================================
  // CREATE NEW USER ACCOUNT
  // ==========================================
  @Post()
  @RequireRoles(...ACCOUNT_MANAGERS)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: "Create portal user with role assignment (Area B)",
    description:
      "Validates role boundaries (BRANCH_ADMIN requires branchId, EMPLOYEE requires employeeId), verifies username/email uniqueness per company, and hashes password.",
  })
  @ApiResponse({ status: 201, description: "User account provisioned successfully" })
  @ApiResponse({ status: 400, description: "Invalid role linkage or validation failure" })
  @ApiResponse({ status: 409, description: "Username or email collision within company" })
  async createUser(
    @CurrentUser() user: UserResponseDto,
    @Body() dto: CreateUserDto
  ) {
    if (dto.role === Role.COMPANY_ADMIN && user.role !== Role.COMPANY_ADMIN) {
      throw new ForbiddenException("Only Company Administrators can create Company Administrator accounts.");
    }
    const scope = this.getBranchScope(user);
    if (scope && !BRANCH_ADMIN_CREATABLE_ROLES.includes(dto.role)) {
      throw new ForbiddenException("Branch Admins can only create HR Admin, Manager or Employee accounts.");
    }
    const orgId = this.getOrgId(user);
    return this.usersService.createUser(orgId, dto, scope);
  }

  // ==========================================
  // TOGGLE STATUS
  // ==========================================
  @Patch(":id/status")
  @RequireRoles(...ACCOUNT_MANAGERS)
  @ApiOperation({
    summary: "Toggle user login status (Active / Suspended) (Area B)",
  })
  @ApiResponse({ status: 200, description: "User status updated" })
  @ApiResponse({ status: 404, description: "User not found" })
  async toggleStatus(
    @CurrentUser() user: UserResponseDto,
    @Param("id") userId: string,
    @Body() dto: UpdateUserStatusDto
  ) {
    const orgId = this.getOrgId(user);
    return this.usersService.toggleUserStatus(
      orgId,
      userId,
      dto.isActive,
      user.role as Role,
      this.getBranchScope(user),
    );
  }

  // ==========================================
  // GET ROLE PERMISSIONS MATRIX
  // ==========================================
  @Get("roles/permissions")
  @RequireRoles(Role.COMPANY_ADMIN)
  @ApiOperation({
    summary: "Get role feature permissions matrix (Area B)",
    description: "Returns effective feature flags for COMPANY_ADMIN, BRANCH_ADMIN, HR_ADMIN, MANAGER, and EMPLOYEE.",
  })
  @ApiResponse({ status: 200, description: "Role permissions matrix" })
  async getRolePermissions(@CurrentUser() user: UserResponseDto) {
    const orgId = this.getOrgId(user);
    return this.usersService.getRolePermissions(orgId);
  }

  // ==========================================
  // UPDATE ROLE PERMISSION
  // ==========================================
  @Patch("roles/:role/permissions")
  @ApiOperation({
    summary: "Update feature permissions for a specific role (Area B)",
    description: "Allows Company Admin to toggle feature flags for a role.",
  })
  @ApiResponse({ status: 200, description: "Updated role permissions" })
  @ApiResponse({ status: 403, description: "Forbidden - only COMPANY_ADMIN can modify permissions" })
  async updateRolePermissions(
    @CurrentUser() user: UserResponseDto,
    @Param("role") role: Role,
    @Body() dto: UpdateRolePermissionsDto
  ) {
    if (user.role !== Role.COMPANY_ADMIN) {
      throw new ForbiddenException("Only Company Administrators can configure role feature permissions.");
    }
    const orgId = this.getOrgId(user);
    return this.usersService.updateRolePermissions(orgId, role, dto);
  }

  // ==========================================
  // RESET ROLE PERMISSIONS TO DEFAULTS
  // ==========================================
  @Post("roles/:role/permissions/reset")
  @ApiOperation({
    summary: "Reset role permissions to system defaults (Area B)",
  })
  @ApiResponse({ status: 200, description: "Reset role permissions" })
  @ApiResponse({ status: 403, description: "Forbidden - only COMPANY_ADMIN can reset permissions" })
  async resetRolePermissions(
    @CurrentUser() user: UserResponseDto,
    @Param("role") role: Role
  ) {
    if (user.role !== Role.COMPANY_ADMIN) {
      throw new ForbiddenException("Only Company Administrators can reset role feature permissions.");
    }
    const orgId = this.getOrgId(user);
    return this.usersService.resetRolePermissions(orgId, role);
  }

  // ==========================================
  // GET AUDIT LOGS (AREA B & G)
  // ==========================================
  @Get("audit-logs")
  @RequireRoles(Role.COMPANY_ADMIN)
  @ApiOperation({
    summary: "Get security and administrative audit logs (Area B & G)",
    description: "Returns company-scoped event history including user logins, provisioning, and permission adjustments.",
  })
  @ApiResponse({ status: 200, description: "Company audit log records" })
  async getAuditLogs(@CurrentUser() user: UserResponseDto) {
    const orgId = this.getOrgId(user);
    return this.usersService.getAuditLogs(orgId);
  }

  // ==========================================
  // GET POLICY RULES (AREA G)
  // ==========================================
  @Get("policy-rules")
  @RequireRoles(...ACCOUNT_MANAGERS)
  @ApiOperation({
    summary: "Get global company attendance policy rules (Area G)",
  })
  @ApiResponse({ status: 200, description: "Active attendance policy rule set" })
  async getPolicyRules(@CurrentUser() user: UserResponseDto) {
    const orgId = this.getOrgId(user);
    return this.usersService.getPolicyRules(orgId);
  }

  // ==========================================
  // UPDATE POLICY RULES (AREA G)
  // ==========================================
  @Patch("policy-rules")
  @ApiOperation({
    summary: "Update global company attendance policy rules (Area G)",
  })
  @ApiResponse({ status: 200, description: "Updated attendance policy rule set" })
  @ApiResponse({ status: 403, description: "Forbidden - only COMPANY_ADMIN can modify policies" })
  async updatePolicyRules(
    @CurrentUser() user: UserResponseDto,
    @Body() dto: UpdatePolicyRulesDto
  ) {
    if (user.role !== Role.COMPANY_ADMIN) {
      throw new ForbiddenException("Only Company Administrators can modify global company policy rules.");
    }
    const orgId = this.getOrgId(user);
    return this.usersService.updatePolicyRules(orgId, dto, user.id);
  }
}

