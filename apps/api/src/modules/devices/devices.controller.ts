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
  UnauthorizedException,
  ForbiddenException,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiBearerAuth, ApiCookieAuth } from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { RequirePermission } from "../../common/decorators/access.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { DevicesService } from "./devices.service";
import { CreateDeviceDto, UpdateDeviceDto } from "./dto";

@ApiTags("Devices & Hardware (Area D)")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("devices")
export class DevicesController {
  constructor(private readonly devicesService: DevicesService) {}

  /**
   * Resolves tenant + branch scope. The module right (devices read/create/update/delete)
   * is enforced per route by PermissionsGuard. BRANCH_ADMIN users are pinned to their
   * own branch (branchScope); everyone else sees the whole organization (branchScope = null).
   */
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

  @Get()
  @RequirePermission(["devices", "read"])
  @ApiOperation({
    summary: "List biometric devices registered under this organization",
    description: "Branch Admins only see devices in their own branch.",
  })
  async list(@CurrentUser() user: UserResponseDto) {
    const { orgId, branchScope } = this.getScope(user);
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
    const { orgId, branchScope } = this.getScope(user);
    return this.devicesService.create(orgId, dto, branchScope);
  }

  @Patch(":id")
  @RequirePermission(["devices", "update"])
  @ApiOperation({ summary: "Edit a biometric device" })
  async update(
    @CurrentUser() user: UserResponseDto,
    @Param("id") id: string,
    @Body() dto: UpdateDeviceDto
  ) {
    const { orgId, branchScope } = this.getScope(user);
    return this.devicesService.update(orgId, id, dto, branchScope);
  }

  @Post(":id/rotate-secret")
  @RequirePermission(["devices", "update"])
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Issue a new device secret",
    description: "The previous secret stops working immediately. The new secret is returned once.",
  })
  async rotateSecret(@CurrentUser() user: UserResponseDto, @Param("id") id: string) {
    const { orgId, branchScope } = this.getScope(user);
    return this.devicesService.rotateSecret(orgId, id, branchScope);
  }

  @Delete(":id")
  @RequirePermission(["devices", "delete"])
  @ApiOperation({
    summary: "Delete a biometric device",
    description: "Hard delete, refused when the device has collected punches (deactivate it instead).",
  })
  async remove(@CurrentUser() user: UserResponseDto, @Param("id") id: string) {
    const { orgId, branchScope } = this.getScope(user);
    return this.devicesService.remove(orgId, id, branchScope);
  }
}
