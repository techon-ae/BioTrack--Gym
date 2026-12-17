import { Body, Controller, Get, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { RequirePermission } from "../../common/decorators/access.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { DayPassDto, DayPassListQueryDto } from "./dto/day-pass.dto";
import { DayPassService } from "./day-pass.service";

/** Single-time entry: one visit sold at the desk. */
@ApiTags("Sales")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("day-pass")
export class DayPassController {
  constructor(private readonly dayPass: DayPassService) {}

  @Get("list")
  @RequirePermission(["pos", "read"], ["invoices", "read"])
  @ApiOperation({ summary: "Single entries in the dates, with totals per payment method" })
  list(@CurrentUser() user: UserResponseDto, @Query() q: DayPassListQueryDto) {
    return this.dayPass.list(user, q);
  }

  @Get()
  @RequirePermission(["pos", "create"])
  @ApiOperation({ summary: "The last single entry fee, to fill the form" })
  fee(@CurrentUser() user: UserResponseDto) {
    return this.dayPass.fee(user);
  }

  @Post()
  @RequirePermission(["pos", "create"])
  @ApiOperation({ summary: "Sell one visit, paid in full now; a shop sale of the Single entry service" })
  sell(@CurrentUser() user: UserResponseDto, @Body() dto: DayPassDto) {
    return this.dayPass.sell(user, dto);
  }
}
