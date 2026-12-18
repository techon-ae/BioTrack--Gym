import { Injectable } from "@nestjs/common";
import { eq, gym_settings, organizations } from "@biometric/db";
import { companyAddressLine } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { CompanyProfileService } from "../organization/company-profile.service";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { orgOf } from "../gym-setup/setup-util";
import { fullReceiptPdf, smallReceiptPdf } from "./sale-receipt";
import { SalesService } from "./sales.service";

/** The printable receipt of a sale: 80 mm till roll or A4. */
@Injectable()
export class SalesReceiptService {
  constructor(
    private readonly database: DatabaseService,
    private readonly sales: SalesService,
    private readonly profiles: CompanyProfileService
  ) {}

  async receipt(user: UserResponseDto, id: string, size: "full" | "small"): Promise<{ file: Buffer; name: string }> {
    const org = orgOf(user);
    const sale = await this.sales.detail(user, id);
    const db = this.database.db;
    const [[settings], [company], profile, logo] = await Promise.all([
      db.select().from(gym_settings).where(eq(gym_settings.organization_id, org)),
      db.select({ currency: organizations.currency, tz: organizations.default_timezone }).from(organizations).where(eq(organizations.id, org)),
      this.profiles.get(org),
      this.profiles.logo(org),
    ]);
    const input = {
      sale,
      company: { name: profile.name, details: [companyAddressLine(profile), profile.phone, profile.email].filter(Boolean).join("  |  "), logo: logo?.data ?? null },
      currency: settings?.currency || company?.currency || "AED",
      taxNumber: settings?.tax_number ?? null,
      pricesIncludeTax: settings?.prices_include_tax ?? true,
      footer: settings?.receipt_footer ?? null,
      timeZone: company?.tz || "UTC",
    };
    const file = size === "small" ? await smallReceiptPdf(input) : await fullReceiptPdf(input);
    return { file, name: `${sale.number}${size === "small" ? "-receipt" : ""}.pdf` };
  }
}
