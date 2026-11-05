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
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiBearerAuth, ApiCookieAuth } from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { DevicesService } from "./devices.service";
import { CreateDeviceDto, UpdateDeviceDto } from "./dto";

@ApiTags("Devices & Hardware (Area D)")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard)
@Controller("devices")
export class DevicesController {
  constructor(private readonly devicesService: DevicesService) {}

  private getOrgId(user: UserResponseDto): string {
    if (!user.organizationId) {
      throw new UnauthorizedException("User does not belong to an active company context.");
    }
    return user.organizationId;
  }

  @Get()
  @ApiOperation({ summary: "List biometric devices registered under this organization" })
  async list(@CurrentUser() user: UserResponseDto) {
    return this.devicesService.list(this.getOrgId(user));
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: "Register a biometric device",
    description:
      "Serial number must be globally unique; device name unique per organization. Type is REGISTRATION, ATTENDANCE or BOTH.",
  })
  async create(@CurrentUser() user: UserResponseDto, @Body() dto: CreateDeviceDto) {
    return this.devicesService.create(this.getOrgId(user), dto);
  }

  @Patch(":id")
  @ApiOperation({ summary: "Edit a biometric device" })
  async update(
    @CurrentUser() user: UserResponseDto,
    @Param("id") id: string,
    @Body() dto: UpdateDeviceDto
  ) {
    return this.devicesService.update(this.getOrgId(user), id, dto);
  }

  @Delete(":id")
  @ApiOperation({
    summary: "Delete a biometric device",
    description: "Hard delete. Historical punch logs are retained with their device reference cleared.",
  })
  async remove(@CurrentUser() user: UserResponseDto, @Param("id") id: string) {
    return this.devicesService.remove(this.getOrgId(user), id);
  }
}
