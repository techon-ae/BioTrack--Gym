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
import { Role } from "@biometric/shared";
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiCookieAuth,
} from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequirePermission } from "../../common/decorators/access.decorator";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { BranchesService } from "./branches.service";
import { DepartmentsService } from "./departments.service";
import { DesignationsService } from "./designations.service";
import {
  CreateBranchDto,
  CreateDepartmentDto,
  CreateDesignationDto,
  UpdateDepartmentDto,
} from "./dto";

@ApiTags("Organization Structure (Area A)")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("organization")
export class OrganizationController {
  constructor(
    private readonly branchesService: BranchesService,
    private readonly departmentsService: DepartmentsService,
    private readonly designationsService: DesignationsService,
  ) {}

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

  private assertBranchInScope(scope: string | null, ...branchIds: string[]) {
    if (scope && branchIds.some((id) => id !== scope)) {
      throw new ForbiddenException("Branch Admins can only manage structure in their own branch.");
    }
  }

  private async assertDepartmentInScope(user: UserResponseDto, orgId: string, deptId: string) {
    const scope = this.getBranchScope(user);
    if (!scope) return;
    this.assertBranchInScope(scope, await this.departmentsService.getDepartmentBranchId(orgId, deptId));
  }

  // ==========================================
  // BRANCHES
  // ==========================================
  @RequirePermission(["branches", "create"])
  @Post("branches")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: "Create Branch & Branch Admin login atomically (Area A)",
    description:
      "Under a company lock, checks plan limit max_branches, copies company timezone, verifies unique name, and provisions Branch + BRANCH_ADMIN user in a single database transaction.",
  })
  @ApiResponse({ status: 201, description: "Branch and Admin created successfully" })
  @ApiResponse({ status: 400, description: "Plan limit max_branches reached" })
  @ApiResponse({ status: 409, description: "Branch name or Admin username collision" })
  async createBranch(
    @CurrentUser() user: UserResponseDto,
    @Body() dto: CreateBranchDto
  ) {
    if (this.getBranchScope(user)) {
      throw new ForbiddenException("Only company-level administrators can create new branches.");
    }
    return this.branchesService.createBranch(this.getOrgId(user), dto);
  }

  @RequirePermission(["branches", "read"])
  @Get("branches")
  @ApiOperation({ summary: "List all branches for authenticated organization" })
  async getBranches(@CurrentUser() user: UserResponseDto) {
    return this.branchesService.getBranches(this.getOrgId(user));
  }

  @RequirePermission(["branches", "update"])
  @Patch("branches/:id/deactivate")
  @ApiOperation({ summary: "Soft delete branch (sets is_active = false)" })
  async deactivateBranch(
    @CurrentUser() user: UserResponseDto,
    @Param("id") branchId: string
  ) {
    this.assertBranchInScope(this.getBranchScope(user), branchId);
    return this.branchesService.deactivateBranch(this.getOrgId(user), branchId);
  }

  // ==========================================
  // DEPARTMENTS
  // ==========================================
  @RequirePermission(["departments", "create"])
  @Post("departments")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: "Create Department under a branch (Area A)",
    description: "Requires active branch. Department name is unique per branch. HOD is optional initially.",
  })
  async createDepartment(
    @CurrentUser() user: UserResponseDto,
    @Body() dto: CreateDepartmentDto
  ) {
    this.assertBranchInScope(this.getBranchScope(user), dto.branchId);
    return this.departmentsService.createDepartment(this.getOrgId(user), dto);
  }

  @RequirePermission(["departments", "read"])
  @Get("departments")
  @ApiOperation({ summary: "List all departments with branch names" })
  async getDepartments(@CurrentUser() user: UserResponseDto) {
    return this.departmentsService.getDepartments(this.getOrgId(user));
  }

  @RequirePermission(["departments", "update"])
  @Patch("departments/:id")
  @ApiOperation({
    summary: "Update department or assign HOD (Area A Safety Rule enforced)",
    description: "HOD must be an employee of this exact department. Foreign movements rejected.",
  })
  async updateDepartment(
    @CurrentUser() user: UserResponseDto,
    @Param("id") deptId: string,
    @Body() dto: UpdateDepartmentDto
  ) {
    const orgId = this.getOrgId(user);
    await this.assertDepartmentInScope(user, orgId, deptId);
    return this.departmentsService.updateDepartment(orgId, deptId, dto);
  }

  @RequirePermission(["departments", "update"])
  @Patch("departments/:id/deactivate")
  @ApiOperation({ summary: "Soft delete department (sets is_active = false)" })
  async deactivateDepartment(
    @CurrentUser() user: UserResponseDto,
    @Param("id") deptId: string
  ) {
    const orgId = this.getOrgId(user);
    await this.assertDepartmentInScope(user, orgId, deptId);
    return this.departmentsService.deactivateDepartment(orgId, deptId);
  }

  // ==========================================
  // DESIGNATIONS
  // ==========================================
  @RequirePermission(["designations", "create"])
  @Post("designations")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: "Create Designation & link to departments/branches (Area A)",
    description:
      "Name unique per company. Safety Rule: Designation must be linked to at least 1 branch and 1 department in link tables.",
  })
  async createDesignation(
    @CurrentUser() user: UserResponseDto,
    @Body() dto: CreateDesignationDto
  ) {
    this.assertBranchInScope(this.getBranchScope(user), ...dto.branchIds);
    return this.designationsService.createDesignation(this.getOrgId(user), dto);
  }

  @RequirePermission(["designations", "read"])
  @Get("designations")
  @ApiOperation({ summary: "List designations with linked department/branch counts" })
  async getDesignations(@CurrentUser() user: UserResponseDto) {
    return this.designationsService.getDesignations(this.getOrgId(user));
  }

  @RequirePermission(["designations", "update"])
  @Patch("designations/:id/deactivate")
  @ApiOperation({ summary: "Soft delete designation (sets is_active = false)" })
  async deactivateDesignation(
    @CurrentUser() user: UserResponseDto,
    @Param("id") desigId: string
  ) {
    // Designations are company-wide (shared across branches), so Branch Admins cannot retire them.
    if (this.getBranchScope(user)) {
      throw new ForbiddenException("Only company-level administrators can deactivate designations.");
    }
    return this.designationsService.deactivateDesignation(this.getOrgId(user), desigId);
  }
}
