import { Controller, Get, UnauthorizedException, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { organizations, eq } from "@biometric/db";
import { Role, daysUntil, localDateOf, validityStatus } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequireRoles } from "../../common/decorators/access.decorator";
import type { UserResponseDto } from "../auth/dto/user-response.dto";

/** What a company administrator is told inside the app about the company's end date. */
@ApiTags("Authentication")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("expiry")
export class ExpiryNoticeController {
  constructor(private readonly databaseService: DatabaseService) {}

  @Get("notice")
  @RequireRoles(Role.COMPANY_ADMIN)
  @ApiOperation({ summary: "A warning when the company's access ends within 14 days; null otherwise" })
  async notice(@CurrentUser() user: UserResponseDto) {
    if (!user.organizationId) throw new UnauthorizedException("No active organization context.");
    const [company] = await this.databaseService.db
      .select({ validUntil: organizations.valid_until, timeZone: organizations.default_timezone })
      .from(organizations)
      .where(eq(organizations.id, user.organizationId));
    const today = localDateOf(new Date(), company?.timeZone || "Asia/Dubai");
    const validUntil = company?.validUntil ?? null;
    return {
      notice:
        validUntil && validityStatus(validUntil, today) === "EXPIRING" ? { validUntil, daysLeft: daysUntil(validUntil, today) } : null,
    };
  }
}
