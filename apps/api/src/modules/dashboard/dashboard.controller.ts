import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { RequirePermission } from "../../common/decorators/access.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { GymDashboardQueryDto } from "./dashboard.dto";
import { DashboardService } from "./dashboard.service";

/** Each card of the answer is left out (null) when the account lacks the right behind it. */
@ApiTags("Dashboard")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("dashboard")
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get("gym")
  @RequirePermission(["memberships", "read"], ["invoices", "read"], ["pos", "read"], ["stock_invoices", "read"], ["products", "read"], ["punches", "read"])
  @ApiOperation({ summary: "Gym dashboard: sales, balances, active and expiring members, check-ins, low stock" })
  gym(@CurrentUser() user: UserResponseDto, @Query() q: GymDashboardQueryDto) {
    return this.dashboard.gym(user, q);
  }
}
