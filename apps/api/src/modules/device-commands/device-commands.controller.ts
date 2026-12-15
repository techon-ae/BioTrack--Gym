import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { RequirePermission } from "../../common/decorators/access.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { RunDeviceCommandDto } from "./dto/device-commands.dto";
import { DeviceCommandsService } from "./device-commands.service";

/** Commands sent from the website to a terminal, and the list of what was sent. */
@ApiTags("Devices & Hardware (Area D)")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("devices")
export class DeviceCommandsController {
  constructor(private readonly commands: DeviceCommandsService) {}

  @Post("sync-members")
  @HttpCode(HttpStatus.OK)
  @RequirePermission(["devices", "update"])
  @ApiOperation({ summary: "Send the members to every device in reach (new ones added, plan rules applied)" })
  syncMembers(@CurrentUser() user: UserResponseDto) {
    return this.commands.syncMembers(user);
  }

  @Get(":id/commands")
  @RequirePermission(["devices", "read"])
  @ApiOperation({ summary: "The last commands sent to a device and what came of them" })
  history(@CurrentUser() user: UserResponseDto, @Param("id", ParseUUIDPipe) id: string) {
    return this.commands.history(user, id);
  }

  @Post(":id/commands")
  @HttpCode(HttpStatus.OK)
  @RequirePermission(["devices", "update"])
  @ApiOperation({
    summary: "Send a command to a device",
    description:
      "kind is REBOOT, INFO, OPEN_DOOR, ENROLL, CUSTOM, IMPORT_USERS, IMPORT_LOGS, CLEAR_ATTENDANCE, CLEAR_ALL or EDIT_LICENSE (IMPORT_FACES, IMPORT_FINGERPRINTS and CLEAR_PHOTOS are refused). A terminal the server connects to answers at once; a push terminal takes it on its next poll. Erasing needs confirm: true. CUSTOM needs Everyone access.",
  })
  run(@CurrentUser() user: UserResponseDto, @Param("id", ParseUUIDPipe) id: string, @Body() dto: RunDeviceCommandDto) {
    return this.commands.run(user, id, dto);
  }
}
