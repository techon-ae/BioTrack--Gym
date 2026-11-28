import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Res,
  UseGuards,
  HttpCode,
  HttpStatus,
  Req,
  Put,
  Patch,
  ParseUUIDPipe,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ApiTags, ApiOperation, ApiBearerAuth, ApiCookieAuth } from "@nestjs/swagger";
import type { Request as ExpressRequest, Response } from "express";
import { SuperAdminService } from "./super-admin.service";
import { SuperAdminLoginDto, CreateCompanyDto, CompanySettingsDto } from "./dto";
import { SuperAdminAuthGuard } from "./guards/super-admin-auth.guard";
import { extractToken } from "../../common/utils/extract-token";
import { ReleaseSerialDto } from "./dto/release-serial.dto";
import { CompanyAdminPasswordDto, SuperAdminChangePasswordDto } from "./dto/password.dto";
import { SuperAdminPasswordService } from "./super-admin-password.service";

/** Request after SuperAdminJwtStrategy has attached the authenticated admin. */
type SuperAdminRequest = ExpressRequest & { user: { id: string } };

@ApiTags("Super Admin Console")
@Controller("super-admin")
export class SuperAdminController {
  private readonly cookieName: string = "super_admin_token";
  private readonly isProduction: boolean;

  constructor(
    private readonly superAdminService: SuperAdminService,
    private readonly configService: ConfigService,
    private readonly passwords: SuperAdminPasswordService,
  ) {
    this.isProduction = this.configService.get<string>("NODE_ENV") === "production";
  }

  @Post("login")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Super Admin Master Login (Independent of company)" })
  async login(
    @Body() dto: SuperAdminLoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { token, admin } = await this.superAdminService.login(dto);

    this.setCookie(res, token);

    return {
      message: "Super Admin authentication successful",
      admin,
      token,
    };
  }

  private setCookie(res: Response, token: string) {
    res.cookie(this.cookieName, token, {
      httpOnly: true,
      secure: this.isProduction,
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: "/",
    });
  }

  @Patch("me/password")
  @UseGuards(SuperAdminAuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth()
  @ApiOperation({ summary: "Change the Super Admin's own password; other sign-ins stop working" })
  async changePassword(
    @Body() dto: SuperAdminChangePasswordDto,
    @Req() req: SuperAdminRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    // The new token keeps this browser signed in.
    this.setCookie(res, await this.passwords.changeOwn(req.user.id, dto.currentPassword, dto.newPassword));
    return { message: "Password changed. Other devices were signed out." };
  }

  @Post("companies/:id/admins/:userId/password")
  @HttpCode(HttpStatus.OK)
  @UseGuards(SuperAdminAuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth()
  @ApiOperation({ summary: "Set a new password for a company admin who is locked out" })
  resetCompanyAdmin(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("userId", ParseUUIDPipe) userId: string,
    @Body() dto: CompanyAdminPasswordDto,
    @Req() req: SuperAdminRequest,
  ) {
    return this.passwords.resetCompanyAdmin(req.user.id, id, userId, dto.newPassword, dto.turnOffTwoStep);
  }

  @Post("logout")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Super Admin Logout" })
  async logout(@Req() req: ExpressRequest, @Res({ passthrough: true }) res: Response) {
    await this.superAdminService.logout(extractToken(req, this.cookieName));
    res.clearCookie(this.cookieName, {
      httpOnly: true,
      secure: this.isProduction,
      sameSite: "lax",
      path: "/",
    });

    return { message: "Super Admin logged out" };
  }

  @Get("me")
  @UseGuards(SuperAdminAuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth()
  @ApiOperation({ summary: "Get current Super Admin profile" })
  async me(@Req() req: SuperAdminRequest) {
    return { admin: req.user };
  }

  @Get("companies")
  @UseGuards(SuperAdminAuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth()
  @ApiOperation({ summary: "List all provisioned companies with usage metrics" })
  async getCompanies() {
    const companies = await this.superAdminService.getCompanies();
    return { companies };
  }

  @Post("companies")
  @UseGuards(SuperAdminAuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth()
  @ApiOperation({ summary: "Provision a new customer company with limits and starter admin" })
  async createCompany(@Body() dto: CreateCompanyDto, @Req() req: SuperAdminRequest) {
    return await this.superAdminService.createCompany(dto, req.user.id);
  }

  @Put("companies/:id")
  @UseGuards(SuperAdminAuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth()
  @ApiOperation({ summary: "Change a company's name, time zone, limits, price and end date" })
  async updateCompany(@Param("id", ParseUUIDPipe) id: string, @Body() dto: CompanySettingsDto, @Req() req: SuperAdminRequest) {
    return await this.superAdminService.updateCompany(id, dto, req.user.id);
  }

  @Post("companies/:id/suspend")
  @UseGuards(SuperAdminAuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth()
  @ApiOperation({ summary: "Suspend a company and revoke all active employee sessions" })
  async suspendCompany(@Param("id", ParseUUIDPipe) id: string, @Req() req: SuperAdminRequest) {
    return await this.superAdminService.suspendCompany(id, req.user.id);
  }

  @Post("companies/:id/reactivate")
  @UseGuards(SuperAdminAuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth()
  @ApiOperation({ summary: "Reactivate a suspended company" })
  async reactivateCompany(@Param("id", ParseUUIDPipe) id: string, @Req() req: SuperAdminRequest) {
    return await this.superAdminService.reactivateCompany(id, req.user.id);
  }

  @Get("devices")
  @UseGuards(SuperAdminAuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth()
  @ApiOperation({ summary: "Every registered device of every company" })
  async getDevices() {
    return { devices: await this.superAdminService.getDevices() };
  }

  @Get("audit-logs")
  @UseGuards(SuperAdminAuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth()
  @ApiOperation({ summary: "The latest 200 events across the platform" })
  async getAuditLogs() {
    return { logs: await this.superAdminService.getAuditLogs() };
  }

  @Post("devices/release-serial")
  @UseGuards(SuperAdminAuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth()
  @ApiOperation({ summary: "Free up a biometric device serial assigned to wrong company" })
  async releaseDeviceSerial(@Body() dto: ReleaseSerialDto, @Req() req: SuperAdminRequest) {
    return await this.superAdminService.releaseDeviceSerial(dto.serialNumber, req.user.id);
  }
}

