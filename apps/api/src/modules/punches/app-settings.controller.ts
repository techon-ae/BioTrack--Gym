import { Body, Controller, Get, Put, UseGuards } from "@nestjs/common";
import { ApiOperation, ApiProperty, ApiTags } from "@nestjs/swagger";
import { IsBoolean } from "class-validator";
import { audit_logs, organizations, eq } from "@biometric/db";
import { Role } from "@biometric/shared";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequireRoles } from "../../common/decorators/access.decorator";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { DatabaseService } from "../../database/database.service";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import type { UserResponseDto } from "../auth/dto/user-response.dto";

class AppPunchSettingsDto {
  @ApiProperty()
  @IsBoolean()
  remarkRequired: boolean;
}

/** Company-wide choices for punching from the phone app. */
@ApiTags("Punches")
@Controller("app-punch-settings")
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AppPunchSettingsController {
  constructor(private readonly databaseService: DatabaseService) {}

  @Get()
  @RequireRoles(Role.COMPANY_ADMIN)
  @ApiOperation({ summary: "Settings for app punches" })
  async get(@CurrentUser() user: UserResponseDto) {
    const [org] = await this.databaseService.db
      .select({ remarkRequired: organizations.web_punch_remark_required })
      .from(organizations)
      .where(eq(organizations.id, user.organizationId!));
    return { remarkRequired: org?.remarkRequired ?? false };
  }

  @Put()
  @RequireRoles(Role.COMPANY_ADMIN)
  @ApiOperation({ summary: "Change the settings for app punches" })
  async save(@CurrentUser() user: UserResponseDto, @Body() dto: AppPunchSettingsDto) {
    await this.databaseService.db.transaction(async (tx) => {
      await tx
        .update(organizations)
        .set({ web_punch_remark_required: dto.remarkRequired, updated_at: new Date() })
        .where(eq(organizations.id, user.organizationId!));
      await tx.insert(audit_logs).values({
        organization_id: user.organizationId!,
        user_id: user.id,
        action: "APP_PUNCH_SETTINGS_CHANGED",
        entity: "organizations",
        entity_id: user.organizationId!,
        details: { remarkRequired: dto.remarkRequired },
      });
    });
    return this.get(user);
  }
}
