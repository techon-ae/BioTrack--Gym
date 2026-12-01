import {
  Controller,
  Post,
  Get,
  Patch,
  Body,
  Res,
  Req,
  UseGuards,
  HttpCode,
  HttpStatus,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiCookieAuth,
} from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { Response, Request } from "express";
import { AuthService, type AuthResult } from "./auth.service";
import { LoginDto, UpdatePreferencesDto, UserResponseDto, AuthResponseDto } from "./dto";
import { TwoStepLoginDto } from "./dto/two-step.dto";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { extractToken } from "../../common/utils/extract-token";
import { isMobileClient } from "../../common/utils/mobile-app";

@ApiTags("Authentication")
@Controller("auth")
export class AuthController {
  private readonly cookieName: string;
  private readonly isProduction: boolean;

  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
  ) {
    this.cookieName = this.configService.get<string>("COOKIE_NAME", "access_token");
    this.isProduction = this.configService.get<string>("NODE_ENV") === "production";
  }

  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post("login")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Sign in with an email or username",
    description: "Rate-limited to 10 attempts per minute. When the details fit several companies, returns them to pick from.",
  })
  @ApiResponse({
    status: 200,
    description: "Authentication successful",
    type: AuthResponseDto,
  })
  @ApiResponse({ status: 400, description: "Validation error" })
  @ApiResponse({ status: 401, description: "Invalid credentials or account locked" })
  @ApiResponse({ status: 429, description: "Rate limit exceeded (Too many attempts)" })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponseDto> {
    const ip = req.ip || req.socket.remoteAddress;
    const userAgent = req.headers["user-agent"];

    const result = await this.authService.login(dto, {
      ip,
      userAgent,
      mobile: isMobileClient(req),
    });
    if ("companies" in result) return { message: "Choose your company", companies: result.companies };
    if ("twoStep" in result) return { message: "Enter the code from your authenticator app", twoStep: result.twoStep };
    return this.signedIn(req, res, result);
  }

  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post("login/two-step")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Second sign-in step: the code from the authenticator app" })
  async loginTwoStep(
    @Body() dto: TwoStepLoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponseDto> {
    const result = await this.authService.completeTwoStep(dto, {
      ip: req.ip || req.socket.remoteAddress,
      userAgent: req.headers["user-agent"],
      mobile: isMobileClient(req),
    });
    return this.signedIn(req, res, result);
  }

  private signedIn(req: Request, res: Response, { accessToken, user, rememberMe }: AuthResult): AuthResponseDto {
    const maxAgeMs = (rememberMe ? 30 : 7) * 24 * 60 * 60 * 1000;

    res.cookie(this.cookieName, accessToken, {
      httpOnly: true,
      secure: this.isProduction,
      sameSite: "lax",
      maxAge: maxAgeMs,
      path: "/",
    });

    // Browsers get the token only in the HttpOnly cookie, out of reach of page scripts.
    return {
      message: "Login successful",
      user,
      ...(isMobileClient(req) && { accessToken }),
    };
  }

  @Post("logout")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Sign out and clear session cookie",
  })
  @ApiResponse({ status: 200, description: "Successfully logged out" })
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const token = extractToken(req, this.cookieName);
    if (token) {
      await this.authService.revokeSession(token);
    }

    res.clearCookie(this.cookieName, {
      httpOnly: true,
      secure: this.isProduction,
      sameSite: "lax",
      path: "/",
    });

    return { message: "Logged out successfully" };
  }

  @Get("me")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth()
  @ApiOperation({
    summary: "Get currently authenticated user profile",
  })
  @ApiResponse({
    status: 200,
    description: "Current user profile",
    type: UserResponseDto,
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async me(@CurrentUser() user: UserResponseDto): Promise<{ user: UserResponseDto }> {
    return { user };
  }

  @Patch("me/preferences")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth()
  @ApiOperation({ summary: "Save the signed-in person's display choices (time format)" })
  async updatePreferences(@CurrentUser() user: UserResponseDto, @Body() dto: UpdatePreferencesDto) {
    return this.authService.updatePreferences(user.id, dto.timeFormat);
  }
}
