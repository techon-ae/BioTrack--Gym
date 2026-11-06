import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  UnauthorizedException,
  ForbiddenException,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiCookieAuth, ApiQuery } from "@nestjs/swagger";
import { Role } from "@biometric/shared";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequirePermission } from "../../common/decorators/access.decorator";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { EmployeesService } from "./employees.service";
import { EmployeeGroupsService } from "./employee-groups.service";
import {
  CreateEmployeeDto,
  UpdateEmployeeDto,
  CreateGroupDto,
  UpdateGroupDto,
} from "./dto";

/**
 * Reads need workforce management OR request-approval rights (so Managers can
 * see their team); every write needs workforce management. EMPLOYEE-role users
 * hold neither by default, so they cannot list the company directory.
 */
@ApiTags("Workforce Management (Area C)")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("employees")
export class EmployeesController {
  constructor(
    private readonly employeesService: EmployeesService,
    private readonly groupsService: EmployeeGroupsService,
  ) {}

  private getOrgId(user: UserResponseDto): string {
    if (!user.organizationId) {
      throw new UnauthorizedException("User does not have an active organization context");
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

  private assertBranchInScope(scope: string | null, branchId?: string | null) {
    if (scope && branchId && branchId !== scope) {
      throw new ForbiddenException("Branch Admins can only manage employees in their own branch.");
    }
  }

  // =========================================================================
  // EMPLOYEES CRUD & LIFECYCLE
  // =========================================================================
  @Post()
  @RequirePermission("canManageWorkforce")
  @ApiOperation({
    summary: "Register new Employee (Area C)",
    description:
      "Creates an employee with branch-dept-designation integrity checks, plan quota enforcement under lock, and automatic orphan punch linking on/after join date.",
  })
  @ApiResponse({ status: 201, description: "Employee created successfully" })
  @ApiResponse({ status: 400, description: "Validation failure or plan quota reached" })
  @ApiResponse({ status: 403, description: "Missing permission or branch out of scope" })
  @ApiResponse({ status: 409, description: "Employee code or active PIN collision" })
  async createEmployee(
    @CurrentUser() user: UserResponseDto,
    @Body() dto: CreateEmployeeDto
  ) {
    this.assertBranchInScope(this.getBranchScope(user), dto.branchId);
    return this.employeesService.createEmployee(this.getOrgId(user), dto);
  }

  @Get()
  @RequirePermission("canManageWorkforce", "canApproveRequests")
  @ApiOperation({
    summary: "List Employees with filter parameters",
    description: "Returns workforce list filtered by branch, department, status, and search query. Branch Admins only receive their own branch.",
  })
  @ApiQuery({ name: "branchId", required: false })
  @ApiQuery({ name: "departmentId", required: false })
  @ApiQuery({ name: "status", required: false, enum: ["ACTIVE", "INACTIVE", "TERMINATED", "ALL"] })
  @ApiQuery({ name: "search", required: false })
  async getEmployees(
    @CurrentUser() user: UserResponseDto,
    @Query("branchId") branchId?: string,
    @Query("departmentId") departmentId?: string,
    @Query("status") status?: string,
    @Query("search") search?: string
  ) {
    return this.employeesService.getEmployees(this.getOrgId(user), {
      branchId: this.getBranchScope(user) ?? branchId,
      departmentId,
      status,
      search,
    });
  }

  @Get("groups")
  @RequirePermission("canManageWorkforce", "canApproveRequests")
  @ApiOperation({ summary: "List Employee Groups (Area C)" })
  async getGroups(@CurrentUser() user: UserResponseDto) {
    return this.groupsService.getGroups(this.getOrgId(user));
  }

  @Post("groups")
  @RequirePermission("canManageWorkforce")
  @ApiOperation({ summary: "Create Employee Group (Area C)" })
  async createGroup(
    @CurrentUser() user: UserResponseDto,
    @Body() dto: CreateGroupDto
  ) {
    return this.groupsService.createGroup(this.getOrgId(user), dto);
  }

  @Patch("groups/:id")
  @RequirePermission("canManageWorkforce")
  @ApiOperation({ summary: "Update Employee Group & Membership (Area C)" })
  async updateGroup(
    @CurrentUser() user: UserResponseDto,
    @Param("id") id: string,
    @Body() dto: UpdateGroupDto
  ) {
    return this.groupsService.updateGroup(this.getOrgId(user), id, dto);
  }

  @Delete("groups/:id")
  @RequirePermission("canManageWorkforce")
  @ApiOperation({ summary: "Delete Employee Group (Area C)" })
  async deleteGroup(
    @CurrentUser() user: UserResponseDto,
    @Param("id") id: string
  ) {
    return this.groupsService.deleteGroup(this.getOrgId(user), id);
  }

  @Get(":id")
  @RequirePermission("canManageWorkforce", "canApproveRequests")
  @ApiOperation({ summary: "Get Employee Details by ID" })
  async getEmployeeById(
    @CurrentUser() user: UserResponseDto,
    @Param("id") id: string
  ) {
    const employee = await this.employeesService.getEmployeeById(this.getOrgId(user), id);
    this.assertBranchInScope(this.getBranchScope(user), employee.branchId);
    return employee;
  }

  @Patch(":id")
  @RequirePermission("canManageWorkforce")
  @ApiOperation({
    summary: "Update, Transfer, Terminate, or Reactivate Employee (Area C)",
    description:
      "Handles transfers with HOD checks & designation rules, terminations with end_date requirement, and reactivations with quota checks.",
  })
  async updateEmployee(
    @CurrentUser() user: UserResponseDto,
    @Param("id") id: string,
    @Body() dto: UpdateEmployeeDto
  ) {
    const orgId = this.getOrgId(user);
    const scope = this.getBranchScope(user);
    if (scope) {
      // Branch Admin may only touch employees currently in their branch,
      // and may only transfer within it.
      const current = await this.employeesService.getEmployeeById(orgId, id);
      this.assertBranchInScope(scope, current.branchId);
      this.assertBranchInScope(scope, dto.branchId);
    }
    return this.employeesService.updateEmployee(orgId, id, dto);
  }
}
