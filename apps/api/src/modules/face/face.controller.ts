import { Body, Controller, ForbiddenException, Get, Header, Param, ParseIntPipe, Put, StreamableFile, UnauthorizedException, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Role } from "@biometric/shared";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequirePermission, RequireRoles } from "../../common/decorators/access.decorator";
import { scopeOf } from "../../common/scope/scope-filter";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { FaceConsentDto, FaceSettingsDto } from "./dto";
import { FaceService } from "./face.service";

const orgOf = (user: UserResponseDto): string => {
  if (!user.organizationId) throw new UnauthorizedException("No active organization context.");
  return user.organizationId;
};

@ApiTags("Face Check")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("face")
export class FaceController {
  constructor(private readonly face: FaceService) {}

  @Get("settings")
  @ApiOperation({ summary: "Whether app punches need a face check, and whether this server can do it" })
  settings(@CurrentUser() user: UserResponseDto) {
    return this.face.settings(orgOf(user));
  }

  @Put("settings")
  @RequireRoles(Role.COMPANY_ADMIN)
  @ApiOperation({ summary: "Switch the face check for app punches on or off" })
  saveSettings(@CurrentUser() user: UserResponseDto, @Body() dto: FaceSettingsDto) {
    return this.face.saveSettings(orgOf(user), user.id, dto.enabled);
  }

  @Put("mine/consent")
  @ApiOperation({ summary: "The signed-in employee agrees to the face check, or withdraws" })
  consent(@CurrentUser() user: UserResponseDto, @Body() dto: FaceConsentDto) {
    if (!user.employeeId) throw new ForbiddenException("Your account is not linked to an employee record.");
    return this.face.setConsent(orgOf(user), user.id, user.employeeId, dto.agree);
  }

  @Get("punches/:punchId/picture")
  @RequirePermission(["punches", "read"])
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "The picture taken at an app punch (kept for a limited time; each view is logged)" })
  async picture(@CurrentUser() user: UserResponseDto, @Param("punchId", ParseIntPipe) punchId: number) {
    const picture = await this.face.punchPicture(orgOf(user), user.id, scopeOf(user), punchId);
    return new StreamableFile(picture, { type: "image/jpeg" });
  }
}
