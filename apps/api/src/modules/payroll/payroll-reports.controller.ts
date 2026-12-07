import { BadRequestException, Controller, ForbiddenException, Get, Param, ParseUUIDPipe, Query, StreamableFile, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { PAYROLL_REPORT_KINDS, type PayrollReportKind } from "@biometric/shared";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequirePermission } from "../../common/decorators/access.decorator";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { PayrollReportsService, type PayrollFile } from "./payroll-reports.service";
import { actorOf, orgOf } from "./payroll-actor";
import { PayrollReportQueryDto } from "./dto";

const idPipe = new ParseUUIDPipe({ exceptionFactory: () => new BadRequestException("Invalid id.") });
const kindPipe = {
  transform: (v: string) => ((PAYROLL_REPORT_KINDS as readonly string[]).includes(v) ? (v as PayrollReportKind) : Promise.reject(new BadRequestException("Unknown report."))),
};
const download = (f: PayrollFile) => new StreamableFile(f.content, { type: f.contentType, disposition: `attachment; filename*=UTF-8''${encodeURIComponent(f.fileName)}` });

/** Salary reports and payslips: finalised months only, within the person's data access. */
@ApiTags("Payroll")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("payroll")
export class PayrollReportsController {
  constructor(private readonly reports: PayrollReportsService) {}

  @Get("reports/:kind")
  @RequirePermission(["payroll", "read"])
  @ApiOperation({ summary: "A salary report of finalised months (paged)" })
  report(@CurrentUser() user: UserResponseDto, @Param("kind", kindPipe) kind: PayrollReportKind, @Query() q: PayrollReportQueryDto) {
    return this.reports.report(orgOf(user), actorOf(user).scope, kind, q);
  }

  @Get("reports/:kind/export")
  @RequirePermission(["payroll", "read"])
  @ApiOperation({ summary: "A salary report as CSV, Excel or PDF" })
  async export(@CurrentUser() user: UserResponseDto, @Param("kind", kindPipe) kind: PayrollReportKind, @Query() q: PayrollReportQueryDto) {
    return download(await this.reports.export(orgOf(user), actorOf(user).scope, kind, q, q.format ?? "csv"));
  }

  @Get("runs/:runId/payslips/:employeeId")
  @RequirePermission(["payroll", "read"])
  @ApiOperation({ summary: "One person's payslip of a finalised month (PDF)" })
  async payslip(@CurrentUser() user: UserResponseDto, @Param("runId", idPipe) runId: string, @Param("employeeId", idPipe) employeeId: string) {
    return download(await this.reports.payslip(orgOf(user), actorOf(user), runId, employeeId, false));
  }
}

/** The signed-in employee's own payslips. Needs no payroll right, only a linked employee. */
@ApiTags("Payroll")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard)
@Controller("payroll/mine")
export class MyPayslipsController {
  constructor(private readonly reports: PayrollReportsService) {}

  private employeeOf(user: UserResponseDto): string {
    if (!user.employeeId) throw new ForbiddenException("Your account is not linked to an employee.");
    return user.employeeId;
  }

  @Get()
  @ApiOperation({ summary: "My payslips (finalised months)" })
  list(@CurrentUser() user: UserResponseDto) {
    return this.reports.mine(orgOf(user), this.employeeOf(user));
  }

  @Get(":runId/pdf")
  @ApiOperation({ summary: "Download one of my payslips" })
  async pdf(@CurrentUser() user: UserResponseDto, @Param("runId", idPipe) runId: string) {
    return download(await this.reports.payslip(orgOf(user), actorOf(user), runId, this.employeeOf(user), true));
  }
}
