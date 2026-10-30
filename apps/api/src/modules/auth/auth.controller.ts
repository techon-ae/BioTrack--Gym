import {
  Controller,
  Post,
  Get,
  Body,
  Res,
  UseGuards,
  HttpCode,
  HttpStatus,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Response } from "express";
import { AuthService } from "./auth.service";
import { LoginDto, RegisterDto, UserResponseDto, AuthResponseDto } from "./dto";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";

@Controller("auth")
export class AuthController {
  private readonly cookieName: string;
  private readonly cookieMaxAgeMs: number;
  private readonly isProduction: boolean;

  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
  ) {
    this.cookieName = this.configService.get<string>("COOKIE_NAME", "access_token");
    const maxAgeDays = Number(this.configService.get<number>("COOKIE_MAX_AGE_DAYS", 7));
    this.cookieMaxAgeMs = maxAgeDays * 24 * 60 * 60 * 1000;
    this.isProduction = this.configService.get<string>("NODE_ENV") === "production";
  }

  @Post("register")
  @HttpCode(HttpStatus.CREATED)
  async register(
    @Body() dto: RegisterDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponseDto> {
    const result = await this.authService.register(dto);
    this.setAuthCookie(res, result.accessToken);
    return {
      message: "Registration successful",
      user: result.user,
    };
  }

  @Post("login")
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponseDto> {
    const result = await this.authService.login(dto);
    this.setAuthCookie(res, result.accessToken);
    return {
      message: "Login successful",
      user: result.user,
    };
  }

  @Post("logout")
  @HttpCode(HttpStatus.OK)
  async logout(
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ message: string }> {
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
  async getProfile(
    @CurrentUser() user: UserResponseDto,
  ): Promise<{ user: UserResponseDto }> {
    return { user };
  }

  private setAuthCookie(res: Response, token: string): void {
    res.cookie(this.cookieName, token, {
      httpOnly: true, // Prevents client-side JS from reading the cookie (XSS protection)
      secure: this.isProduction, // HTTPS only in production
      sameSite: "lax", // CSRF protection
      maxAge: this.cookieMaxAgeMs,
      path: "/",
    });
  }
}
