import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Body,
  Param,
  ParseUUIDPipe,
  BadRequestException,
  UseGuards,
  HttpCode,
  HttpStatus,
  UnauthorizedException,
  ForbiddenException,
  ParseEnumPipe,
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
import { RequirePermission, RequireRoles } from "../../common/decorators/access.decorator";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { UsersService } from "./users.service";
import { CreateUserDto, UpdateUserStatusDto } from "./dto/create-user.dto";
import { UpdateRolePermissionsDto } from "./dto/role-permissions.dto";
import { ChangeUserRoleDto, CreateCustomRoleDto, UpdateCustomRoleDto } from "./dto/custom-role.dto";
import { CustomRolesService } from "./custom-roles.service";
import { UserAccessService } from "./user-access.service";
import { scopeOf } from "../../common/scope/scope-filter";
import { Role, roleForAccessKind } from "@biometric/shared";
import { UserPasswordService } from "./user-password.service";
import { SetEmailDto, SetPasswordDto } from "../auth/dto/password.dto";

const idPipe = new ParseUUIDPipe({ exceptionFactory: () => new BadRequestException("Invalid id.") });

@ApiTags("User & Role Management (Area B)")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("users")
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly customRolesService: CustomRolesService,
    private readonly userAccess: UserAccessService,
    private readonly userPasswords: UserPasswordService
  ) {}

  private getOrgId(user: UserResponseDto): string {
    if (!user.organizationId) {
      throw new UnauthorizedException("User does not belong to an active company context.");
    }
    return user.organizationId;
  }

  // ==========================================
  // GET ALL USERS FOR COMPANY
  // ==========================================
  @Get()
  @RequirePermission(["users", "read"])
  @ApiOperation({
    summary: "List all portal user accounts (Area B)",
    description: "Returns all company users with their assigned role, status, branch, and linked employee record.",
  })
  @ApiResponse({ status: 200, description: "List of company portal users" })
  async getUsers(@CurrentUser() user: UserResponseDto) {
    const orgId = this.getOrgId(user);
    return this.usersService.getUsers(orgId, scopeOf(user));
  }

  // ==========================================
  // CREATE NEW USER ACCOUNT
  // ==========================================
  @Post()
  @RequirePermission(["users", "create"])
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
    @Body() input: CreateUserDto
  ) {
    const orgId = this.getOrgId(user);
    const actor = scopeOf(user);
    if (input.customRoleId && !input.access) throw new BadRequestException("Choose whose data this person can see.");
    if (input.role === Role.COMPANY_ADMIN && !input.customRoleId && user.role !== Role.COMPANY_ADMIN) {
      throw new ForbiddenException("Only Company Administrators can create Company Administrator accounts.");
    }
    if (input.role === Role.BRANCH_ADMIN && !input.customRoleId && user.role === Role.BRANCH_ADMIN) {
      throw new ForbiddenException("A Branch Admin cannot create another Branch Admin account.");
    }
    await this.customRolesService.assertWithinOwnRights(orgId, input, { role: user.role, modules: user.permissions?.modules });
    // Company Admin always sees everyone; otherwise the chosen access, or the role's usual reach.
    const requested =
      input.role === Role.COMPANY_ADMIN && !input.customRoleId
        ? { kind: "ALL" as const, ids: [] }
        : (input.access ?? this.userAccess.defaultFor(input.role, input.branchId));
    // Never wider than the creator's own access (a Branch Admin cannot create a whole-company HR Admin).
    const access = await this.userAccess.check(orgId, actor, requested, input.employeeId ?? null);
    // A custom-role account is stored as the built-in role matching its reach.
    const role = input.customRoleId ? roleForAccessKind(access.kind) : input.role;
    return this.usersService.createUser(orgId, { ...input, role }, actor, access, user.id);
  }

  // ==========================================
  // SET A NEW PASSWORD
  // ==========================================
  @Post(":id/two-step/disable")
  @RequirePermission(["users", "update"])
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Turn off another account's two-step sign-in (same limits as a password reset)" })
  disableTwoStep(@CurrentUser() user: UserResponseDto, @Param("id", ParseUUIDPipe) userId: string) {
    return this.userPasswords.disableTwoStep(this.getOrgId(user), user, scopeOf(user), userId);
  }

  @Post(":id/password")
  @RequirePermission(["users", "update"])
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Set a new password for another account and sign it out everywhere",
    description: "Refused when the account can do or see more than the person asking (Company Admin may reset any).",
  })
  resetPassword(
    @CurrentUser() user: UserResponseDto,
    @Param("id", ParseUUIDPipe) userId: string,
    @Body() dto: SetPasswordDto
  ) {
    return this.userPasswords.reset(this.getOrgId(user), user, scopeOf(user), userId, dto.newPassword);
  }

  @Patch(":id/email")
  @RequirePermission(["users", "update"])
  @ApiOperation({ summary: "Change the email an account signs in with" })
  setEmail(@CurrentUser() user: UserResponseDto, @Param("id", ParseUUIDPipe) userId: string, @Body() dto: SetEmailDto) {
    return this.userPasswords.setEmail(this.getOrgId(user), user, scopeOf(user), userId, dto.email);
  }

  // ==========================================
  // TOGGLE STATUS
  // ==========================================
  @Patch(":id/status")
  @RequirePermission(["users", "update"])
  @ApiOperation({
    summary: "Toggle user login status (Active / Suspended) (Area B)",
  })
  @ApiResponse({ status: 200, description: "User status updated" })
  @ApiResponse({ status: 404, description: "User not found" })
  async toggleStatus(
    @CurrentUser() user: UserResponseDto,
    @Param("id", ParseUUIDPipe) userId: string,
    @Body() dto: UpdateUserStatusDto
  ) {
    const orgId = this.getOrgId(user);
    return this.usersService.toggleUserStatus(
      orgId,
      userId,
      dto.isActive,
      user.role as Role,
      scopeOf(user),
      user.id,
    );
  }

  @Get("givable-roles")
  @RequirePermission(["users", "create"])
  @ApiOperation({ summary: "Built-in roles I may give a new account (none with rights I do not have)" })
  givableRoles(@CurrentUser() user: UserResponseDto) {
    return this.customRolesService.givableBuiltInRoles(this.getOrgId(user), { role: user.role, modules: user.permissions?.modules });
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
    @Param("role", new ParseEnumPipe(Role)) role: Role,
    @Body() dto: UpdateRolePermissionsDto
  ) {
    if (user.role !== Role.COMPANY_ADMIN) {
      throw new ForbiddenException("Only Company Administrators can configure role feature permissions.");
    }
    const orgId = this.getOrgId(user);
    return this.usersService.updateRolePermissions(orgId, role, dto, user.id);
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
    @Param("role", new ParseEnumPipe(Role)) role: Role
  ) {
    if (user.role !== Role.COMPANY_ADMIN) {
      throw new ForbiddenException("Only Company Administrators can reset role feature permissions.");
    }
    const orgId = this.getOrgId(user);
    return this.usersService.resetRolePermissions(orgId, role, user.id);
  }

  // ==========================================
  // CUSTOM ROLES (company-made roles on top of the five built-in ones)
  // ==========================================
  @Get("custom-roles")
  @RequirePermission(["users", "read"])
  @ApiOperation({
    summary: "List the company's own roles, with their reach, permissions and how many accounts have each",
  })
  listCustomRoles(@CurrentUser() user: UserResponseDto) {
    return this.customRolesService.list(this.getOrgId(user));
  }

  @Post("custom-roles")
  @RequireRoles(Role.COMPANY_ADMIN)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: "Add a role (Company Admin only)",
    description: "It starts with the permissions its base role has in this company. The base (reach) cannot change later.",
  })
  createCustomRole(@CurrentUser() user: UserResponseDto, @Body() dto: CreateCustomRoleDto) {
    return this.customRolesService.create(this.getOrgId(user), user.id, dto);
  }

  @Patch("custom-roles/:id")
  @RequireRoles(Role.COMPANY_ADMIN)
  @ApiOperation({ summary: "Rename a role or change its description (Company Admin only)" })
  updateCustomRole(
    @CurrentUser() user: UserResponseDto,
    @Param("id", idPipe) id: string,
    @Body() dto: UpdateCustomRoleDto
  ) {
    return this.customRolesService.update(this.getOrgId(user), user.id, id, dto);
  }

  @Patch("custom-roles/:id/permissions")
  @RequireRoles(Role.COMPANY_ADMIN)
  @ApiOperation({ summary: "Change what a role may do in each module (Company Admin only)" })
  updateCustomRolePermissions(
    @CurrentUser() user: UserResponseDto,
    @Param("id", idPipe) id: string,
    @Body() dto: UpdateRolePermissionsDto
  ) {
    return this.customRolesService.updatePermissions(this.getOrgId(user), user.id, id, dto);
  }

  @Delete("custom-roles/:id")
  @RequireRoles(Role.COMPANY_ADMIN)
  @ApiOperation({ summary: "Delete a role nobody has (Company Admin only)" })
  deleteCustomRole(@CurrentUser() user: UserResponseDto, @Param("id", idPipe) id: string) {
    return this.customRolesService.remove(this.getOrgId(user), user.id, id);
  }

  @Patch(":id/role")
  @RequireRoles(Role.COMPANY_ADMIN)
  @ApiOperation({
    summary: "Give an account another role, built-in or custom (Company Admin only)",
    description: "One-branch roles need a branch, only-themselves roles an employee record. You cannot change your own role.",
  })
  changeUserRole(
    @CurrentUser() user: UserResponseDto,
    @Param("id", idPipe) id: string,
    @Body() dto: ChangeUserRoleDto
  ) {
    return this.customRolesService.changeUserRole(this.getOrgId(user), user.id, id, dto);
  }

  // ==========================================
  // GET AUDIT LOGS (AREA B & G)
  // ==========================================
  @Get("audit-logs")
  @RequirePermission(["audit_logs", "read"])
  @ApiOperation({
    summary: "Get security and administrative audit logs (Area B & G)",
    description: "Returns company-scoped event history including user logins, provisioning, and permission adjustments.",
  })
  @ApiResponse({ status: 200, description: "Company audit log records" })
  async getAuditLogs(@CurrentUser() user: UserResponseDto) {
    const orgId = this.getOrgId(user);
    return this.usersService.getAuditLogs(orgId, { id: user.id, scope: scopeOf(user) });
  }
}

