import { Body, Controller, Get, Put, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { RequirePermission } from "../../common/decorators/access.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { GymRulesDto, WhatsAppLogQueryDto, WhatsAppSettingsDto } from "./gym-settings.dto";
import { GymSettingsService } from "./gym-settings.service";

@ApiTags("Gym settings")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller()
export class GymSettingsController {
  constructor(private readonly settings: GymSettingsService) {}

  @Get("gym-settings")
  @RequirePermission(["settings", "read"])
  @ApiOperation({ summary: "Rules for members and memberships" })
  rules(@CurrentUser() user: UserResponseDto) {
    return this.settings.rules(user);
  }

  @Put("gym-settings")
  @RequirePermission(["settings", "update"])
  @ApiOperation({ summary: "Save the rules (needs Everyone access)" })
  saveRules(@CurrentUser() user: UserResponseDto, @Body() dto: GymRulesDto) {
    return this.settings.saveRules(user, dto);
  }

  @Get("whatsapp-settings")
  @RequirePermission(["whatsapp", "read"])
  @ApiOperation({ summary: "WhatsApp gateway, reminder times and message texts (the API key is never returned)" })
  whatsapp(@CurrentUser() user: UserResponseDto) {
    return this.settings.whatsapp(user);
  }

  @Get("whatsapp-settings/messages")
  @RequirePermission(["whatsapp", "read"])
  @ApiOperation({ summary: "The WhatsApp messages the system sent or tried to send (paged, newest first)" })
  whatsappLog(@CurrentUser() user: UserResponseDto, @Query() q: WhatsAppLogQueryDto) {
    return this.settings.whatsappLog(user, q);
  }

  @Put("whatsapp-settings")
  @RequirePermission(["whatsapp", "update"])
  @ApiOperation({ summary: "Save the WhatsApp setup (needs Everyone access)" })
  saveWhatsapp(@CurrentUser() user: UserResponseDto, @Body() dto: WhatsAppSettingsDto) {
    return this.settings.saveWhatsapp(user, dto);
  }
}
