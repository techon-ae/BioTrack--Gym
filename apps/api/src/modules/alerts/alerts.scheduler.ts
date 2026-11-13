import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { inArray, organizations, runWithTenant } from "@biometric/db";
import { localDateOf } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { AlertRunnerService } from "./alert-runner.service";

/**
 * Checks every active company on a timer and sends the alerts that are due today. Running it
 * more than once a day, or on several API instances, is safe: the unique key on alert_logs
 * stops the same alert being made twice. Set ALERTS_CHECK_INTERVAL_MINUTES=0 to switch it off.
 */
@Injectable()
export class AlertsScheduler implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly runner: AlertRunnerService
  ) {}

  onModuleInit() {
    const minutes = Number(process.env.ALERTS_CHECK_INTERVAL_MINUTES ?? 60);
    if (!Number.isFinite(minutes) || minutes <= 0) return;
    setTimeout(() => void this.tick(), 30_000).unref();
    this.timer = setInterval(() => void this.tick(), minutes * 60_000);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async tick() {
    if (this.running) return;
    this.running = true;
    try {
      // Suspended companies get no alerts.
      const orgs = await this.databaseService.db
        .select({ id: organizations.id, timeZone: organizations.default_timezone })
        .from(organizations)
        .where(inArray(organizations.status, ["TRIAL", "ACTIVE"]));
      for (const org of orgs) {
        try {
          const today = localDateOf(new Date(), org.timeZone || "Asia/Dubai");
          await runWithTenant(org.id, () => this.runner.runForOrganization(org.id, today));
        } catch (err) {
          console.warn(`Alert run failed for company ${org.id}:`, err);
        }
      }
    } catch (err) {
      console.warn("Alert run failed:", err);
    } finally {
      this.running = false;
    }
  }
}
