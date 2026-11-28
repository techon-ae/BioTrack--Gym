import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { audit_logs, organization_logos, organizations, eq } from "@biometric/db";
import { COMPANY_LOGO_MAX_BYTES, type CompanyDetails, type CompanyProfile } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { imageType, type UploadedImage } from "../../common/utils/image-type";

/** The company's own name, contact details and logo. */
@Injectable()
export class CompanyProfileService {
  constructor(private readonly databaseService: DatabaseService) {}

  private get db() {
    return this.databaseService.db;
  }

  async get(organizationId: string): Promise<CompanyProfile> {
    const [row] = await this.db
      .select({
        name: organizations.name,
        address: organizations.address,
        city: organizations.city,
        country: organizations.country,
        phone: organizations.phone,
        email: organizations.contact_email,
        website: organizations.website,
        logoUpdatedAt: organization_logos.updated_at,
      })
      .from(organizations)
      .leftJoin(organization_logos, eq(organization_logos.organization_id, organizations.id))
      .where(eq(organizations.id, organizationId));
    if (!row) throw new NotFoundException("Company not found.");
    return { ...row, logoUpdatedAt: row.logoUpdatedAt?.toISOString() ?? null };
  }

  /** Saves every field; an empty one is cleared. */
  async save(organizationId: string, userId: string, details: CompanyDetails): Promise<CompanyProfile> {
    const clean = (value: string | null | undefined) => value?.trim() || null;
    const values = {
      name: details.name.trim(),
      address: clean(details.address),
      city: clean(details.city),
      country: clean(details.country),
      phone: clean(details.phone),
      contact_email: clean(details.email),
      website: clean(details.website),
    };
    await this.db.transaction(async (tx) => {
      await tx.update(organizations).set({ ...values, updated_at: new Date() }).where(eq(organizations.id, organizationId));
      await tx.insert(audit_logs).values({
        organization_id: organizationId,
        user_id: userId,
        action: "COMPANY_PROFILE_UPDATED",
        entity: "organizations",
        entity_id: organizationId,
        details: values,
      });
    });
    return this.get(organizationId);
  }

  async saveLogo(organizationId: string, userId: string, file: UploadedImage | undefined): Promise<CompanyProfile> {
    if (!file?.buffer?.length) throw new BadRequestException("Choose a logo to upload.");
    if (file.size > COMPANY_LOGO_MAX_BYTES) throw new BadRequestException("The logo is too large (max 1 MB).");
    const type = imageType(file.buffer);
    if (!type) throw new BadRequestException("The logo must be a PNG or JPEG image.");
    const now = new Date();
    await this.db.transaction(async (tx) => {
      await tx
        .insert(organization_logos)
        .values({ organization_id: organizationId, content_type: type, data: file.buffer, updated_at: now })
        .onConflictDoUpdate({ target: organization_logos.organization_id, set: { content_type: type, data: file.buffer, updated_at: now } });
      await tx.insert(audit_logs).values({
        organization_id: organizationId,
        user_id: userId,
        action: "COMPANY_LOGO_CHANGED",
        entity: "organizations",
        entity_id: organizationId,
      });
    });
    return this.get(organizationId);
  }

  async removeLogo(organizationId: string, userId: string): Promise<CompanyProfile> {
    await this.db.transaction(async (tx) => {
      await tx.delete(organization_logos).where(eq(organization_logos.organization_id, organizationId));
      await tx.insert(audit_logs).values({
        organization_id: organizationId,
        user_id: userId,
        action: "COMPANY_LOGO_REMOVED",
        entity: "organizations",
        entity_id: organizationId,
      });
    });
    return this.get(organizationId);
  }

  /** The logo's bytes, or null without one. */
  async logo(organizationId: string): Promise<{ contentType: string; data: Buffer } | null> {
    const [row] = await this.db
      .select({ contentType: organization_logos.content_type, data: organization_logos.data })
      .from(organization_logos)
      .where(eq(organization_logos.organization_id, organizationId));
    return row ?? null;
  }
}
