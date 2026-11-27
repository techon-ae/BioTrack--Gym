import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { audit_logs, organizations, sessions, users, and, eq, inArray, sql } from "@biometric/db";
import { expiryAction, localDateOf } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { MailerService } from "../../common/mail/mailer.service";

const longDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/**
 * Acts on each company's "valid until" date, in its own time zone: emails the company administrators 14
 * and 3 days before, suspends the company the day after, and reactivates a company suspended that way once
 * its date is moved forward or removed. Set EXPIRY_CHECK_INTERVAL_SECONDS=0 to switch it off.
 */
@Injectable()
export class CompanyExpiryService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CompanyExpiryService.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly mailer: MailerService
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  onModuleInit() {
    const seconds = Number(process.env.EXPIRY_CHECK_INTERVAL_SECONDS ?? 300);
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    setTimeout(() => void this.tick(), 15_000).unref();
    this.timer = setInterval(() => void this.tick(), seconds * 1000);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async tick() {
    if (this.running) return;
    this.running = true;
    try {
      // Companies with an end date, and those waiting to come back.
      const companies = await this.db
        .select({ id: organizations.id })
        .from(organizations)
        .where(sql`${organizations.valid_until} IS NOT NULL OR ${organizations.suspended_for_expiry}`);
      for (const company of companies) {
        try {
          await this.check(company.id);
        } catch (err) {
          this.logger.warn(`Expiry check failed for company ${company.id}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
    } catch (err) {
      this.logger.warn(`Expiry check failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      this.running = false;
    }
  }

  /** Does whatever is due for one company now. */
  async check(organizationId: string) {
    const [company] = await this.db.select().from(organizations).where(eq(organizations.id, organizationId));
    if (!company || company.status === "CANCELLED") return;
    const today = localDateOf(new Date(), company.default_timezone || "Asia/Dubai");

    if (company.status === "SUSPENDED") {
      // Only a company this service suspended comes back by itself; one suspended by hand stays so.
      if (company.suspended_for_expiry && (!company.valid_until || company.valid_until >= today)) await this.reactivate(organizationId);
      return;
    }

    const action = expiryAction(
      {
        validUntil: company.valid_until,
        warnedEarlyFor: company.expiry_warned_early_for,
        warnedLateFor: company.expiry_warned_late_for,
        handledFor: company.expiry_handled_for,
      },
      today
    );
    if (action?.kind === "suspend") await this.suspend(organizationId, company.valid_until!);
    if (action?.kind === "warn") await this.warn(organizationId, company.name, company.valid_until!, action.stage, action.daysLeft);
  }

  private async suspend(organizationId: string, validUntil: string) {
    await this.db.transaction(async (tx) => {
      // Conditional, so that of two API copies only one suspends and writes the record.
      const [changed] = await tx
        .update(organizations)
        .set({ status: "SUSPENDED", suspended_at: new Date(), suspended_for_expiry: true, expiry_handled_for: validUntil, updated_at: new Date() })
        .where(and(eq(organizations.id, organizationId), inArray(organizations.status, ["TRIAL", "ACTIVE"])))
        .returning({ id: organizations.id });
      if (!changed) return;
      await tx.update(sessions).set({ revoked_at: new Date() }).where(eq(sessions.organization_id, organizationId));
      await tx.insert(audit_logs).values({
        organization_id: organizationId,
        action: "COMPANY_EXPIRED",
        entity: "organizations",
        entity_id: organizationId,
        details: { endDate: validUntil },
      });
    });
  }

  private async reactivate(organizationId: string) {
    await this.db.transaction(async (tx) => {
      const [changed] = await tx
        .update(organizations)
        .set({ status: "ACTIVE", suspended_at: null, suspended_for_expiry: false, updated_at: new Date() })
        .where(and(eq(organizations.id, organizationId), eq(organizations.status, "SUSPENDED"), eq(organizations.suspended_for_expiry, true)))
        .returning({ id: organizations.id });
      if (!changed) return;
      await tx.insert(audit_logs).values({
        organization_id: organizationId,
        action: "COMPANY_RENEWED",
        entity: "organizations",
        entity_id: organizationId,
      });
    });
  }

  /** Emails the company administrators. Left to try again later when email is not set up or fails. */
  private async warn(organizationId: string, companyName: string, validUntil: string, stage: "early" | "late", daysLeft: number) {
    if (!this.mailer.isConfigured()) return;
    const admins = await this.db
      .select({ email: users.email })
      .from(users)
      .where(
        and(
          eq(users.organization_id, organizationId),
          eq(users.role, "COMPANY_ADMIN"),
          eq(users.is_active, true),
          sql`${users.email} IS NOT NULL`
        )
      );
    if (admins.length === 0) return;
    const when = daysLeft === 0 ? "today" : `in ${daysLeft} day${daysLeft === 1 ? "" : "s"}`;
    await this.mailer.send({
      to: admins.map((a) => a.email!),
      subject: `Your BioTrack access ends ${when}`,
      text: [
        "Hello,",
        "",
        `The BioTrack account of ${companyName} ends ${when}, on ${longDate(validUntil)}.`,
        "The day after, the account is suspended and nobody in your company can sign in until it is renewed.",
        "Punches from your devices are still saved.",
        "",
        "Contact your BioTrack provider to renew.",
      ].join("\n"),
    });
    // A late warning also settles the early one, so it is not sent afterwards.
    await this.db
      .update(organizations)
      .set(
        stage === "late"
          ? { expiry_warned_late_for: validUntil, expiry_warned_early_for: validUntil }
          : { expiry_warned_early_for: validUntil }
      )
      .where(eq(organizations.id, organizationId));
  }
}
