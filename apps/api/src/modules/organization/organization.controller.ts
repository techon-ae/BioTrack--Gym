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
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { OrganizationService } from "./organization.service";
import {
  CreateBranchDto,
  CreateDepartmentDto,
  CreateDesignationDto,
  UpdateDepartmentDto,
} from "./dto";

@ApiTags("Organization Structure (Area A)")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard)
@Controller("organization")
export class OrganizationController {
  constructor(private readonly orgService: OrganizationService) {}

  private getOrgId(user: UserResponseDto): string {
    if (!user.organizationId) {
      throw new UnauthorizedException("User does not belong to an active company context.");
    }
    return user.organizationId;
  }

  // ==========================================
  // BRANCHES
  // ==========================================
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
    return this.orgService.createBranch(this.getOrgId(user), dto);
  }

  @Get("branches")
  @ApiOperation({ summary: "List all branches for authenticated organization" })
  async getBranches(@CurrentUser() user: UserResponseDto) {
    return this.orgService.getBranches(this.getOrgId(user));
  }

  @Patch("branches/:id/deactivate")
  @ApiOperation({ summary: "Soft delete branch (sets is_active = false)" })
  async deactivateBranch(
    @CurrentUser() user: UserResponseDto,
    @Param("id") branchId: string
  ) {
    return this.orgService.deactivateBranch(this.getOrgId(user), branchId);
  }

  // ==========================================
  // DEPARTMENTS
  // ==========================================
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
    return this.orgService.createDepartment(this.getOrgId(user), dto);
  }

  @Get("departments")
  @ApiOperation({ summary: "List all departments with branch names" })
  async getDepartments(@CurrentUser() user: UserResponseDto) {
    return this.orgService.getDepartments(this.getOrgId(user));
  }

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
    return this.orgService.updateDepartment(this.getOrgId(user), deptId, dto);
  }

  @Patch("departments/:id/deactivate")
  @ApiOperation({ summary: "Soft delete department (sets is_active = false)" })
  async deactivateDepartment(
    @CurrentUser() user: UserResponseDto,
    @Param("id") deptId: string
  ) {
    return this.orgService.deactivateDepartment(this.getOrgId(user), deptId);
  }

  // ==========================================
  // DESIGNATIONS
  // ==========================================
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
    return this.orgService.createDesignation(this.getOrgId(user), dto);
  }

  @Get("designations")
  @ApiOperation({ summary: "List designations with linked department/branch counts" })
  async getDesignations(@CurrentUser() user: UserResponseDto) {
    return this.orgService.getDesignations(this.getOrgId(user));
  }

  @Patch("designations/:id/deactivate")
  @ApiOperation({ summary: "Soft delete designation (sets is_active = false)" })
  async deactivateDesignation(
    @CurrentUser() user: UserResponseDto,
    @Param("id") desigId: string
  ) {
    return this.orgService.deactivateDesignation(this.getOrgId(user), desigId);
  }
}
