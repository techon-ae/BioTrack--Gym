import { BadRequestException, Body, Controller, Get, HttpCode, HttpStatus, Param, ParseIntPipe, ParseUUIDPipe, Patch, Post, Put, Query, UnauthorizedException, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequirePermission } from "../../common/decorators/access.decorator";
import { scopeOf } from "../../common/scope/scope-filter";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { LeaveService } from "./leave.service";
import { CreateLeaveAdjustmentDto, CreateLeaveTypeDto, LeaveBalanceQueryDto, SaveLeavePoliciesDto, UpdateLeaveTypeDto } from "./dto";

const idPipe = new ParseUUIDPipe({ exceptionFactory: () => new BadRequestException("Invalid id.") });
const orgOf = (user: UserResponseDto): string => {
  if (!user.organizationId) throw new UnauthorizedException("User does not belong to an active company context.");
  return user.organizationId;
};

@ApiTags("Leave balances")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("leave")
export class LeaveController {
  constructor(private readonly leave: LeaveService) {}

  @Get("types")
  @ApiOperation({ summary: "The company's own leave types (the built-in ones are always there)" })
  types(@CurrentUser() user: UserResponseDto) {
    return this.leave.customTypes(orgOf(user));
  }

  @Post("types")
  @RequirePermission(["leave_requests", "update"])
  @ApiOperation({ summary: "Add a leave type (accounts that see the whole company only)" })
  createType(@CurrentUser() user: UserResponseDto, @Body() dto: CreateLeaveTypeDto) {
    return this.leave.createType(orgOf(user), scopeOf(user), user.id, dto.name);
  }

  @Patch("types/:id")
  @RequirePermission(["leave_requests", "update"])
  @ApiOperation({ summary: "Switch a leave type on or off" })
  updateType(@CurrentUser() user: UserResponseDto, @Param("id", idPipe) id: string, @Body() dto: UpdateLeaveTypeDto) {
    return this.leave.setTypeActive(orgOf(user), scopeOf(user), user.id, id, dto.isActive);
  }

  @Get("mine")
  @ApiOperation({ summary: "My own leave balance for a year (default this year)" })
  mine(@CurrentUser() user: UserResponseDto, @Query() q: LeaveBalanceQueryDto) {
    return this.leave.mine(orgOf(user), user.employeeId ?? null, q.year);
  }

  @Get("policies")
  @RequirePermission(["leave_requests", "read"])
  @ApiOperation({ summary: "Days per year for each leave type (null: no allowance)" })
  policies(@CurrentUser() user: UserResponseDto) {
    return this.leave.policies(orgOf(user));
  }

  @Put("policies")
  @RequirePermission(["leave_requests", "update"])
  @ApiOperation({ summary: "Save the leave allowances (accounts that see the whole company only)" })
  savePolicies(@CurrentUser() user: UserResponseDto, @Body() dto: SaveLeavePoliciesDto) {
    return this.leave.savePolicies(orgOf(user), scopeOf(user), user.id, dto.items);
  }

  @Get("balances")
  @RequirePermission(["leave_requests", "read"])
  @ApiOperation({ summary: "Leave balances of the people in my data access (paged)" })
  balances(@CurrentUser() user: UserResponseDto, @Query() q: LeaveBalanceQueryDto) {
    return this.leave.balances(orgOf(user), scopeOf(user), q);
  }

  @Get("adjustments/:employeeId/:year")
  @RequirePermission(["leave_requests", "read"])
  @ApiOperation({ summary: "Days added or taken away for one person in one year" })
  adjustments(
    @CurrentUser() user: UserResponseDto,
    @Param("employeeId", idPipe) employeeId: string,
    @Param("year", ParseIntPipe) year: number
  ) {
    return this.leave.adjustments(orgOf(user), scopeOf(user), employeeId, year);
  }

  @Post("adjustments")
  @RequirePermission(["leave_requests", "update"])
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "Add or take away leave days for one person, type and year (with a reason)" })
  adjust(@CurrentUser() user: UserResponseDto, @Body() dto: CreateLeaveAdjustmentDto) {
    return this.leave.adjust(orgOf(user), scopeOf(user), { userId: user.id, employeeId: user.employeeId }, dto);
  }
}
