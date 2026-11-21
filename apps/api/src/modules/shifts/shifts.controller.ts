import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  HttpCode,
  HttpStatus,
  UnauthorizedException,
  ForbiddenException,
  BadRequestException,
  ParseUUIDPipe,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { Response } from "express";
import { ApiTags, ApiOperation, ApiBearerAuth, ApiCookieAuth } from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequirePermission } from "../../common/decorators/access.decorator";
import { scopeOf } from "../../common/scope/scope-filter";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import type { ResolvedScope } from "@biometric/shared";
import { ShiftsService } from "./shifts.service";
import { AssignmentsService } from "./assignments.service";
import { AssignmentsImportService } from "./assignments-import.service";
import { PreviewService } from "./preview.service";
import { RosterService } from "./roster.service";
import { RosterLockInterceptor } from "./roster-lock.interceptor";
import {
  PreviewQueryDto,
  MyShiftsQueryDto,
  ListAssignmentsQueryDto,
  EmployeeOptionsQueryDto,
  ChangeAssignmentDto,
  EndAssignmentDto,
  RosterHistoryQueryDto,
  CreateAssignmentDto,
  CreateBreakDto,
  UpdateBreakDto,
  CreateTimeTableDto,
  UpdateTimeTableDto,
  CreateShiftDto,
  UpdateShiftDto,
} from "./dto";

/** A malformed id is a client mistake: answer 400 instead of letting the database fail with a 500. */
const idPipe = new ParseUUIDPipe({ exceptionFactory: () => new BadRequestException("Invalid id.") });
const employeeIdPipe = new ParseUUIDPipe({
  exceptionFactory: () => new BadRequestException("Select a valid employee."),
});

@ApiTags("Shifts & Scheduling (Area E)")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@UseInterceptors(RosterLockInterceptor)
@Controller("shifts")
export class ShiftsController {
  constructor(
    private readonly shiftsService: ShiftsService,
    private readonly assignmentsService: AssignmentsService,
    private readonly assignmentsImport: AssignmentsImportService,
    private readonly roster: RosterService,
    private readonly previewService: PreviewService
  ) {}

  /** Tenant of the caller. Each route right (shifts, break_policies, timetables, shift_assignments) is enforced by PermissionsGuard. */
  private orgId(user: UserResponseDto): string {
    if (!user.organizationId) {
      throw new UnauthorizedException("User does not belong to an active company context.");
    }
    return user.organizationId;
  }


  // Breaks
  @RequirePermission(["break_policies", "read"])
  @Get("breaks")
  @ApiOperation({ summary: "List break times" })
  listBreaks(@CurrentUser() user: UserResponseDto) {
    return this.shiftsService.listBreaks(this.orgId(user));
  }

