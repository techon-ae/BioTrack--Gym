import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put, Query, Res, StreamableFile, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { companyAddressLine } from "@biometric/shared";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequirePermission } from "../../common/decorators/access.decorator";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { orgOf } from "../gym-setup/setup-util";
import { CompanyProfileService } from "../organization/company-profile.service";
import { reportToPdf } from "../reports/report-pdf";
import { reportToXlsx } from "../reports/report-xlsx";
import { CreatePaymentDto, PaymentExportQueryDto, PaymentListQueryDto, UpdatePaymentDto, VoidPaymentDto } from "./dto/payments.dto";
import { PaymentsService } from "./payments.service";

/** Money received from members. */
@ApiTags("Payments")
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("payments")
export class PaymentsController {
  constructor(
    private readonly payments: PaymentsService,
    private readonly profiles: CompanyProfileService
  ) {}

  @Get()
  @RequirePermission(["payments", "read"])
  @ApiOperation({ summary: "Payments, paged, with totals per method" })
  list(@CurrentUser() user: UserResponseDto, @Query() q: PaymentListQueryDto) {
    return this.payments.list(user, q);
  }

  @Get("methods")
  @RequirePermission(["payments", "read"])
  @ApiOperation({ summary: "Payment methods for the filter and the form" })
  methods(@CurrentUser() user: UserResponseDto) {
    return this.payments.methods(user);
  }

  @Get("open-memberships")
  @RequirePermission(["payments", "create"])
  @ApiOperation({ summary: "Memberships with money still owed (at most 50)" })
  openMemberships(
    @CurrentUser() user: UserResponseDto,
    @Query("search") search?: string,
    @Query("memberId", new ParseUUIDPipe({ optional: true })) memberId?: string
  ) {
    return this.payments.openMemberships(user, search, memberId);
  }

  @Get("export")
  @RequirePermission(["payments", "read"])
  @ApiOperation({ summary: "The filtered payments as Excel or PDF" })
  async export(@CurrentUser() user: UserResponseDto, @Query() q: PaymentExportQueryDto, @Res({ passthrough: true }) res: Response) {
    const pdf = q.format === "pdf";
    const data = await this.payments.exportRows(user, q, pdf);
    const columns = PaymentsService.EXPORT_COLUMNS;
    let file: Buffer;
    if (pdf) {
      const org = orgOf(user);
      const [profile, logo] = await Promise.all([this.profiles.get(org), this.profiles.logo(org)]);
      const details = [companyAddressLine(profile), profile.phone, profile.email].filter(Boolean).join("  |  ");
      file = Buffer.from(
        await reportToPdf({
          title: "Payments",
          description: "Money received",
          period: q.from || q.to ? `${q.from ?? "start"} to ${q.to ?? "today"}` : "All dates",
          filters: [],
          // The money per method, with the grand total first.
          summary: [
            { label: "Received", value: `${data.currency} ${data.totals.reduce((sum, t) => sum + Number(t.total), 0).toFixed(2)}` },
            ...data.totals.map((t) => ({ label: t.method, value: `${data.currency} ${t.total}` })),
          ],
          columns,
          rows: data.rows,
          truncated: data.truncated,
          generatedAt: new Date().toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }) + " UTC",
          company: { name: profile.name, details, logo: logo?.data ?? null },
        })
      );
    } else {
      file = Buffer.from(await reportToXlsx("Payments", columns, data.rows));
    }
    res.set({
      "Content-Type": pdf ? "application/pdf" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `${pdf ? "inline" : "attachment"}; filename="payments.${pdf ? "pdf" : "xlsx"}"`,
      "Access-Control-Expose-Headers": "Content-Disposition",
    });
    return new StreamableFile(file);
  }

  @Post()
  @RequirePermission(["payments", "create"])
  @ApiOperation({ summary: "Take a payment towards a membership" })
  create(@CurrentUser() user: UserResponseDto, @Body() dto: CreatePaymentDto) {
    return this.payments.create(user, dto);
  }

  @Put(":id")
  @RequirePermission(["payments", "update"])
  @ApiOperation({ summary: "Correct a payment" })
  update(@CurrentUser() user: UserResponseDto, @Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdatePaymentDto) {
    return this.payments.update(user, id, dto);
  }

  @Delete(":id")
  @RequirePermission(["payments", "delete"])
  @ApiOperation({ summary: "Delete a payment (kept, marked with the reason)" })
  remove(@CurrentUser() user: UserResponseDto, @Param("id", ParseUUIDPipe) id: string, @Body() dto: VoidPaymentDto) {
    return this.payments.remove(user, id, dto.reason);
  }
}
