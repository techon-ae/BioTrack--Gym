import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { Role } from "@biometric/shared";
import { JwtAuthGuard } from "../../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../../common/guards/permissions.guard";
import { CurrentUser } from "../../../common/decorators/current-user.decorator";
import { RequireRoles } from "../../../common/decorators/access.decorator";
import type { UserResponseDto } from "../../auth/dto/user-response.dto";
import { ReportScheduleActiveDto, ReportScheduleDto } from "./report-schedule.dto";
import { ReportSchedulesService } from "./report-schedules.service";

const orgOf = (user: UserResponseDto): string => {
  if (!user.organizationId) throw new UnauthorizedException("No active organization context.");
  return user.organizationId;
};

@ApiTags("Reports")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequireRoles(Role.COMPANY_ADMIN)
@Controller("report-schedules")
export class ReportSchedulesController {
  constructor(private readonly schedules: ReportSchedulesService) {}

  @Get()
  @ApiOperation({ summary: "Reports that are sent by themselves" })
  list(@CurrentUser() user: UserResponseDto) {
    return this.schedules.list(orgOf(user));
  }

  @Post()
  @ApiOperation({ summary: "Send a report on a timer by email, FTP or SFTP" })
  create(@CurrentUser() user: UserResponseDto, @Body() dto: ReportScheduleDto) {
    return this.schedules.create(orgOf(user), user.id, dto);
  }

  @Put(":id")
  @ApiOperation({ summary: "Change a schedule (the password is kept when left out and the server is the same)" })
  update(@CurrentUser() user: UserResponseDto, @Param("id", ParseUUIDPipe) id: string, @Body() dto: ReportScheduleDto) {
    return this.schedules.update(orgOf(user), user.id, id, dto);
  }

  @Patch(":id/active")
  @ApiOperation({ summary: "Switch a schedule on or off" })
  setActive(
    @CurrentUser() user: UserResponseDto,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: ReportScheduleActiveDto
  ) {
    return this.schedules.setActive(orgOf(user), user.id, id, dto.isActive);
  }

  @Post(":id/send")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: "Send it now, to check that it works" })
  sendNow(@CurrentUser() user: UserResponseDto, @Param("id", ParseUUIDPipe) id: string) {
    return this.schedules.sendNow(orgOf(user), user.id, id);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Delete a schedule" })
  remove(@CurrentUser() user: UserResponseDto, @Param("id", ParseUUIDPipe) id: string) {
    return this.schedules.remove(orgOf(user), user.id, id);
  }
}