  @RequirePermission(["break_policies", "create"])
  @Post("breaks")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "Create a break (end must be after start)" })
  createBreak(@CurrentUser() user: UserResponseDto, @Body() dto: CreateBreakDto) {
    return this.shiftsService.createBreak(this.orgId(user), dto, user.id ?? null);
  }

  @RequirePermission(["break_policies", "update"])
  @Patch("breaks/:id")
  @ApiOperation({ summary: "Edit a break" })
  updateBreak(
    @CurrentUser() user: UserResponseDto,
    @Param("id", idPipe) id: string,
    @Body() dto: UpdateBreakDto
  ) {
    return this.shiftsService.updateBreak(this.orgId(user), id, dto, user.id ?? null);
  }

  @RequirePermission(["break_policies", "delete"])
  @Delete("breaks/:id")
  @ApiOperation({ summary: "Delete a break (also detaches it from time tables)" })
  removeBreak(@CurrentUser() user: UserResponseDto, @Param("id", idPipe) id: string) {
    return this.shiftsService.removeBreak(this.orgId(user), id, user.id ?? null);
  }

  // Time tables
  @RequirePermission(["timetables", "read"])
  @Get("time-tables")
  @ApiOperation({ summary: "List time tables with their breaks" })
  listTimeTables(@CurrentUser() user: UserResponseDto) {
    return this.shiftsService.listTimeTables(this.orgId(user));
  }

  @RequirePermission(["timetables", "create"])
  @Post("time-tables")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "Create a time table and attach breaks" })
  createTimeTable(@CurrentUser() user: UserResponseDto, @Body() dto: CreateTimeTableDto) {
    return this.shiftsService.createTimeTable(this.orgId(user), dto, user.id ?? null);
  }

  @RequirePermission(["timetables", "update"])
  @Patch("time-tables/:id")
  @ApiOperation({ summary: "Edit a time table" })
  updateTimeTable(
    @CurrentUser() user: UserResponseDto,
    @Param("id", idPipe) id: string,
    @Body() dto: UpdateTimeTableDto
  ) {
    return this.shiftsService.updateTimeTable(this.orgId(user), id, dto, user.id ?? null);
  }

  @RequirePermission(["timetables", "delete"])
  @Delete("time-tables/:id")
  @ApiOperation({ summary: "Delete a time table (blocked while a shift uses it)" })
  removeTimeTable(@CurrentUser() user: UserResponseDto, @Param("id", idPipe) id: string) {
    return this.shiftsService.removeTimeTable(this.orgId(user), id, user.id ?? null);
  }

  // Preview (declared before ":id" routes)
  @RequirePermission(["employees", "read"])
  @Get("today")
  @ApiOperation({
    summary: "Today's shift of each listed employee (for the employee list)",
    description: "Pass up to 100 employee ids, comma separated. Only people within the caller's data access are returned.",
  })
  shiftsToday(@CurrentUser() user: UserResponseDto, @Query("ids") ids = "") {
    const list = ids.split(",").map((id) => id.trim()).filter(Boolean);
    if (list.length > 100 || list.some((id) => !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))) {
      throw new BadRequestException("Pass up to 100 valid employee ids.");
    }
    return this.previewService.shiftsToday(this.orgId(user), scopeOf(user), list);
  }

  @RequirePermission(["shift_assignments", "read"])
  @Get("preview")
  @ApiOperation({
    summary: "Calculated schedule for a date range",
    description:
      "Not stored. Built from assignments, shifts, time tables, holidays and weekends. Branch Admins only see their own branch.",
  })
  preview(@CurrentUser() user: UserResponseDto, @Query() query: PreviewQueryDto) {
    return this.previewService.preview(this.orgId(user), scopeOf(user), query);
  }

  /**
   * The signed-in employee's own schedule (any linked login, no module right needed). Always
   * limited to themselves: the scope is fixed to their own record, so no filter can widen it.
   */
  @Get("mine")
  @ApiOperation({ summary: "The signed-in employee's own shifts for a date range" })
  mine(@CurrentUser() user: UserResponseDto, @Query() query: MyShiftsQueryDto) {
    if (!user.employeeId) throw new ForbiddenException("Your account is not linked to an employee record.");
    const self: ResolvedScope = {
      kind: "SELF",
      branchIds: [],
      writableBranchIds: [],
      employees: { by: "SELF", id: user.employeeId },
    };
    return this.previewService.preview(this.orgId(user), self, {
      from: query.from,
      to: query.to,
      employeeId: user.employeeId,
      page: 1,
      pageSize: 1,
    } as PreviewQueryDto);
  }

  // Assignments (declared before ":id" routes)
  @RequirePermission(["shift_assignments", "read"])
  @Get("assignments")
  @ApiOperation({
    summary: "List shift assignments (paged)",
    description: "Returns { items, total, page, pageSize }, newest start date first.",
  })
  listAssignments(@CurrentUser() user: UserResponseDto, @Query() query: ListAssignmentsQueryDto) {
    return this.assignmentsService.list(this.orgId(user), query, scopeOf(user).branchIds);
  }

  @RequirePermission(["shift_assignments", "read"])
  @Get("assignments/targets")
  @ApiOperation({ summary: "Departments and groups that can be assigned a shift" })
  assignmentTargets(@CurrentUser() user: UserResponseDto) {
    return this.assignmentsService.targets(this.orgId(user), scopeOf(user).branchIds);
  }

  @RequirePermission(["shift_assignments", "read"])
  @Get("assignments/employee-options")
  @ApiOperation({
    summary: "Search employees by name or code (at most 20)",
    description: "Type-ahead for the employee pickers. Branch Admins only see their own branch.",
  })
  employeeOptions(@CurrentUser() user: UserResponseDto, @Query() query: EmployeeOptionsQueryDto) {
    return this.assignmentsService.employeeOptions(
      this.orgId(user),
      scopeOf(user).branchIds,
      query.q,
      query.limit
    );
  }

  @RequirePermission(["shift_assignments", "read"])
  @Get("assignments/resolve")
  @ApiOperation({
    summary: "Which shift does an employee work on a date?",
    description: "Employee assignment beats group, group beats department. Weekly shifts cover every day of their weeks.",
  })
  resolveAssignment(
    @CurrentUser() user: UserResponseDto,
    @Query("employeeId", employeeIdPipe) employeeId: string,
    @Query("date") date: string
  ) {
    return this.assignmentsService.resolve(
      this.orgId(user),
      employeeId,
      date,
      scopeOf(user).branchIds
    );
  }

  @RequirePermission(["shift_assignments", "create"])
  @Get("assignments/import/template")
  @ApiOperation({ summary: "Excel template for assigning shifts to many people at once" })
  async importTemplate(@CurrentUser() user: UserResponseDto, @Res({ passthrough: true }) res: Response) {
    const file = await this.assignmentsImport.template(this.orgId(user));
    res.set({
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="shift-assignments-template.xlsx"',
      "Access-Control-Expose-Headers": "Content-Disposition",
    });
    return new StreamableFile(file);
  }

  @RequirePermission(["shift_assignments", "create"])
  @Post("assignments/import")
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: 2 * 1024 * 1024 } }))
  @ApiOperation({
    summary: 'Assign shifts from an Excel file (multipart field "file")',
    description: "With check=true nothing is saved and every line is only checked. Otherwise each valid line is assigned through the normal assignment rules; failed lines are listed.",
  })
  importAssignments(
    @CurrentUser() user: UserResponseDto,
    @UploadedFile() file: { buffer: Buffer } | undefined,
    @Query("check") check?: string
  ) {
    return this.assignmentsImport.import(
      this.orgId(user),
      user.id ?? null,
      file?.buffer,
      scopeOf(user).writableBranchIds,
      check === "true"
    );
  }

  @RequirePermission(["shift_assignments", "create"])
  @Post("assignments")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: "Assign a shift to one or more departments, groups or employees",
    description:
      "One row is saved per target, all or nothing. Rejected when a target already has a shift that would fall on the same days in an overlapping period.",
  })
  createAssignment(@CurrentUser() user: UserResponseDto, @Body() dto: CreateAssignmentDto) {
    return this.assignmentsService.create(
      this.orgId(user),
      user.id ?? null,
      dto,
      scopeOf(user).writableBranchIds
    );
  }

  @RequirePermission(["shift_assignments", "update"])
  @Patch("assignments/:id")
  @ApiOperation({
    summary: "End an assignment (or reopen it)",
    description: "Sets the last day it applies. It can end yesterday at the earliest, because finished days are locked.",
  })
  endAssignment(
    @CurrentUser() user: UserResponseDto,
    @Param("id", idPipe) id: string,
    @Body() dto: EndAssignmentDto
  ) {
    return this.assignmentsService.end(this.orgId(user), id, dto, user.id ?? null, scopeOf(user).writableBranchIds);
  }

  @RequirePermission(["shift_assignments", "update"])
  @Post("assignments/change")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Change a target's shift from a date",
    description:
      "The current assignment ends the day before and a new one starts, in one step. The old assignment is kept, so the past stays on record.",
  })
  changeAssignment(@CurrentUser() user: UserResponseDto, @Body() dto: ChangeAssignmentDto) {
    return this.assignmentsService.change(this.orgId(user), dto, user.id ?? null, scopeOf(user).writableBranchIds);
  }

  @RequirePermission(["shift_assignments", "read"])
  @Get("roster")
  @ApiOperation({
    summary: "Locked day-by-day record of an employee's shifts",
    description:
      "What applied on each finished day (shift, hours, breaks, weekend/holiday), exactly as recorded. It never changes after the day is locked.",
  })
  rosterHistory(@CurrentUser() user: UserResponseDto, @Query() query: RosterHistoryQueryDto) {
    return this.roster.history(
      this.orgId(user),
      query.employeeId,
      query.from,
      query.to,
      scopeOf(user).branchIds
    );
  }

  @RequirePermission(["shift_assignments", "update"])
  @Post("roster/lock")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Lock every finished day now",
    description: "Normally done nightly and before any edit. Safe to repeat: days already locked are skipped.",
  })
  async lockRoster(@CurrentUser() user: UserResponseDto) {
    const orgId = this.orgId(user);
    const through = await this.roster.yesterday(orgId);
    const result = await this.roster.lockThrough(orgId, through);
    return { lockedThrough: through, ...result };
  }

  @RequirePermission(["shift_assignments", "delete"])
  @Delete("assignments/:id")
  @ApiOperation({
    summary: "Remove a shift assignment that has not started yet",
    description:
      "An assignment that has already been in effect is kept for payroll history and cannot be removed: end it or change the shift from a date instead.",
  })
  removeAssignment(@CurrentUser() user: UserResponseDto, @Param("id", idPipe) id: string) {
    return this.assignmentsService.remove(this.orgId(user), id, user.id ?? null, scopeOf(user).writableBranchIds);
  }

  // Shifts
  @RequirePermission(["shifts", "read"])
  @Get()
  @ApiOperation({ summary: "List shifts with their weeks / weekdays" })
  listShifts(@CurrentUser() user: UserResponseDto) {
    return this.shiftsService.listShifts(this.orgId(user));
  }

  @RequirePermission(["shifts", "create"])
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: "Create a shift",
    description:
      "WEEKLY holds week numbers 1-5 only; DAILY holds weekdays 0 (Sun) to 6 (Sat) only. A night shift counts for the day it starts.",
  })
  createShift(@CurrentUser() user: UserResponseDto, @Body() dto: CreateShiftDto) {
    return this.shiftsService.createShift(this.orgId(user), dto, user.id ?? null);
  }

  @RequirePermission(["shifts", "update"])
  @Patch(":id")
  @ApiOperation({ summary: "Edit a shift" })
  async updateShift(
    @CurrentUser() user: UserResponseDto,
    @Param("id", idPipe) id: string,
    @Body() dto: UpdateShiftDto
  ) {
    const orgId = this.orgId(user);
    // Changing weeks/days must not create a clash with the shifts already assigned to the same people.
    await this.assignmentsService.assertShiftEditAllowed(orgId, id, dto);
    return this.shiftsService.updateShift(orgId, id, dto, user.id ?? null);
  }

  @RequirePermission(["shifts", "delete"])
  @Delete(":id")
  @ApiOperation({ summary: "Delete a shift" })
  removeShift(@CurrentUser() user: UserResponseDto, @Param("id", idPipe) id: string) {
    return this.shiftsService.removeShift(this.orgId(user), id, user.id ?? null);
  }
}
