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
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiCookieAuth, ApiQuery } from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { EmployeesService } from "./employees.service";
import {
  CreateEmployeeDto,
  UpdateEmployeeDto,
  CreateGroupDto,
  UpdateGroupDto,
} from "./dto";

@ApiTags("Workforce Management (Area C)")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard)
@Controller("employees")
export class EmployeesController {
  constructor(private readonly employeesService: EmployeesService) {}

  private getOrgId(user: UserResponseDto): string {
    if (!user.organizationId) {
      throw new UnauthorizedException("User does not have an active organization context");
    }
    return user.organizationId;
  }

  // =========================================================================
  // EMPLOYEES CRUD & LIFECYCLE
  // =========================================================================
  @Post()
  @ApiOperation({
    summary: "Register new Employee (Area C)",
    description:
      "Creates an employee with branch-dept-designation integrity checks, plan quota enforcement under lock, and automatic orphan punch linking on/after join date.",
  })
  @ApiResponse({ status: 201, description: "Employee created successfully" })
  @ApiResponse({ status: 400, description: "Validation failure or plan quota reached" })
  @ApiResponse({ status: 409, description: "Employee code or active PIN collision" })
  async createEmployee(
    @CurrentUser() user: UserResponseDto,
    @Body() dto: CreateEmployeeDto
  ) {
    const orgId = this.getOrgId(user);
    return this.employeesService.createEmployee(orgId, dto);
  }

  @Get()
  @ApiOperation({
    summary: "List Employees with filter parameters",
    description: "Returns workforce list filtered by branch, department, status, and search query.",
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
    const orgId = this.getOrgId(user);
    return this.employeesService.getEmployees(orgId, {
      branchId,
      departmentId,
      status,
      search,
    });
  }

  @Get("groups")
  @ApiOperation({ summary: "List Employee Groups (Area C)" })
  async getGroups(@CurrentUser() user: UserResponseDto) {
    const orgId = this.getOrgId(user);
    return this.employeesService.getGroups(orgId);
  }

  @Post("groups")
  @ApiOperation({ summary: "Create Employee Group (Area C)" })
  async createGroup(
    @CurrentUser() user: UserResponseDto,
    @Body() dto: CreateGroupDto
  ) {
    const orgId = this.getOrgId(user);
    return this.employeesService.createGroup(orgId, dto);
  }

  @Patch("groups/:id")
  @ApiOperation({ summary: "Update Employee Group & Membership (Area C)" })
  async updateGroup(
    @CurrentUser() user: UserResponseDto,
    @Param("id") id: string,
    @Body() dto: UpdateGroupDto
  ) {
    const orgId = this.getOrgId(user);
    return this.employeesService.updateGroup(orgId, id, dto);
  }

  @Delete("groups/:id")
  @ApiOperation({ summary: "Delete Employee Group (Area C)" })
  async deleteGroup(
    @CurrentUser() user: UserResponseDto,
    @Param("id") id: string
  ) {
    const orgId = this.getOrgId(user);
    return this.employeesService.deleteGroup(orgId, id);
  }

  @Get(":id")
  @ApiOperation({ summary: "Get Employee Details by ID" })
  async getEmployeeById(
    @CurrentUser() user: UserResponseDto,
    @Param("id") id: string
  ) {
    const orgId = this.getOrgId(user);
    return this.employeesService.getEmployeeById(orgId, id);
  }

  @Patch(":id")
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
    return this.employeesService.updateEmployee(orgId, id, dto);
  }
}
