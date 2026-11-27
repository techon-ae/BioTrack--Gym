import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Put,
  Req,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { Request } from "express";
import { Role } from "@biometric/shared";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequireRoles } from "../../common/decorators/access.decorator";
import { extractToken } from "../../common/utils/extract-token";
import { PasswordService } from "./password.service";
import { ChangePasswordDto, ForgotPasswordDto, PasswordPolicyDto, ResetPasswordDto, ResetTokenDto } from "./dto/password.dto";
import type { UserResponseDto } from "./dto/user-response.dto";

const orgOf = (user: UserResponseDto): string => {
  if (!user.organizationId) throw new UnauthorizedException("User does not belong to an active company context.");
  return user.organizationId;
};

@ApiTags("Authentication")
@Controller("auth")
export class PasswordController {
  private readonly cookieName: string;

  constructor(
    private readonly passwords: PasswordService,
    config: ConfigService
  ) {
    this.cookieName = config.get<string>("COOKIE_NAME", "access_token");
  }

  @Get("password-policy")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth()
  @ApiOperation({ summary: "How strong new passwords must be in this company" })
  policy(@CurrentUser() user: UserResponseDto) {
    return this.passwords.policy(orgOf(user));
  }

  @Put("password-policy")
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequireRoles(Role.COMPANY_ADMIN)
  @ApiBearerAuth()
  @ApiCookieAuth()
  @ApiOperation({ summary: "Set the password strength rule (Company Admin)" })
  setPolicy(@CurrentUser() user: UserResponseDto, @Body() dto: PasswordPolicyDto) {
    return this.passwords.setPolicy(orgOf(user), user.id, dto.level);
  }

  @Patch("me/password")
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiBearerAuth()
  @ApiCookieAuth()
  @ApiOperation({ summary: "Change your own password; your other sessions are signed out" })
  change(@CurrentUser() user: UserResponseDto, @Body() dto: ChangePasswordDto, @Req() req: Request) {
    const token = extractToken(req, this.cookieName);
    if (!token) throw new UnauthorizedException("Missing session token");
    return this.passwords.changeOwn(orgOf(user), user.id, dto.currentPassword, dto.newPassword, token);
  }

  @Get("password-reset")
  @ApiOperation({ summary: "Whether a forgotten password can be reset by email" })
  availability() {
    return this.passwords.emailResetAvailable();
  }

  @Post("password-reset/request")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: "Email a reset link; the answer is the same whether the account exists or not" })
  request(@Body() dto: ForgotPasswordDto, @Req() req: Request) {
    return this.passwords.requestLink(dto.corporateId, dto.identifier, req.ip);
  }

  @Post("password-reset/check")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: "Check a reset link before asking for the new password" })
  check(@Body() dto: ResetTokenDto) {
    return this.passwords.checkLink(dto.token);
  }

  @Post("password-reset/confirm")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: "Set a new password with a reset link (works once)" })
  confirm(@Body() dto: ResetPasswordDto, @Req() req: Request) {
    return this.passwords.resetWithLink(dto.token, dto.newPassword, req.ip);
  }
}
