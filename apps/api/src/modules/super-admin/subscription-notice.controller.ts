import { Controller, Get, UnauthorizedException, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { company_subscriptions, organizations, eq } from "@biometric/db";
import { Role, expiryAction, localDateOf } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequireRoles } from "../../common/decorators/access.decorator";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { asExpiryItem } from "./subscription-expiry.service";

/** What a company administrator is told inside the app about their own subscription. */
@ApiTags("Authentication")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("subscription")
export class SubscriptionNoticeController {
  constructor(private readonly databaseService: DatabaseService) {}

  @Get("notice")
  @RequireRoles(Role.COMPANY_ADMIN)
  @ApiOperation({ summary: "A warning when the company's subscription ends within 14 days; null otherwise" })
  async notice(@CurrentUser() user: UserResponseDto) {
    if (!user.organizationId) throw new UnauthorizedException("No active organization context.");
    const db = this.databaseService.db;
    const [company] = await db
      .select({ timeZone: organizations.default_timezone })
      .from(organizations)
      .where(eq(organizations.id, user.organizationId));
    const rows = await db.select().from(company_subscriptions).where(eq(company_subscriptions.organization_id, user.organizationId));
    const action = expiryAction(rows.map(asExpiryItem), localDateOf(new Date(), company?.timeZone || "Asia/Dubai"));
    return {
      notice:
        action?.kind === "warn"
          ? { planName: action.subscription.planName, endsOn: action.subscription.endsOn, daysLeft: action.daysLeft }
          : null,
    };
  }
}
