import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Req,
  Sse,
  UnauthorizedException,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
  type MessageEvent,
} from "@nestjs/common";
import { FileFieldsInterceptor } from "@nestjs/platform-express";
import { SkipThrottle, Throttle } from "@nestjs/throttler";
import { asyncScheduler, filter, interval, map, merge, takeUntil, throttleTime, timer, type Observable } from "rxjs";
import type { Request } from "express";
import { FACE_PICTURE_MAX_BYTES } from "@biometric/shared";
import type { UploadedImage } from "../../common/utils/image-type";
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { scopeOf } from "../../common/scope/scope-filter";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequirePermission } from "../../common/decorators/access.decorator";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { PunchEventsService } from "./punch-events.service";
import { PunchesService } from "./punches.service";
import { WebClockService } from "./web-clock.service";
import { WebClockDto } from "./dto/web-clock.dto";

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
    private readonly webClock: WebClockService,
    private readonly punchEvents: PunchEventsService,
  ) {}

  /** The signed-in person's employee id, or 403 when the login is not linked to one. */
  private self(user: UserResponseDto) {
    if (!user.organizationId) throw new UnauthorizedException("No active organization context.");
    if (!user.employeeId) throw new ForbiddenException("Your account is not linked to an employee record.");
    return { organizationId: user.organizationId, employeeId: user.employeeId };
  }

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

  @Get("mine/clock")
  @ApiOperation({ summary: "Whether the signed-in employee may punch from the app, and what the button offers next" })
  clockStatus(@CurrentUser() user: UserResponseDto) {
    const me = this.self(user);
    return this.webClock.status(me.organizationId, me.employeeId);
  }

  @Post("mine/clock")
  @HttpCode(HttpStatus.CREATED)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @UseInterceptors(FileFieldsInterceptor([{ name: "selfie", maxCount: 1 }], { limits: { fileSize: FACE_PICTURE_MAX_BYTES, files: 1 } }))
  @ApiOperation({
    summary: "Punch from the app (web clock-in)",
    description:
      "Allowed by the person's rule set (web_punch). BRANCH_AREA checks the reported location against the branch area; office IPs are checked when set. When the company checks faces, send a form with the picture selfie. The server's time is used.",
  })
  clock(
    @CurrentUser() user: UserResponseDto,
    @Body() dto: WebClockDto,
    @Req() req: Request,
    @UploadedFiles() files?: { selfie?: UploadedImage[] }
  ) {
    const me = this.self(user);
    return this.webClock.clock(
      me.organizationId,
      user.id,
      me.employeeId,
      dto,
      { ip: req.ip ?? null, userAgent: req.headers["user-agent"] ?? null },
      { selfie: files?.selfie?.[0] }
    );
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
    @Query("source") source?: string,
    @Query("fromDay") fromDay?: string,
    @Query("toDay") toDay?: string,
  ) {
    if (!user.organizationId) throw new UnauthorizedException("No active organization context.");
    return this.punchesService.list(
      user.organizationId,
      { branchId, employeeId, from, to, appOnly: source === "WEB", fromDay: day(fromDay), toDay: day(toDay) },
      scopeOf(user),
      Number(page),
      Number(pageSize),
    );
  }
}
