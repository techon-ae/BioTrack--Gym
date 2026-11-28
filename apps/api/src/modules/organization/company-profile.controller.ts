import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Post,
  Put,
  StreamableFile,
  UnauthorizedException,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiBearerAuth, ApiConsumes, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { COMPANY_LOGO_MAX_BYTES, Role } from "@biometric/shared";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequireRoles } from "../../common/decorators/access.decorator";
import type { UploadedImage } from "../../common/utils/image-type";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { CompanyProfileService } from "./company-profile.service";
import { CompanyProfileDto } from "./dto/company-profile.dto";

/** Everyone in the company may read its details; only a Company Admin changes them. */
@ApiTags("Organization Structure (Area A)")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("organization/profile")
export class CompanyProfileController {
  constructor(private readonly profiles: CompanyProfileService) {}

  private orgId(user: UserResponseDto): string {
    if (!user.organizationId) throw new UnauthorizedException("User does not belong to an active company context.");
    return user.organizationId;
  }

  @Get()
  @ApiOperation({ summary: "The company's name and contact details" })
  get(@CurrentUser() user: UserResponseDto) {
    return this.profiles.get(this.orgId(user));
  }

  @Put()
  @RequireRoles(Role.COMPANY_ADMIN)
  @ApiOperation({ summary: "Save the company's name and contact details (company admin)" })
  save(@CurrentUser() user: UserResponseDto, @Body() dto: CompanyProfileDto) {
    return this.profiles.save(this.orgId(user), user.id, {
      name: dto.name,
      address: dto.address ?? null,
      city: dto.city ?? null,
      country: dto.country ?? null,
      phone: dto.phone ?? null,
      email: dto.email ?? null,
      website: dto.website ?? null,
    });
  }

  @Get("logo")
  @ApiOperation({ summary: "The company logo" })
  async logo(@CurrentUser() user: UserResponseDto) {
    const logo = await this.profiles.logo(this.orgId(user));
    if (!logo) throw new NotFoundException("No logo has been added.");
    return new StreamableFile(logo.data, { type: logo.contentType, disposition: "inline" });
  }

  @Post("logo")
  @RequireRoles(Role.COMPANY_ADMIN)
  @ApiConsumes("multipart/form-data")
  @ApiOperation({ summary: "Add or replace the logo: PNG or JPEG, up to 1 MB (company admin)" })
  @UseInterceptors(FileInterceptor("logo", { limits: { fileSize: COMPANY_LOGO_MAX_BYTES } }))
  saveLogo(@CurrentUser() user: UserResponseDto, @UploadedFile() file?: UploadedImage) {
    return this.profiles.saveLogo(this.orgId(user), user.id, file);
  }

  @Delete("logo")
  @RequireRoles(Role.COMPANY_ADMIN)
  @ApiOperation({ summary: "Remove the logo (company admin)" })
  removeLogo(@CurrentUser() user: UserResponseDto) {
    return this.profiles.removeLogo(this.orgId(user), user.id);
  }
}
