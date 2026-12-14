import {
  Controller,
  ForbiddenException,
  Get,
  Query,
  Sse,
  UnauthorizedException,
  UseGuards,
  type MessageEvent,
} from "@nestjs/common";
import { SkipThrottle } from "@nestjs/throttler";
import { asyncScheduler, filter, interval, map, merge, takeUntil, throttleTime, timer, type Observable } from "rxjs";
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { scopeOf } from "../../common/scope/scope-filter";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequirePermission } from "../../common/decorators/access.decorator";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { PunchEventsService } from "./punch-events.service";
import { PunchesService } from "./punches.service";

/** A "YYYY-MM-DD" query value that is a real date, else nothing. */
const day = (value?: string) =>
  value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().startsWith(value)
    ? value
    : undefined;

@ApiTags("Punch Collection")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("punches")
export class PunchesController {
  constructor(
    private readonly punchesService: PunchesService,
    private readonly punchEvents: PunchEventsService,
  ) {}

  /**
   * Live stream: a "punch" message whenever new punches are saved for my company. It carries no
   * data; the page then refetches its own list through the normal, permission-checked route.
   * The stream ends after 15 minutes and the browser reconnects, which checks the login again.
   */
  @Sse("stream")
  @SkipThrottle()
  @ApiOperation({ summary: "Live stream: tells the page when new punches arrived" })
  stream(@CurrentUser() user: UserResponseDto): Observable<MessageEvent> {
    if (!user.organizationId) throw new UnauthorizedException("No active organization context.");
    const orgId = user.organizationId;
    const changes = this.punchEvents.events$.pipe(
      filter((e) => e.orgId === orgId),
      throttleTime(500, asyncScheduler, { leading: true, trailing: true }),
      map((): MessageEvent => ({ type: "punch", data: {} }))
    );
    const heartbeat = interval(25_000).pipe(map((): MessageEvent => ({ type: "ping", data: {} })));
    return merge(changes, heartbeat).pipe(takeUntil(timer(15 * 60_000)));
  }

  @Get("today")
  @RequirePermission(["punches", "read"])
  @ApiOperation({ summary: "Today's punch count, people who punched, and the latest punches (dashboard)" })
  today(@CurrentUser() user: UserResponseDto, @Query("branchId") branchId?: string) {
    if (!user.organizationId) throw new UnauthorizedException("No active organization context.");
    return this.punchesService.today(user.organizationId, branchId, scopeOf(user));
  }

  @Get("mine")
  @ApiOperation({ summary: "List the signed-in employee's own punches (paged, newest first)" })
  mine(
    @CurrentUser() user: UserResponseDto,
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("page") page?: string,
    @Query("pageSize") pageSize?: string,
  ) {
    if (!user.organizationId) throw new UnauthorizedException("No active organization context.");
    if (!user.employeeId) {
      throw new ForbiddenException("Your account is not linked to an employee record.");
    }
    return this.punchesService.list(
      user.organizationId,
      { employeeId: user.employeeId, from, to },
      null,
      Number(page),
      Number(pageSize),
    );
  }

  @Get()
  @RequirePermission(["punches", "read"])
  @ApiOperation({ summary: "List collected punches (paged, newest first)" })
  list(
    @CurrentUser() user: UserResponseDto,
    @Query("branchId") branchId?: string,
    @Query("employeeId") employeeId?: string,
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("page") page?: string,
    @Query("pageSize") pageSize?: string,
    @Query("fromDay") fromDay?: string,
    @Query("toDay") toDay?: string,
  ) {
    if (!user.organizationId) throw new UnauthorizedException("No active organization context.");
    return this.punchesService.list(
      user.organizationId,
      { branchId, employeeId, from, to, fromDay: day(fromDay), toDay: day(toDay) },
      scopeOf(user),
      Number(page),
      Number(pageSize),
    );
  }
}
