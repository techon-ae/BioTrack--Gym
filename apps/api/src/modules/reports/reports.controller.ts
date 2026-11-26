import { Controller, Get, Param, Query, Res, StreamableFile, UnauthorizedException, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { MAX_REPORT_EXPORT_ROWS, MAX_REPORT_PDF_ROWS, reportDefinition, reportToCsv } from "@biometric/shared";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequirePermission } from "../../common/decorators/access.decorator";
import { scopeOf } from "../../common/scope/scope-filter";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { ExportReportQueryDto, ReportQueryDto } from "./dto";
import { reportToXlsx } from "./report-xlsx";
import { reportToPdf } from "./report-pdf";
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
    // A PDF is built in memory page by page, so it holds fewer rows than a spreadsheet file.
    const full = await this.reports.run(orgOf(user), scopeOf(user), kind, q, format === "pdf" ? MAX_REPORT_PDF_ROWS : MAX_REPORT_EXPORT_ROWS);
    // Columns hidden on the screen are left out of the file; at least one column always stays.
    const hide = new Set((q.hide ?? "").split(",").map((k) => k.trim()).filter(Boolean));
    const kept = full.columns.filter((c) => !hide.has(c.key));
    const run = { ...full, columns: kept.length > 0 ? kept : full.columns };
    const xlsx = format === "xlsx";
    res.set({
      "Content-Type": xlsx ? XLSX_TYPE : format === "pdf" ? "application/pdf" : "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${run.kind}-${run.from}-to-${run.to}.${format}"`,
      "X-Report-Truncated": String(run.truncated),
      "Access-Control-Expose-Headers": "X-Report-Truncated, Content-Disposition",
    });
    if (format === "pdf") {
      const def = reportDefinition(run.kind);
      const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
      return new StreamableFile(
        await reportToPdf({
          title: def?.label ?? run.kind,
          description: def?.description ?? "",
          period: run.from === run.to ? day(run.from) : `${day(run.from)} - ${day(run.to)}`,
          filters: await this.reports.filterLabels(orgOf(user), q),
          columns: run.columns,
          rows: run.rows,
          truncated: run.truncated,
          generatedAt: new Date().toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }) + " UTC",
        })
      );
    }
    if (xlsx) return new StreamableFile(await reportToXlsx(reportDefinition(run.kind)?.label ?? run.kind, run.columns, run.rows));
    return `${BYTE_ORDER_MARK}${reportToCsv(run.columns, run.rows)}`;
  }
}
