import {
  Controller,
  ForbiddenException,
  Get,
  Query,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { RequirePermission } from "../../common/decorators/access.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { ListAlertLogsQueryDto } from "./dto";
import { AlertsService } from "./alerts.service";

@ApiTags("Alerts (Area E)")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("alerts")
export class AlertsController {
  constructor(private readonly alertsService: AlertsService) {}

  private getScope(user: UserResponseDto): { orgId: string; branchScope: string | null } {
    if (!user.organizationId) {
      throw new UnauthorizedException("User does not belong to an active company context.");
    }
    if (user.role === "BRANCH_ADMIN") {
      if (!user.branchId) {
        throw new ForbiddenException("Branch Admin account is not assigned to a branch.");
      }
      return { orgId: user.organizationId, branchScope: user.branchId };
    }
    return { orgId: user.organizationId, branchScope: null };
  }

  @Get("logs")
  @RequirePermission(["policy_rules", "read"])
  @ApiOperation({
    summary: "List alerts that were sent or tried, newest first",
    description: "Server-paginated. Branch Admins only see alerts about people in their own branch.",
  })
  listLogs(@CurrentUser() user: UserResponseDto, @Query() query: ListAlertLogsQueryDto) {
    const { orgId, branchScope } = this.getScope(user);
    return this.alertsService.listLogs(orgId, branchScope, query);
  }
}
