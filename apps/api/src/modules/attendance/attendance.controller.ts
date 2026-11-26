import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequirePermission, RequireRoles } from "../../common/decorators/access.decorator";
import { Role } from "@biometric/shared";
import { scopeOf } from "../../common/scope/scope-filter";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { AttendanceService } from "./attendance.service";
import { AttendanceFiltersService } from "./attendance-filters.service";
import { AttendanceLockDto, DayQueryDto, ListAttendanceQueryDto, MyDayQueryDto, OverviewQueryDto, RecalculateDayDto, RecalculateRangeDto } from "./dto";

const orgOf = (user: UserResponseDto): string => {
  if (!user.organizationId) throw new UnauthorizedException("No active organization context.");
  return user.organizationId;
};

@ApiTags("Attendance")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("attendance")
export class AttendanceController {
  constructor(
    private readonly attendance: AttendanceService,
    private readonly filters: AttendanceFiltersService
  ) {}

  @Get("lock")
  @ApiOperation({ summary: "The attendance lock: lock day and the first day still open" })
  lock(@CurrentUser() user: UserResponseDto) {
    return this.attendance.lock(orgOf(user));
  }

  @Put("lock")
  @RequireRoles(Role.COMPANY_ADMIN)
  @ApiOperation({ summary: "Set the lock day (company admin): from that day of each month the month before is closed" })
  setLock(@CurrentUser() user: UserResponseDto, @Body() dto: AttendanceLockDto) {
    return this.attendance.setLock(orgOf(user), user.id, dto.lockDay ?? null);
  }

  @Get("mine")
  @ApiOperation({ summary: "The signed-in employee's own days" })
  mine(@CurrentUser() user: UserResponseDto, @Query() q: ListAttendanceQueryDto) {
    const org = orgOf(user);
    if (!user.employeeId) throw new ForbiddenException("Your account is not linked to an employee record.");
    return this.attendance.list(org, null, { ...q, employeeId: user.employeeId, branchId: undefined, departmentId: undefined });
  }

  @Get("mine/day")
  @ApiOperation({ summary: "How one of my own days was worked out" })
  myDay(@CurrentUser() user: UserResponseDto, @Query() q: MyDayQueryDto) {
    const org = orgOf(user);
    if (!user.employeeId) throw new ForbiddenException("Your account is not linked to an employee record.");
    return this.attendance.dayCheck(org, null, user.employeeId, q.date);
  }

  @Get()
  @RequirePermission(["daily_attendance", "read"])
  @ApiOperation({ summary: "Saved daily attendance in a date range (paged, newest first)" })
  list(@CurrentUser() user: UserResponseDto, @Query() q: ListAttendanceQueryDto) {
    return this.attendance.list(orgOf(user), scopeOf(user), q);
  }

  @Get("overview")
  @RequirePermission(["daily_attendance", "read"])
  @ApiOperation({ summary: "Daily totals for a range, and the last day per department (dashboard charts)" })
  overview(@CurrentUser() user: UserResponseDto, @Query() q: OverviewQueryDto) {
    return this.attendance.overview(orgOf(user), scopeOf(user), q);
  }

  @Get("day")
  @RequirePermission(["daily_attendance", "read"])
  @ApiOperation({ summary: "How one day was worked out: saved result, fresh result, steps and punches" })
  day(@CurrentUser() user: UserResponseDto, @Query() q: DayQueryDto) {
    return this.attendance.dayCheck(orgOf(user), scopeOf(user), q.employeeId, q.date);
  }

  @Get("employee-options")
  @RequirePermission(["daily_attendance", "read"])
  @ApiOperation({ summary: "People I can see, for the employee picker (search, max 20)" })
  employeeOptions(@CurrentUser() user: UserResponseDto, @Query("search") search?: string) {
    return this.attendance.employeeOptions(orgOf(user), scopeOf(user), search);
  }

  @Get("departments")
  @RequirePermission(["daily_attendance", "read"])
  @ApiOperation({ summary: "Departments I can see, for the department filter" })
  departments(@CurrentUser() user: UserResponseDto, @Query("branchId", new ParseUUIDPipe({ optional: true })) branchId?: string) {
    return this.filters.departments(orgOf(user), scopeOf(user), branchId);
  }

  @Get("queue")
  @RequirePermission(["daily_attendance", "read"])
  @ApiOperation({ summary: "Days waiting to be recalculated, and days that keep failing" })
  queue(@CurrentUser() user: UserResponseDto) {
    return this.attendance.queueStatus(orgOf(user), scopeOf(user));
  }

  @Post("day/recalculate")
  @RequirePermission(["daily_attendance", "update"])
  @ApiOperation({ summary: "Recalculate one employee-day now and return how it was worked out" })
  recalculateDay(@CurrentUser() user: UserResponseDto, @Body() dto: RecalculateDayDto) {
    return this.attendance.recalculateDay(orgOf(user), scopeOf(user), user.id, dto.employeeId, dto.date);
  }

  @Post("recalculate")
  @RequirePermission(["daily_attendance", "update"])
  @ApiOperation({ summary: "Queue a date range for recalculation (everyone in reach, or one employee, branch or department)" })
  recalculate(@CurrentUser() user: UserResponseDto, @Body() dto: RecalculateRangeDto) {
    return this.attendance.recalculateRange(orgOf(user), scopeOf(user), user.id, dto);
  }
}
