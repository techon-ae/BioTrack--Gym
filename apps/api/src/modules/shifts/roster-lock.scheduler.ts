import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { organizations, inArray, runWithTenant } from "@biometric/db";
import { DatabaseService } from "../../database/database.service";
import { RosterService } from "./roster.service";

/**
 * Locks every finished day for every company, on a timer, so history is recorded even when
 * nobody edits anything. Safe to run on several API instances at once (locking only inserts and
 * skips days that are already locked). Set ROSTER_LOCK_INTERVAL_MINUTES=0 to switch it off.
 */
@Injectable()
export class RosterLockScheduler implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly roster: RosterService
  ) {}

  onModuleInit() {
    const minutes = Number(process.env.ROSTER_LOCK_INTERVAL_MINUTES ?? 30);
    if (!Number.isFinite(minutes) || minutes <= 0) return;
    setTimeout(() => void this.tick(), 20_000).unref();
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
      const orgs = await this.databaseService.db
        .select({ id: organizations.id })
        .from(organizations)
        .where(inArray(organizations.status, ["TRIAL", "ACTIVE", "SUSPENDED"]));
      for (const org of orgs) {
        try {
          await runWithTenant(org.id, async () => {
            await this.roster.lockThrough(org.id, await this.roster.yesterday(org.id));
          });
        } catch (err) {
          console.warn(`Roster lock failed for company ${org.id}:`, err);
        }
      }
    } catch (err) {
      console.warn("Roster lock run failed:", err);
    } finally {
      this.running = false;
    }
  }
}
