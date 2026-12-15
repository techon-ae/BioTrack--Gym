import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { RequirePermission } from "../../common/decorators/access.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { AccessControlService } from "./access-control.service";
import { AreasService } from "./areas.service";
import { DoorsService } from "./doors.service";
import { TimezonesService } from "./timezones.service";
import {
  AccessSettingsDto, AccessTimezoneDto, AreaDto, AreaListQueryDto, DoorDto, DoorListQueryDto, ExportTimezonesDto, OpenDoorDto,
} from "./dto/access-control.dto";

const Id = () => Param("id", ParseUUIDPipe);

/**
 * Areas, doors and access hours, and the rule that door access follows a member's plan. The lists
 * are also readable with the devices right, since the device and plan forms need them.
 */
@ApiTags("Doors & access")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller()
export class AccessControlController {
  constructor(
    private readonly areas: AreasService,
    private readonly doors: DoorsService,
    private readonly timezones: TimezonesService,
    private readonly access: AccessControlService
  ) {}

  // Areas
  @Get("areas")
  @RequirePermission(["areas", "read"], ["devices", "read"], ["doors", "read"])
  @ApiOperation({ summary: "Areas: zones inside a branch" })
  listAreas(@CurrentUser() user: UserResponseDto, @Query() q: AreaListQueryDto) {
    return this.areas.list(user, q);
  }

  @Post("areas")
  @RequirePermission(["areas", "create"])
  createArea(@CurrentUser() user: UserResponseDto, @Body() dto: AreaDto) {
    return this.areas.save(user, null, dto);
  }

  @Put("areas/:id")
  @RequirePermission(["areas", "update"])
  updateArea(@CurrentUser() user: UserResponseDto, @Id() id: string, @Body() dto: AreaDto) {
    return this.areas.save(user, id, dto);
  }

  @Delete("areas/:id")
  @RequirePermission(["areas", "delete"])
  @ApiOperation({ summary: "Delete an area; its doors and devices keep no area" })
  removeArea(@CurrentUser() user: UserResponseDto, @Id() id: string) {
    return this.areas.remove(user, id);
  }

  // Doors
  @Get("doors")
  @RequirePermission(["doors", "read"], ["subscription_plans", "read"], ["devices", "read"])
  @ApiOperation({ summary: "Doors with their device, area, passback side and hours" })
  listDoors(@CurrentUser() user: UserResponseDto, @Query() q: DoorListQueryDto) {
    return this.doors.list(user, q);
  }

  @Post("doors")
  @RequirePermission(["doors", "create"])
  createDoor(@CurrentUser() user: UserResponseDto, @Body() dto: DoorDto) {
    return this.doors.save(user, null, dto);
  }

  @Put("doors/:id")
  @RequirePermission(["doors", "update"])
  updateDoor(@CurrentUser() user: UserResponseDto, @Id() id: string, @Body() dto: DoorDto) {
    return this.doors.save(user, id, dto);
  }

  @Delete("doors/:id")
  @RequirePermission(["doors", "delete"])
  @ApiOperation({ summary: "Delete a door no plan uses" })
  removeDoor(@CurrentUser() user: UserResponseDto, @Id() id: string) {
    return this.doors.remove(user, id);
  }

  @Post("doors/:id/open")
  @HttpCode(HttpStatus.OK)
  @RequirePermission(["doors", "update"])
  @ApiOperation({ summary: "Open a door now through its terminal" })
  openDoor(@CurrentUser() user: UserResponseDto, @Id() id: string, @Body() dto: OpenDoorDto) {
    return this.doors.open(user, id, dto);
  }

  // Access time zones
  @Get("access-timezones")
  @RequirePermission(["timezones", "read"], ["subscription_plans", "read"], ["doors", "read"])
  @ApiOperation({ summary: "Access hours" })
  listTimezones(@CurrentUser() user: UserResponseDto) {
    return this.timezones.list(user);
  }

  @Post("access-timezones")
  @RequirePermission(["timezones", "create"])
  createTimezone(@CurrentUser() user: UserResponseDto, @Body() dto: AccessTimezoneDto) {
    return this.timezones.save(user, null, dto);
  }

  @Post("access-timezones/export")
  @HttpCode(HttpStatus.OK)
  @RequirePermission(["timezones", "update"])
  @ApiOperation({ summary: "Send access hours to the devices the server connects to" })
  exportTimezones(@CurrentUser() user: UserResponseDto, @Body() dto: ExportTimezonesDto) {
    return this.timezones.exportToDevices(user, dto);
  }

  @Put("access-timezones/:id")
  @RequirePermission(["timezones", "update"])
  updateTimezone(@CurrentUser() user: UserResponseDto, @Id() id: string, @Body() dto: AccessTimezoneDto) {
    return this.timezones.save(user, id, dto);
  }

  @Delete("access-timezones/:id")
  @RequirePermission(["timezones", "delete"])
  @ApiOperation({ summary: "Delete access hours no plan or door uses" })
  removeTimezone(@CurrentUser() user: UserResponseDto, @Id() id: string) {
    return this.timezones.remove(user, id);
  }

  // The rule
  @Get("access-control/settings")
  @RequirePermission(["doors", "read"], ["devices", "read"])
  @ApiOperation({ summary: "Whether door access follows the member's plan" })
  settings(@CurrentUser() user: UserResponseDto) {
    return this.access.settings(user);
  }

  @Put("access-control/settings")
  @RequirePermission(["doors", "update"])
  @ApiOperation({ summary: "Turn the 'door access follows the plan' rule on or off (needs Everyone access)" })
  saveSettings(@CurrentUser() user: UserResponseDto, @Body() dto: AccessSettingsDto) {
    return this.access.saveSettings(user, dto.followsPlan);
  }

  @Get("access-control/members/:id")
  @RequirePermission(["doors", "read"], ["memberships", "read"])
  @ApiOperation({ summary: "What a member can open at each terminal of their branch, and why not" })
  memberAccess(@CurrentUser() user: UserResponseDto, @Id() id: string) {
    return this.access.memberAccess(user, id);
  }
}
