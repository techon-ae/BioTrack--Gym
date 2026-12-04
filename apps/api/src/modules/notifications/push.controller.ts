import { Body, Controller, Delete, HttpCode, HttpStatus, Put, UseGuards, UnauthorizedException } from "@nestjs/common";
import { ApiOperation, ApiProperty, ApiTags } from "@nestjs/swagger";
import { IsIn, IsString, Matches, MaxLength } from "class-validator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { PushService } from "./push.service";

class PushTokenDto {
  @ApiProperty({ example: "ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]" })
  @IsString()
  @MaxLength(200)
  @Matches(/^Expo(nent)?PushToken\[[A-Za-z0-9_-]+\]$/, { message: "Not a notification token" })
  token: string;

  @ApiProperty({ enum: ["android", "ios"] })
  @IsIn(["android", "ios"])
  platform: string;
}

/** The signed-in person's own phone. */
@ApiTags("Notifications")
@Controller("notifications/push-token")
@UseGuards(JwtAuthGuard)
export class PushController {
  constructor(private readonly push: PushService) {}

  private org(user: UserResponseDto) {
    if (!user.organizationId) throw new UnauthorizedException("No active organization context.");
    return user.organizationId;
  }

  @Put()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "Tell this phone about my requests" })
  async register(@CurrentUser() user: UserResponseDto, @Body() dto: PushTokenDto) {
    await this.push.register(this.org(user), user.id, dto.token, dto.platform);
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "Stop telling this phone" })
  async remove(@CurrentUser() user: UserResponseDto, @Body() dto: PushTokenDto) {
    await this.push.remove(this.org(user), user.id, dto.token);
  }
}
