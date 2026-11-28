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
  ParseUUIDPipe,
} from "@nestjs/common";
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiCookieAuth,
} from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequirePermission, RequireReadOfAny } from "../../common/decorators/access.decorator";
import { Role, STRUCTURE_LIST_READERS } from "@biometric/shared";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { assertBranchesWritable, assertCompanyWide, scopeOf } from "../../common/scope/scope-filter";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { BranchesService } from "./branches.service";
import { DepartmentsService } from "./departments.service";
import { DesignationsService } from "./designations.service";
import { CustomRolesService } from "../users/custom-roles.service";
import {
  CreateBranchDto,
  CreateDepartmentDto,
  CreateDesignationDto,
  UpdateDepartmentDto,
  UpdateBranchLocationDto,
  UpdateBranchDto,
  UpdateDesignationDto,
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
    private readonly customRolesService: CustomRolesService,
  ) {}

  private getOrgId(user: UserResponseDto): string {
    if (!user.organizationId) {
      throw new UnauthorizedException("User does not belong to an active company context.");
    }
    return user.organizationId;
  }

  /** Changing a department needs its branch within the person's data access. */
  private async assertDepartmentWritable(user: UserResponseDto, orgId: string, deptId: string) {
    const scope = scopeOf(user);
    if (scope.writableBranchIds === null) return;
    assertBranchesWritable(scope, await this.departmentsService.getDepartmentBranchId(orgId, deptId));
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
    assertCompanyWide(scopeOf(user), "create new branches");
    const orgId = this.getOrgId(user);
    // The new branch comes with a Branch Admin login, so it follows the rule for giving that role.
    await this.customRolesService.assertWithinOwnRights(
      orgId,
      { role: Role.BRANCH_ADMIN },
      { role: user.role, modules: user.permissions?.modules },
      "A new branch comes with a Branch Admin login, which has rights you do not have"
    );
    return this.branchesService.createBranch(orgId, dto);
  }

  @RequireReadOfAny(STRUCTURE_LIST_READERS.branches)
  @Get("branches")
  @ApiOperation({ summary: "List the branches within the signed-in person's data access" })
  async getBranches(@CurrentUser() user: UserResponseDto) {
    return this.branchesService.getBranches(this.getOrgId(user), scopeOf(user));
  }

  @RequirePermission(["branches", "update"])
  @Patch("branches/:id/location")
  @ApiOperation({ summary: "Set the punching area (point, radius, office IPs) used by web clock-in" })
  async updateBranchLocation(
    @CurrentUser() user: UserResponseDto,
    @Param("id", ParseUUIDPipe) branchId: string,
    @Body() dto: UpdateBranchLocationDto
  ) {
    assertBranchesWritable(scopeOf(user), branchId);
    return this.branchesService.updateLocation(this.getOrgId(user), branchId, dto);
  }

  @RequirePermission(["branches", "update"])
  @Patch("branches/:id")
  @ApiOperation({ summary: "Rename a branch" })
  async updateBranch(
    @CurrentUser() user: UserResponseDto,
    @Param("id", ParseUUIDPipe) branchId: string,
    @Body() dto: UpdateBranchDto
  ) {
    assertBranchesWritable(scopeOf(user), branchId);
    return this.branchesService.updateBranch(this.getOrgId(user), branchId, dto);
  }

  @RequirePermission(["branches", "update"])
  @Patch("branches/:id/deactivate")
  @ApiOperation({ summary: "Soft delete branch (sets is_active = false)" })
  async deactivateBranch(
    @CurrentUser() user: UserResponseDto,
    @Param("id", ParseUUIDPipe) branchId: string
  ) {
    assertBranchesWritable(scopeOf(user), branchId);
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
    assertBranchesWritable(scopeOf(user), dto.branchId);
    return this.departmentsService.createDepartment(this.getOrgId(user), dto);
  }

  @RequireReadOfAny(STRUCTURE_LIST_READERS.departments)
  @Get("departments")
  @ApiOperation({ summary: "List the departments within the signed-in person's data access" })
  async getDepartments(@CurrentUser() user: UserResponseDto) {
    return this.departmentsService.getDepartments(this.getOrgId(user), scopeOf(user));
  }

  @RequirePermission(["departments", "update"])
  @Patch("departments/:id")
  @ApiOperation({
    summary: "Update department or assign HOD (Area A Safety Rule enforced)",
    description: "HOD must be an employee of this exact department. Foreign movements rejected.",
  })
  async updateDepartment(
    @CurrentUser() user: UserResponseDto,
    @Param("id", ParseUUIDPipe) deptId: string,
    @Body() dto: UpdateDepartmentDto
  ) {
    const orgId = this.getOrgId(user);
    await this.assertDepartmentWritable(user, orgId, deptId);
    // Moving it to another branch also needs write access to that branch.
    if (dto.branchId) assertBranchesWritable(scopeOf(user), dto.branchId);
    return this.departmentsService.updateDepartment(orgId, deptId, dto);
  }

  @RequirePermission(["departments", "update"])
  @Patch("departments/:id/deactivate")
  @ApiOperation({ summary: "Soft delete department (sets is_active = false)" })
  async deactivateDepartment(
    @CurrentUser() user: UserResponseDto,
    @Param("id", ParseUUIDPipe) deptId: string
  ) {
    const orgId = this.getOrgId(user);
    await this.assertDepartmentWritable(user, orgId, deptId);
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
    assertBranchesWritable(scopeOf(user), ...dto.branchIds);
    return this.designationsService.createDesignation(this.getOrgId(user), dto);
  }

  @RequireReadOfAny(STRUCTURE_LIST_READERS.designations)
  @Get("designations")
  @ApiOperation({ summary: "List designations with linked department/branch counts" })
  async getDesignations(@CurrentUser() user: UserResponseDto) {
    return this.designationsService.getDesignations(this.getOrgId(user));
  }

  @RequirePermission(["designations", "update"])
  @Patch("designations/:id")
  @ApiOperation({ summary: "Rename a designation and change where it can be used" })
  async updateDesignation(
    @CurrentUser() user: UserResponseDto,
    @Param("id", ParseUUIDPipe) designationId: string,
    @Body() dto: UpdateDesignationDto
  ) {
    return this.designationsService.updateDesignation(this.getOrgId(user), designationId, dto);
  }

  @RequirePermission(["designations", "update"])
  @Patch("designations/:id/deactivate")
  @ApiOperation({ summary: "Soft delete designation (sets is_active = false)" })
  async deactivateDesignation(
    @CurrentUser() user: UserResponseDto,
    @Param("id", ParseUUIDPipe) desigId: string
  ) {
    // Designations are company-wide (shared across branches).
    assertCompanyWide(scopeOf(user), "deactivate designations");
    return this.designationsService.deactivateDesignation(this.getOrgId(user), desigId);
  }
}
