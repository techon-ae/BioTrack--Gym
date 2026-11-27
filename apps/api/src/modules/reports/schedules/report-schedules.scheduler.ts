import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { organizations, report_schedules, runWithTenant, and, eq, inArray } from "@biometric/db";
import { DatabaseService } from "../../../database/database.service";
import { ReportSchedulesService } from "./report-schedules.service";

/**
 * Looks every minute for scheduled reports that are due. Set REPORT_SCHEDULE_INTERVAL_SECONDS=0 to
 * switch it off.
 */
@Injectable()
export class ReportSchedulesScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ReportSchedulesScheduler.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly schedules: ReportSchedulesService
  ) {}

  onModuleInit() {
    const seconds = Number(process.env.REPORT_SCHEDULE_INTERVAL_SECONDS ?? 60);
    if (!Number.isFinite(seconds) || seconds <= 0) return;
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
      // Only companies that have an active schedule; suspended companies send nothing.
      const orgs = await this.databaseService.db
        .selectDistinct({ id: organizations.id })
        .from(report_schedules)
        .innerJoin(organizations, eq(report_schedules.organization_id, organizations.id))
        .where(and(eq(report_schedules.is_active, true), inArray(organizations.status, ["TRIAL", "ACTIVE"])));
      for (const org of orgs) {
        try {
          await runWithTenant(org.id, () => this.schedules.runDue(org.id));
        } catch (err) {
          this.logger.warn(`Scheduled reports failed for company ${org.id}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
    } catch (err) {
      this.logger.warn(`Scheduled reports failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      this.running = false;
    }
  }
}
