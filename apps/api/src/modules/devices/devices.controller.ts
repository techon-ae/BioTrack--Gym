import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Body,
  Param,
  UseGuards,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
  Sse,
  UnauthorizedException,
  type MessageEvent,
} from "@nestjs/common";
import { SkipThrottle } from "@nestjs/throttler";
import { concat, filter, interval, map, merge, of, takeUntil, timer, type Observable } from "rxjs";
import { DeviceLiveStatus } from "../device-sync/device-sync-signal";
import { ApiTags, ApiOperation, ApiBearerAuth, ApiCookieAuth } from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { RequirePermission } from "../../common/decorators/access.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { scopeOf } from "../../common/scope/scope-filter";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { DevicesService } from "./devices.service";
import { CreateDeviceDto, UpdateDeviceDto } from "./dto";

@ApiTags("Devices & Hardware (Area D)")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("devices")
export class DevicesController {
  constructor(
    private readonly devicesService: DevicesService,
    private readonly live: DeviceLiveStatus
  ) {}

  /**
   * Resolves tenant + branches from the person's data access. The module right (devices
   * read/create/update/delete) is enforced per route by PermissionsGuard. Reading follows
   * the branches they see; changing needs Everyone or those branches chosen (null = all).
   */
  private getScope(user: UserResponseDto, mode: "read" | "write"): { orgId: string; branchScope: string[] | null } {
    const scope = scopeOf(user);
    return {
      orgId: user.organizationId as string,
      branchScope: mode === "read" ? scope.branchIds : scope.writableBranchIds,
    };
  }

  /**
   * Live stream of Online / Offline: a "snapshot" first, then a "status" message the moment a device
   * connects or drops. It carries only device ids and a yes/no. Ends after 15 minutes; the browser
   * reconnects, which checks the login again.
   */
  @Sse("stream")
  @SkipThrottle()
  @RequirePermission(["devices", "read"])
  @ApiOperation({ summary: "Live stream: which devices are connected right now" })
  stream(@CurrentUser() user: UserResponseDto): Observable<MessageEvent> {
    if (!user.organizationId) throw new UnauthorizedException("No active organization context.");
    const orgId = user.organizationId;
    const changes = this.live.events$.pipe(
      filter((e) => e.orgId === orgId),
      map((e): MessageEvent => ({ type: "status", data: { deviceId: e.deviceId, online: e.online } }))
    );
    const heartbeat = interval(25_000).pipe(map((): MessageEvent => ({ type: "ping", data: {} })));
    return concat(
      of<MessageEvent>({ type: "snapshot", data: { states: this.live.snapshot(orgId) } }),
      merge(changes, heartbeat).pipe(takeUntil(timer(15 * 60_000)))
    );
  }

  @Get()
  @RequirePermission(["devices", "read"])
  @ApiOperation({
    summary: "List biometric devices registered under this organization",
    description: "Only devices in the branches within the person's data access.",
  })
  async list(@CurrentUser() user: UserResponseDto) {
    const { orgId, branchScope } = this.getScope(user, "read");
    return this.devicesService.list(orgId, branchScope);
  }

  @Post()
  @RequirePermission(["devices", "create"])
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: "Register a biometric device",
    description:
      "Serial number must be globally unique; device name unique per organization. Type is REGISTRATION, ATTENDANCE or BOTH.",
  })
  async create(@CurrentUser() user: UserResponseDto, @Body() dto: CreateDeviceDto) {
    const { orgId, branchScope } = this.getScope(user, "write");
    return this.devicesService.create(orgId, dto, branchScope, user.id);
  }

  @Patch(":id")
  @RequirePermission(["devices", "update"])
  @ApiOperation({ summary: "Edit a biometric device" })
  async update(
    @CurrentUser() user: UserResponseDto,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateDeviceDto
  ) {
    const { orgId, branchScope } = this.getScope(user, "write");
    return this.devicesService.update(orgId, id, dto, branchScope);
  }

  @Post(":id/rotate-secret")
  @RequirePermission(["devices", "update"])
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Issue a new device secret",
    description: "The previous secret stops working immediately. The new secret is returned once.",
  })
  async rotateSecret(@CurrentUser() user: UserResponseDto, @Param("id", ParseUUIDPipe) id: string) {
    const { orgId, branchScope } = this.getScope(user, "write");
    return this.devicesService.rotateSecret(orgId, id, branchScope);
  }

  @Delete(":id")
  @RequirePermission(["devices", "delete"])
  @ApiOperation({
    summary: "Delete a biometric device",
    description: "Deleted outright when it has no punches; otherwise removed: hidden and switched off, its punches kept.",
  })
  async remove(@CurrentUser() user: UserResponseDto, @Param("id", ParseUUIDPipe) id: string) {
    const { orgId, branchScope } = this.getScope(user, "write");
    return this.devicesService.remove(orgId, id, branchScope, user.id);
  }
}
