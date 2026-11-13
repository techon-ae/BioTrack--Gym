import { Controller, Get, Param, Query, Res, StreamableFile, UnauthorizedException, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { reportDefinition, reportToCsv } from "@biometric/shared";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequirePermission } from "../../common/decorators/access.decorator";
import { scopeOf } from "../../common/scope/scope-filter";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { ExportReportQueryDto, ReportQueryDto } from "./dto";
import { reportToXlsx } from "./report-xlsx";
import { ReportsService } from "./reports.service";

const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** Makes Excel read the file as UTF-8. */
const BYTE_ORDER_MARK = String.fromCharCode(0xfeff);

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
  constructor(private readonly reports: ReportsService) {}

  @Get("options")
  @ApiOperation({ summary: "Departments and groups I can pick in the report filters" })
  options(@CurrentUser() user: UserResponseDto) {
    return this.reports.options(orgOf(user), scopeOf(user));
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
    const run = await this.reports.run(orgOf(user), scopeOf(user), kind, q, true);
    const xlsx = q.format === "xlsx";
    res.set({
      "Content-Type": xlsx ? XLSX_TYPE : "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${run.kind}-${run.from}-to-${run.to}.${xlsx ? "xlsx" : "csv"}"`,
      "X-Report-Truncated": String(run.truncated),
      "Access-Control-Expose-Headers": "X-Report-Truncated, Content-Disposition",
    });
    if (xlsx) return new StreamableFile(await reportToXlsx(reportDefinition(run.kind)?.label ?? run.kind, run.columns, run.rows));
    return `${BYTE_ORDER_MARK}${reportToCsv(run.columns, run.rows)}`;
  }
}
