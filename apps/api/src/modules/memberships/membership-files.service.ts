import { Injectable } from "@nestjs/common";
import { eq, gym_settings, organizations, subscription_plans } from "@biometric/db";
import { companyAddressLine, durationText, localDateOf, type ReportRow } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { CompanyProfileService } from "../organization/company-profile.service";
import { reportToXlsx } from "../reports/report-xlsx";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { orgOf } from "../gym-setup/setup-util";
import type { MembershipListQueryDto } from "./dto/memberships.dto";
import { MembershipsService } from "./memberships.service";
import { fullInvoicePdf, smallInvoicePdf } from "./membership-invoice";

/** Printable invoices and the Excel export of the membership list. */
@Injectable()
export class MembershipFilesService {
  constructor(
    private readonly database: DatabaseService,
    private readonly memberships: MembershipsService,
    private readonly profiles: CompanyProfileService
  ) {}

  async invoice(user: UserResponseDto, id: string, size: "full" | "small"): Promise<{ file: Buffer; name: string }> {
    const org = orgOf(user);
    const detail = await this.memberships.detail(user, id);
    const db = this.database.db;
    const [[settings], [company], [plan], profile, logo] = await Promise.all([
      db.select().from(gym_settings).where(eq(gym_settings.organization_id, org)),
      db.select({ currency: organizations.currency, tz: organizations.default_timezone }).from(organizations).where(eq(organizations.id, org)),
      db
        .select({ value: subscription_plans.duration_value, unit: subscription_plans.duration_unit })
        .from(subscription_plans)
        .where(eq(subscription_plans.id, detail.planId)),
      this.profiles.get(org),
      this.profiles.logo(org),
    ]);
    const details = [companyAddressLine(profile), profile.phone, profile.email].filter(Boolean).join("  |  ");
    const input = {
      membership: detail,
      payments: detail.payments,
      company: { name: profile.name, details, logo: logo?.data ?? null },
      currency: settings?.currency || company?.currency || "AED",
      taxRate: Number(settings?.tax_rate ?? 0),
      taxNumber: settings?.tax_number ?? null,
      pricesIncludeTax: settings?.prices_include_tax ?? true,
      footer: settings?.receipt_footer ?? null,
      planLength: plan ? durationText(plan.value, plan.unit) : null,
      issuedOn: localDateOf(detail.createdAt, company?.tz || "UTC"),
      timeZone: company?.tz || "UTC",
    };
    const file = size === "small" ? await smallInvoicePdf(input) : await fullInvoicePdf(input);
    return { file, name: `${detail.invoiceNumber}${size === "small" ? "-receipt" : ""}.pdf` };
  }

  async excel(user: UserResponseDto, q: MembershipListQueryDto): Promise<Buffer> {
    const rows: ReportRow[] = await this.memberships.exportRows(user, q);
    return reportToXlsx("Memberships", MembershipsService.EXPORT_COLUMNS, rows);
  }
}
