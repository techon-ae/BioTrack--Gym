import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Body,
  Get,
  Post,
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
import { PunchesService, VERIFY_MODES } from "./punches.service";
import { CheckinsService } from "./checkins.service";
import { optionPaging } from "../../common/utils/option-paging";
import { ManualPunchDto } from "./dto/manual-punch.dto";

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
    private readonly checkins: CheckinsService,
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

  @Get("live")
  @RequirePermission(["punches", "read"])
  @ApiOperation({ summary: "Live monitor: the latest visitors with balance, memberships and whether they may come in" })
  live(@CurrentUser() user: UserResponseDto, @Query("branchId") branchId?: string, @Query("count") count?: string) {
    return this.checkins.live(user, branchId && /^[0-9a-f-]{36}$/i.test(branchId) ? branchId : undefined, Number(count) || 8);
  }

  @Get("member-options")
  @RequirePermission(["punches", "create"])
  @ApiOperation({ summary: "Members to add a manual check-in for (search by name, code or mobile, paged with page and pageSize)" })
  memberOptions(
    @CurrentUser() user: UserResponseDto,
    @Query("search") search?: string,
    @Query("page") page?: string,
    @Query("pageSize") pageSize?: string
  ) {
    return this.checkins.memberOptions(user, search, optionPaging(page, pageSize, 20));
  }

  @Post("manual")
  @RequirePermission(["punches", "create"])
  @ApiOperation({ summary: "Manual entrance: add a check-in by hand for a member" })
  manual(@CurrentUser() user: UserResponseDto, @Body() dto: ManualPunchDto) {
    return this.checkins.addManual(user, dto);
  }

  @Get("mine")
  @ApiOperation({ summary: "List the signed-in member's own punches (paged, newest first)" })
  mine(
    @CurrentUser() user: UserResponseDto,
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("page") page?: string,
    @Query("pageSize") pageSize?: string,
  ) {
    if (!user.organizationId) throw new UnauthorizedException("No active organization context.");
    if (!user.memberId) {
      throw new ForbiddenException("Your account is not linked to a member record.");
    }
    return this.punchesService.list(
      user.organizationId,
      { memberId: user.memberId, from, to },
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
    @Query("memberId") memberId?: string,
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("page") page?: string,
    @Query("pageSize") pageSize?: string,
    @Query("fromDay") fromDay?: string,
    @Query("toDay") toDay?: string,
    @Query("search") search?: string,
    @Query("deviceId") deviceId?: string,
    @Query("verifyMode") verifyMode?: string,
    @Query("source") source?: string,
    @Query("matched") matched?: string,
  ) {
    if (verifyMode && !VERIFY_MODES.includes(verifyMode)) throw new BadRequestException("Choose a verify type: face, fingerprint, password, card or other.");
    if (!user.organizationId) throw new UnauthorizedException("No active organization context.");
    return this.punchesService.list(
      user.organizationId,
      {
        branchId,
        memberId,
        from,
        to,
        fromDay: day(fromDay),
        toDay: day(toDay),
        search,
        deviceId,
        verifyMode,
        source,
        matched: matched === "true" ? true : matched === "false" ? false : undefined,
      },
      scopeOf(user),
      Number(page),
      Number(pageSize),
    );
  }
}
