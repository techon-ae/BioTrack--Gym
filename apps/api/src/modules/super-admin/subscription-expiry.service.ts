import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import {
  audit_logs,
  company_subscriptions,
  organizations,
  sessions,
  users,
  and,
  eq,
  inArray,
  sql,
  type CompanySubscriptionRow,
} from "@biometric/db";
import { currentSubscription, expiryAction, localDateOf } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { MailerService } from "../../common/mail/mailer.service";

export const asExpiryItem = (row: CompanySubscriptionRow) => ({
  id: row.id,
  planName: row.plan_name,
  startsOn: row.starts_on,
  endsOn: row.ends_on,
  cancelledAt: row.cancelled_at,
  expiryHandledAt: row.expiry_handled_at,
  warnedEarlyAt: row.warned_early_at,
  warnedLateAt: row.warned_late_at,
});

const longDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/**
 * Acts on subscription end dates, in each company's own time zone: emails the company administrators 14
 * and 3 days before, suspends the company the day after, and reactivates a company suspended that way once a
 * subscription covers today again. Set SUBSCRIPTION_CHECK_INTERVAL_SECONDS=0 to switch it off.
 */
@Injectable()
export class SubscriptionExpiryService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SubscriptionExpiryService.name);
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
    const seconds = Number(process.env.SUBSCRIPTION_CHECK_INTERVAL_SECONDS ?? 300);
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
      const companies = await this.db
        .selectDistinct({ id: organizations.id })
        .from(organizations)
        .innerJoin(company_subscriptions, eq(company_subscriptions.organization_id, organizations.id));
      for (const company of companies) {
        try {
          await this.check(company.id);
        } catch (err) {
          this.logger.warn(`Subscription check failed for company ${company.id}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
    } catch (err) {
      this.logger.warn(`Subscription check failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      this.running = false;
    }
  }

  /** Does whatever is due for one company now. */
  async check(organizationId: string) {
    const [company] = await this.db
      .select({
        name: organizations.name,
        status: organizations.status,
        timeZone: organizations.default_timezone,
        bySubscription: organizations.suspended_for_subscription,
      })
      .from(organizations)
      .where(eq(organizations.id, organizationId));
    if (!company || company.status === "CANCELLED") return;
    const rows = await this.db.select().from(company_subscriptions).where(eq(company_subscriptions.organization_id, organizationId));
    const list = rows.map(asExpiryItem);
    const today = localDateOf(new Date(), company.timeZone || "Asia/Dubai");

    if (company.status === "SUSPENDED") {
      // Only a company this service suspended comes back by itself; one suspended by hand stays so.
      const current = currentSubscription(list, today);
      if (company.bySubscription && current && current.startsOn <= today && today <= current.endsOn) {
        await this.reactivate(organizationId, current.id, current.planName);
      }
      return;
    }

    const action = expiryAction(list, today);
    if (action?.kind === "suspend") await this.suspend(organizationId, action.subscription);
    if (action?.kind === "warn") {
      const done = action.stage === "late" ? action.subscription.warnedLateAt : action.subscription.warnedEarlyAt;
      if (!done) await this.warn(organizationId, company.name, action.subscription, action.stage, action.daysLeft);
    }
  }

  private async suspend(organizationId: string, ended: { id: string; planName: string; endsOn: string }) {
    await this.db.transaction(async (tx) => {
      // Conditional, so that of two API copies only one suspends and writes the record.
      const [changed] = await tx
        .update(organizations)
        .set({ status: "SUSPENDED", suspended_at: new Date(), suspended_for_subscription: true, updated_at: new Date() })
        .where(and(eq(organizations.id, organizationId), inArray(organizations.status, ["TRIAL", "ACTIVE"])))
        .returning({ id: organizations.id });
      if (!changed) return;
      await tx.update(company_subscriptions).set({ expiry_handled_at: new Date() }).where(eq(company_subscriptions.id, ended.id));
      await tx.update(sessions).set({ revoked_at: new Date() }).where(eq(sessions.organization_id, organizationId));
      await tx.insert(audit_logs).values({
        organization_id: organizationId,
        action: "SUBSCRIPTION_EXPIRED",
        entity: "organizations",
        entity_id: organizationId,
        details: { name: ended.planName, endDate: ended.endsOn },
      });
    });
  }

  private async reactivate(organizationId: string, subscriptionId: string, planName: string) {
    await this.db.transaction(async (tx) => {
      const [changed] = await tx
        .update(organizations)
        .set({ status: "ACTIVE", suspended_at: null, suspended_for_subscription: false, updated_at: new Date() })
        .where(and(eq(organizations.id, organizationId), eq(organizations.status, "SUSPENDED"), eq(organizations.suspended_for_subscription, true)))
        .returning({ id: organizations.id });
      if (!changed) return;
      await tx.insert(audit_logs).values({
        organization_id: organizationId,
        action: "SUBSCRIPTION_REACTIVATED",
        entity: "company_subscriptions",
        entity_id: subscriptionId,
        details: { name: planName },
      });
    });
  }

  /** Emails the company administrators. Left to try again later when email is not set up or fails. */
  private async warn(
    organizationId: string,
    companyName: string,
    subscription: { id: string; planName: string; endsOn: string },
    stage: "early" | "late",
    daysLeft: number
  ) {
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
      subject: `Your BioTrack subscription ends ${when}`,
      text: [
        `Hello,`,
        "",
        `The ${subscription.planName} subscription of ${companyName} ends ${when}, on ${longDate(subscription.endsOn)}.`,
        "The day after, the account is suspended and nobody in your company can sign in until it is renewed.",
        "Punches from your devices are still saved.",
        "",
        "Contact your BioTrack provider to renew.",
      ].join("\n"),
    });
    // A late warning also settles the early one, so it is not sent afterwards.
    await this.db
      .update(company_subscriptions)
      .set(stage === "late" ? { warned_late_at: new Date(), warned_early_at: new Date() } : { warned_early_at: new Date() })
      .where(eq(company_subscriptions.id, subscription.id));
  }
}
