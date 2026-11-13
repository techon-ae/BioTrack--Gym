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
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import type { Request } from "express";
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { scopeOf } from "../../common/scope/scope-filter";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequirePermission } from "../../common/decorators/access.decorator";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { PunchesService } from "./punches.service";
import { WebClockService } from "./web-clock.service";
import { WebClockDto } from "./dto/web-clock.dto";

@ApiTags("Punch Collection")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("punches")
export class PunchesController {
  constructor(
    private readonly punchesService: PunchesService,
    private readonly webClock: WebClockService,
  ) {}

  /** The signed-in person's employee id, or 403 when the login is not linked to one. */
  private self(user: UserResponseDto) {
    if (!user.organizationId) throw new UnauthorizedException("No active organization context.");
    if (!user.employeeId) throw new ForbiddenException("Your account is not linked to an employee record.");
    return { organizationId: user.organizationId, employeeId: user.employeeId };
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
  @ApiOperation({
    summary: "Punch from the app (web clock-in)",
    description:
      "Allowed by the person's rule set (web_punch). BRANCH_AREA checks the reported location against the branch area; office IPs are checked when set. The server's time is used.",
  })
  clock(@CurrentUser() user: UserResponseDto, @Body() dto: WebClockDto, @Req() req: Request) {
    const me = this.self(user);
    return this.webClock.clock(me.organizationId, user.id, me.employeeId, dto, {
      ip: req.ip ?? null,
      userAgent: req.headers["user-agent"] ?? null,
    });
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
  ) {
    if (!user.organizationId) throw new UnauthorizedException("No active organization context.");
    return this.punchesService.list(
      user.organizationId,
      { branchId, employeeId, from, to },
      scopeOf(user),
      Number(page),
      Number(pageSize),
    );
  }
}
