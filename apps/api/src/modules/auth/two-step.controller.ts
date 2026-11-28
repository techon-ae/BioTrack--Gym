import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, UseGuards } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { Request } from "express";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { extractToken } from "../../common/utils/extract-token";
import type { UserResponseDto } from "./dto/user-response.dto";
import { TwoStepCodeDto, TwoStepPasswordDto } from "./dto/two-step.dto";
import { TwoStepService } from "./two-step.service";

/** The signed-in person's own two-step sign-in. */
@ApiTags("Authentication")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard)
@Throttle({ default: { limit: 20, ttl: 60000 } })
@Controller("auth/me/two-step")
export class TwoStepController {
  constructor(
    private readonly twoStep: TwoStepService,
    private readonly config: ConfigService
  ) {}

  @Get()
  @ApiOperation({ summary: "Whether two-step sign-in is on, and how many recovery codes are left" })
  status(@CurrentUser() user: UserResponseDto) {
    return this.twoStep.status(user.id);
  }

  @Post("setup")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Get a secret to add to an authenticator app (needs the password)" })
  setup(@CurrentUser() user: UserResponseDto, @Body() dto: TwoStepPasswordDto) {
    return this.twoStep.setup(user.id, dto.password);
  }

  @Post("confirm")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Turn it on with the first code; returns the recovery codes once" })
  confirm(@CurrentUser() user: UserResponseDto, @Body() dto: TwoStepCodeDto, @Req() req: Request) {
    const token = extractToken(req, this.config.get<string>("COOKIE_NAME", "access_token")) ?? "";
    return this.twoStep.confirm(user.id, dto.code, token);
  }

  @Post("disable")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Turn two-step sign-in off (needs the password)" })
  disable(@CurrentUser() user: UserResponseDto, @Body() dto: TwoStepPasswordDto) {
    return this.twoStep.disable(user.id, dto.password);
  }
}
