import { Controller, Get, Param, Query, Res, StreamableFile, UnauthorizedException, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequirePermission } from "../../common/decorators/access.decorator";
import { scopeOf } from "../../common/scope/scope-filter";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { ExportReportQueryDto, ReportQueryDto } from "./dto";
import { ReportFileService } from "./report-file.service";
import { ReportsService } from "./reports.service";

const orgOf = (user: UserResponseDto): string => {
  if (!user.organizationId) throw new UnauthorizedException("No active organization context.");
  return user.organizationId;
};

@ApiTags("Reports")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermission(["reports", "read"])
@Controller("reports")
export class ReportsController {
  constructor(
    private readonly reports: ReportsService,
    private readonly files: ReportFileService
  ) {}

  @Get("options")
  @ApiOperation({ summary: "Departments and groups I can pick in the report filters" })
  options(@CurrentUser() user: UserResponseDto) {
    return this.reports.options(orgOf(user), scopeOf(user));
  }

  @Get("employee-options")
  @ApiOperation({ summary: "People I can pick in a one-employee report (search by name or code)" })
  employeeOptions(@CurrentUser() user: UserResponseDto, @Query("search") search?: string) {
    return this.reports.employeeOptions(orgOf(user), scopeOf(user), search);
  }

  @Get(":kind")
  @ApiOperation({ summary: "Run a report: one page of rows for the dates and filters" })
  async run(@CurrentUser() user: UserResponseDto, @Param("kind") kind: string, @Query() q: ReportQueryDto) {
    const { truncated: _truncated, ...result } = await this.reports.run(orgOf(user), scopeOf(user), kind, q);
    return result;
  }

  @Get(":kind/export")
  @ApiOperation({ summary: "The same report as a CSV or Excel (xlsx) file, up to 50,000 rows" })
  async export(
    @CurrentUser() user: UserResponseDto,
    @Param("kind") kind: string,
    @Query() q: ExportReportQueryDto,
    @Res({ passthrough: true }) res: Response
  ) {
    const format = q.format === "xlsx" || q.format === "pdf" ? q.format : "csv";
    const hide = (q.hide ?? "").split(",").map((k) => k.trim()).filter(Boolean);
    const file = await this.files.render(orgOf(user), scopeOf(user), kind, q, format, hide);
    res.set({
      "Content-Type": file.contentType,
      "Content-Disposition": `attachment; filename="${file.kind}-${file.from}-to-${file.to}.${format}"`,
      "X-Report-Truncated": String(file.truncated),
      "Access-Control-Expose-Headers": "X-Report-Truncated, Content-Disposition",
    });
    return new StreamableFile(file.content);
  }
}
