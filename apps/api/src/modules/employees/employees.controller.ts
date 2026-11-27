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
  StreamableFile,
  UploadedFile,
  UseInterceptors,
  NotFoundException,
  ParseUUIDPipe,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { EMPLOYEE_PHOTO_MAX_BYTES } from "@biometric/shared";
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiCookieAuth, ApiQuery } from "@nestjs/swagger";
import { employeeInScope } from "@biometric/shared";
import { scopeOf } from "../../common/scope/scope-filter";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequirePermission } from "../../common/decorators/access.decorator";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { EmployeesService } from "./employees.service";
import { EmployeeGroupsService } from "./employee-groups.service";
import { EmployeePhotoService, type UploadedPhoto } from "./employee-photo.service";
import { DeviceSyncSignal } from "../device-sync/device-sync-signal";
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
    private readonly photos: EmployeePhotoService,
    private readonly deviceSync: DeviceSyncSignal,
  ) {}

  private getOrgId(user: UserResponseDto): string {
    if (!user.organizationId) {
      throw new UnauthorizedException("User does not have an active organization context");
    }
    return user.organizationId;
  }

  /** A new or moved employee must land inside the person's branches or departments. */
  private assertPlacementInScope(user: UserResponseDto, branchId: string, departmentId: string) {
    if (!employeeInScope(scopeOf(user), { branchId, departmentId, groupIds: [] })) {
      throw new ForbiddenException("You can only place employees within your data access.");
    }
  }

  /** 404 for an employee outside the person's data access, as for another company's. */
  private async assertVisible(user: UserResponseDto, id: string) {
    if (!(await this.employeesService.isInScope(this.getOrgId(user), id, scopeOf(user)))) {
      throw new NotFoundException("Employee not found in this organization");
    }
  }

  // =========================================================================
  // EMPLOYEES CRUD & LIFECYCLE
  // =========================================================================
  @Post()
  @RequirePermission(["employees", "create"])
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
    this.assertPlacementInScope(user, dto.branchId, dto.departmentId);
    const employee = await this.employeesService.createEmployee(this.getOrgId(user), dto);
    this.deviceSync.request(this.getOrgId(user)); // put them on the branch's terminals
    return employee;
  }

  @Post(":id/photo")
  @RequirePermission(["employees", "update"])
  @UseInterceptors(FileInterceptor("photo", { limits: { fileSize: EMPLOYEE_PHOTO_MAX_BYTES } }))
  @ApiOperation({ summary: "Set an employee's photo (JPEG or PNG, max 1 MB; multipart field \"photo\")" })
  async setPhoto(
    @CurrentUser() user: UserResponseDto,
    @Param("id", ParseUUIDPipe) id: string,
    @UploadedFile() file?: UploadedPhoto
  ) {
    await this.assertVisible(user, id);
    const orgId = this.getOrgId(user);
    const saved = await this.photos.save(orgId, id, file);
    // A new photo should reach the terminals of the branch as the person's face.
    this.deviceSync.request(orgId);
    return saved;
  }

  @Delete(":id")
  @RequirePermission(["employees", "delete"])
  @ApiOperation({
    summary: "Delete an employee who never worked",
    description:
      "Only allowed when there are no attendance days, requests or locked roster days and no linked login. Anyone with history is ended instead. Also removes them from the branch's devices.",
  })
  @ApiResponse({ status: 409, description: "Has history or a linked login" })
  async deleteEmployee(@CurrentUser() user: UserResponseDto, @Param("id", ParseUUIDPipe) id: string) {
    await this.assertVisible(user, id);
    const orgId = this.getOrgId(user);
    const removed = await this.employeesService.deleteEmployee(orgId, id, user.id);
    this.deviceSync.personRemoved(orgId, removed.branchId, removed.devicePin);
    return { message: `Employee ${removed.employeeCode} deleted.` };
  }

  @Get(":id/photo")
  @RequirePermission(["employees", "read"])
  @ApiOperation({ summary: "An employee's photo (image bytes)" })
  async getPhoto(@CurrentUser() user: UserResponseDto, @Param("id", ParseUUIDPipe) id: string) {
    await this.assertVisible(user, id);
    const photo = await this.photos.get(this.getOrgId(user), id);
    return new StreamableFile(photo.data, { type: photo.contentType, disposition: "inline" });
  }

  @Delete(":id/photo")
  @RequirePermission(["employees", "update"])
  @ApiOperation({ summary: "Remove an employee's photo" })
  async removePhoto(@CurrentUser() user: UserResponseDto, @Param("id", ParseUUIDPipe) id: string) {
    await this.assertVisible(user, id);
    await this.photos.remove(this.getOrgId(user), id);
    return { message: "Photo removed." };
  }

  @Get()
  @RequirePermission(["employees", "read"])
  @ApiOperation({
    summary: "List Employees (paged) with filter parameters",
    description:
      "Returns { items, total, page, pageSize }, newest first. Branch Admins only receive their own branch.",
  })
  @ApiQuery({ name: "branchId", required: false })
  @ApiQuery({ name: "departmentId", required: false })
  @ApiQuery({ name: "status", required: false, enum: ["ACTIVE", "INACTIVE", "TERMINATED", "ALL"] })
  @ApiQuery({ name: "search", required: false })
  @ApiQuery({ name: "page", required: false, description: "1-based page number (default 1)" })
  @ApiQuery({ name: "pageSize", required: false, description: "Rows per page (default 50, max 200)" })
  async getEmployees(
    @CurrentUser() user: UserResponseDto,
    @Query("branchId") branchId?: string,
    @Query("departmentId") departmentId?: string,
    @Query("status") status?: string,
    @Query("search") search?: string,
    @Query("page") page?: string,
    @Query("pageSize") pageSize?: string
  ) {
    return this.employeesService.getEmployees(
      this.getOrgId(user),
      {
        branchId,
        departmentId,
        status,
        search,
        scope: scopeOf(user),
      },
      Number(page),
      Number(pageSize)
    );
  }

  @Get("options")
  @RequirePermission(["employees", "read"])
  @ApiOperation({
    summary: "All employees for pickers (capped at 1000)",
    description: "Unpaged list used by the group-member and user-link pickers.",
  })
  async getEmployeeOptions(@CurrentUser() user: UserResponseDto) {
    return this.employeesService.getEmployeeOptions(this.getOrgId(user), scopeOf(user));
  }

  @Get("groups")
  @RequirePermission(["employee_groups", "read"])
  @ApiOperation({ summary: "List Employee Groups (Area C)" })
  async getGroups(@CurrentUser() user: UserResponseDto) {
    return this.groupsService.getGroups(this.getOrgId(user), scopeOf(user));
  }

  @Post("groups")
  @RequirePermission(["employee_groups", "create"])
  @ApiOperation({ summary: "Create Employee Group (Area C)" })
  async createGroup(
    @CurrentUser() user: UserResponseDto,
    @Body() dto: CreateGroupDto
  ) {
    return this.groupsService.createGroup(this.getOrgId(user), scopeOf(user), dto);
  }

  @Patch("groups/:id")
  @RequirePermission(["employee_groups", "update"])
  @ApiOperation({ summary: "Update Employee Group & Membership (Area C)" })
  async updateGroup(
    @CurrentUser() user: UserResponseDto,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateGroupDto
  ) {
    return this.groupsService.updateGroup(this.getOrgId(user), scopeOf(user), id, dto);
  }

  @Delete("groups/:id")
  @RequirePermission(["employee_groups", "delete"])
  @ApiOperation({ summary: "Delete Employee Group (Area C)" })
  async deleteGroup(
    @CurrentUser() user: UserResponseDto,
    @Param("id", ParseUUIDPipe) id: string
  ) {
    return this.groupsService.deleteGroup(this.getOrgId(user), scopeOf(user), id);
  }

  @Get(":id")
  @RequirePermission(["employees", "read"])
  @ApiOperation({ summary: "Get Employee Details by ID" })
  async getEmployeeById(
    @CurrentUser() user: UserResponseDto,
    @Param("id", ParseUUIDPipe) id: string
  ) {
    const employee = await this.employeesService.getEmployeeById(this.getOrgId(user), id);
    await this.assertVisible(user, id);
    return employee;
  }

  @Patch(":id")
  @RequirePermission(["employees", "update"])
  @ApiOperation({
    summary: "Update, Transfer, Terminate, or Reactivate Employee (Area C)",
    description:
      "Handles transfers with HOD checks & designation rules, terminations with end_date requirement, and reactivations with quota checks.",
  })
  async updateEmployee(
    @CurrentUser() user: UserResponseDto,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateEmployeeDto
  ) {
    const orgId = this.getOrgId(user);
    const scope = scopeOf(user);
    if (scope.kind !== "ALL") {
      // Only people within the person's access can be changed, and only moved within it.
      const current = await this.employeesService.getEmployeeById(orgId, id);
      await this.assertVisible(user, id);
      if ((dto.branchId || dto.departmentId) && (scope.employees.by === "BRANCH" || scope.employees.by === "DEPARTMENT")) {
        this.assertPlacementInScope(user, dto.branchId ?? current.branchId, dto.departmentId ?? current.departmentId);
      }
    }
    const updated = await this.employeesService.updateEmployee(orgId, id, dto);
    this.deviceSync.request(orgId);
    return updated;
  }
}
