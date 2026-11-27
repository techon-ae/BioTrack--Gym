import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Res,
  StreamableFile,
  UnauthorizedException,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { scopeOf } from "../../common/scope/scope-filter";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequirePermission } from "../../common/decorators/access.decorator";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { DeviceSyncSignal } from "../device-sync/device-sync-signal";
import { EmployeesImportService } from "./employees-import.service";

const orgOf = (user: UserResponseDto): string => {
  if (!user.organizationId) throw new UnauthorizedException("User does not have an active organization context");
  return user.organizationId;
};

@ApiTags("Workforce Management (Area C)")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("employees/import")
export class EmployeesImportController {
  constructor(
    private readonly imports: EmployeesImportService,
    private readonly deviceSync: DeviceSyncSignal
  ) {}

  @Get("template")
  @RequirePermission(["employees", "create"])
  @ApiOperation({ summary: "Excel template for adding many employees at once" })
  async template(@CurrentUser() user: UserResponseDto, @Res({ passthrough: true }) res: Response) {
    const file = await this.imports.template(orgOf(user), scopeOf(user));
    res.set({
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="employees-template.xlsx"',
      "Access-Control-Expose-Headers": "Content-Disposition",
    });
    return new StreamableFile(file);
  }

  @Post()
  @RequirePermission(["employees", "create"])
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: 2 * 1024 * 1024 } }))
  @ApiOperation({
    summary: 'Add employees from an Excel file (multipart field "file")',
    description: "With check=true nothing is saved and every line is only checked. Otherwise each valid line is registered; failed lines are listed.",
  })
  async import(
    @CurrentUser() user: UserResponseDto,
    @UploadedFile() file: { buffer: Buffer } | undefined,
    @Query("check") check?: string
  ) {
    const orgId = orgOf(user);
    const result = await this.imports.import(orgId, user.id, scopeOf(user), file?.buffer, check === "true");
    if (result.saved > 0) this.deviceSync.request(orgId); // put them on the branch's terminals
    return result;
  }
}
