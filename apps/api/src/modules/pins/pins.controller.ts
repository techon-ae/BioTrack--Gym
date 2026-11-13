import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UnauthorizedException, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequirePermission } from "../../common/decorators/access.decorator";
import { scopeOf } from "../../common/scope/scope-filter";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { AssignUnknownPinDto, ChangePinDto, CheckPinQueryDto, ListPinsQueryDto, SetMachineSyncDto } from "./dto";
import { MachinesService } from "./machines.service";
import { PinsService, type PinActor } from "./pins.service";

const orgOf = (user: UserResponseDto): string => {
  if (!user.organizationId) throw new UnauthorizedException("No active organization context.");
  return user.organizationId;
};

const actorOf = (user: UserResponseDto): PinActor => ({
  organizationId: orgOf(user),
  userId: user.id,
  scope: scopeOf(user),
});

@ApiTags("Biometric PINs")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("pins")
export class PinsController {
  constructor(
    private readonly pins: PinsService,
    private readonly machines: MachinesService
  ) {}

  @Get()
  @RequirePermission(["biometric_pins", "read"])
  @ApiOperation({ summary: "Employees with their PIN and machine status (paged)" })
  list(@CurrentUser() user: UserResponseDto, @Query() q: ListPinsQueryDto) {
    return this.pins.list(orgOf(user), scopeOf(user), q);
  }

  @Get("suggest")
  @RequirePermission(["biometric_pins", "read"], ["employees", "create"])
  @ApiOperation({ summary: "The next free PIN" })
  suggest(@CurrentUser() user: UserResponseDto) {
    return this.pins.suggest(orgOf(user));
  }

  @Get("check")
  @RequirePermission(["biometric_pins", "read"], ["employees", "create"])
  @ApiOperation({ summary: "Check a PIN before saving: format, who holds it, machine warnings" })
  check(@CurrentUser() user: UserResponseDto, @Query() q: CheckPinQueryDto) {
    return this.pins.check(orgOf(user), scopeOf(user), q.pin, q.employeeId, q.branchId);
  }

  @Get("unknown")
  @RequirePermission(["biometric_pins", "read"])
  @ApiOperation({ summary: "PINs the machines sent that no employee owns" })
  unknown(@CurrentUser() user: UserResponseDto) {
    return this.pins.unknown(orgOf(user), scopeOf(user));
  }

  @Post("unknown/assign")
  @RequirePermission(["biometric_pins", "update"])
  @ApiOperation({ summary: "Give an unknown PIN to an employee (their earlier punches with it are linked)" })
  assign(@CurrentUser() user: UserResponseDto, @Body() dto: AssignUnknownPinDto) {
    return this.pins.change(actorOf(user), dto.employeeId, dto.pin);
  }

  @Get("machines")
  @RequirePermission(["biometric_pins", "read"])
  @ApiOperation({ summary: "Machines, whether they receive employees, and how far each one is" })
  machineList(@CurrentUser() user: UserResponseDto) {
    return this.machines.list(orgOf(user), scopeOf(user));
  }

  @Patch("machines/:deviceId")
  @RequirePermission(["devices", "update"])
  @ApiOperation({ summary: "Switch sending employees to a machine on or off" })
  setSync(
    @CurrentUser() user: UserResponseDto,
    @Param("deviceId", new ParseUUIDPipe()) deviceId: string,
    @Body() dto: SetMachineSyncDto
  ) {
    return this.machines.setSync(actorOf(user), deviceId, dto.syncUsers);
  }

  @Post("machines/:deviceId/resend")
  @RequirePermission(["devices", "update"])
  @ApiOperation({ summary: "Send everyone to a machine again" })
  resend(@CurrentUser() user: UserResponseDto, @Param("deviceId", new ParseUUIDPipe()) deviceId: string) {
    return this.machines.resend(actorOf(user), deviceId);
  }

  @Patch(":employeeId")
  @RequirePermission(["biometric_pins", "update"])
  @ApiOperation({ summary: "Change an employee's PIN (machines are updated by themselves)" })
  change(
    @CurrentUser() user: UserResponseDto,
    @Param("employeeId", new ParseUUIDPipe()) employeeId: string,
    @Body() dto: ChangePinDto
  ) {
    return this.pins.change(actorOf(user), employeeId, dto.devicePin);
  }
}
