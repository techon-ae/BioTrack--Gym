import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { attendance_sweeps, runWithTenant, sql, errorText } from "@biometric/db";
import { addDays, localDateOf } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { RecalcQueueService } from "../attendance-queue/recalc-queue.service";
import { AttendanceEngineService } from "./attendance-engine.service";
import { AttendanceInputsService } from "./attendance-inputs.service";
import { AttendanceEventsService } from "../attendance-live/attendance-events.service";

interface Claimed {
  id: string; // bigint comes back as text
  organization_id: string;
  employee_id: string;
  work_date: string;
  /** Exact text form, so the "still the same request?" check keeps microseconds. */
  queued_at: string;
}

/** Days a sweep queues per company per tick (so a long backlog cannot block the timer). */
const SWEEP_DAYS_PER_TICK = 31;
/** A day counts as finished once the following noon has passed (night shifts end by morning). */
const DAY_SETTLE_MS = 12 * 3600_000;

const num = (config: ConfigService, key: string, fallback: number) => {
  const v = Number(config.get(key) ?? fallback);
  return Number.isFinite(v) && v >= 0 ? v : fallback;
};

/**
 * Background side of the attendance engine, inside the API process.
 *
 *  - Every few seconds it claims queued employee-days (any API instance can run this:
 *    rows are claimed with FOR UPDATE SKIP LOCKED plus a lease) and works them out.
 *    A day is removed from the queue only if nobody queued it again meanwhile.
 *  - Every few minutes it sweeps: it queues each company's finished days for every
 *    employee, so absent days are written and older days are filled in. The cursor in
 *    `attendance_sweeps` stops while a company is suspended and catches up after.
 *    The same pass queues days still marked provisional, so they become final.
 *
 * Suspended and cancelled companies are skipped. Env: ATTENDANCE_INTERVAL_SECONDS
 * (default 5, 0 = off), ATTENDANCE_BATCH (200), ATTENDANCE_CONCURRENCY (4),
 * ATTENDANCE_LEASE_SECONDS (120), ATTENDANCE_SWEEP_MINUTES (15).
 */
@Injectable()
export class AttendanceQueueConsumer implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger("AttendanceEngine");
  private readonly intervalMs: number;
  private readonly batch: number;
  private readonly concurrency: number;
  private readonly leaseSeconds: number;
  private readonly sweepMs: number;
  private timer?: NodeJS.Timeout;
  private starter?: NodeJS.Timeout;
  private running = false;
  private lastSweep = 0;
  /** The last day queued for each company, so "today" is queued once a day (people with no punch get their row). */
  private readonly todayQueued = new Map<string, string>();

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly engine: AttendanceEngineService,
    private readonly inputs: AttendanceInputsService,
    private readonly queue: RecalcQueueService,
    private readonly events: AttendanceEventsService,
    config: ConfigService
  ) {
    this.intervalMs = num(config, "ATTENDANCE_INTERVAL_SECONDS", 5) * 1000;
    this.batch = Math.max(1, num(config, "ATTENDANCE_BATCH", 200));
    this.concurrency = Math.max(1, num(config, "ATTENDANCE_CONCURRENCY", 4));
    this.leaseSeconds = Math.max(10, num(config, "ATTENDANCE_LEASE_SECONDS", 120));
    this.sweepMs = num(config, "ATTENDANCE_SWEEP_MINUTES", 15) * 60_000;
  }

  private get db() {
    return this.databaseService.db;
  }

  onModuleInit() {
    if (this.intervalMs <= 0) {
      this.logger.log("Attendance engine is off (ATTENDANCE_INTERVAL_SECONDS=0)");
      return;
    }
    // Start a little after boot so start-up work is not slowed down.
    this.starter = setTimeout(() => {
      void this.tick();
      this.timer = setInterval(() => void this.tick(), this.intervalMs);
    }, 10_000);
  }

  onModuleDestroy() {
    if (this.starter) clearTimeout(this.starter);
    if (this.timer) clearInterval(this.timer);
  }

  /** One pass: maybe sweep, then work through the queue until it is empty (bounded). */
  async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      if (this.sweepMs > 0 && Date.now() - this.lastSweep >= this.sweepMs) {
        this.lastSweep = Date.now();
        await this.sweep();
      }
      let done = 0;
      for (let round = 0; round < 20; round++) {
        const claimed = await this.drainOnce();
        done += claimed;
        if (claimed < this.batch) break;
      }
      if (done > 0) this.logger.log(`Worked out ${done} attendance day(s)`);
    } catch (err) {
      this.logger.error(`Attendance tick failed: ${errorText(err)}`);
    } finally {
      this.running = false;
    }
  }

  private async claim(): Promise<Claimed[]> {
    const result = await this.db.execute(sql`
      WITH picked AS (
        SELECT q.id
        FROM attendance_recalc_queue q
        JOIN organizations o ON o.id = q.organization_id
        WHERE o.status IN ('TRIAL', 'ACTIVE')
          AND q.not_before <= now()
          AND (q.lease_until IS NULL OR q.lease_until < now())
        ORDER BY q.not_before, q.id
        LIMIT ${this.batch}
        FOR UPDATE OF q SKIP LOCKED
      )
      UPDATE attendance_recalc_queue q
      SET lease_until = now() + make_interval(secs => ${this.leaseSeconds}), attempts = q.attempts + 1
      FROM picked
      WHERE q.id = picked.id
      RETURNING q.id, q.organization_id, q.employee_id, q.work_date::text AS work_date, q.queued_at::text AS queued_at
    `);
    return result.rows as unknown as Claimed[];
  }

  private async drainOnce(): Promise<number> {
    const claimed = await this.claim();
    const byOrg = new Map<string, Claimed[]>();
    for (const c of claimed) byOrg.set(c.organization_id, [...(byOrg.get(c.organization_id) ?? []), c]);

    for (const [orgId, items] of byOrg) {
      try {
        await runWithTenant(orgId, async () => {
          const dates = items.map((i) => i.work_date).sort();
          const snap = await this.inputs.snapshot(orgId, [...new Set(items.map((i) => i.employee_id))], dates[0], dates[dates.length - 1]);
          for (let i = 0; i < items.length; i += this.concurrency) {
            await Promise.all(items.slice(i, i + this.concurrency).map((item) => this.process(snap, item)));
          }
        });
      } finally {
        // Pending and failed counts moved: live pages refresh their progress.
        this.events.queueChanged(orgId);
      }
    }
    return claimed.length;
  }

  private async process(snap: Awaited<ReturnType<AttendanceInputsService["snapshot"]>>, item: Claimed): Promise<void> {
    try {
      await this.engine.recalculate(snap, item.employee_id, item.work_date);
      const removed = await this.db.execute(
        sql`DELETE FROM attendance_recalc_queue WHERE id = ${item.id} AND queued_at = ${item.queued_at}::timestamptz`
      );
      // Queued again while we worked: keep it, and let the next pass pick it up.
      if (!removed.rowCount) {
        await this.db.execute(sql`UPDATE attendance_recalc_queue SET lease_until = NULL WHERE id = ${item.id}`);
      }
    } catch (err) {
      const message = errorText(err).slice(0, 500);
      this.logger.warn(`Day ${item.work_date} of employee ${item.employee_id} failed: ${message}`);
      // Try again later, waiting longer after each failure (2, 4, 8 ... up to 60 minutes).
      await this.db.execute(sql`
        UPDATE attendance_recalc_queue
        SET lease_until = NULL, last_error = ${message},
            not_before = now() + make_interval(mins => LEAST(power(2, attempts)::int, 60))
        WHERE id = ${item.id}
      `);
    }
  }

  /** Queues the provisional days not worked out recently. A day already queued keeps its retry back-off. */
  private async queueUnfinished(organizationId: string): Promise<number> {
    const result = await this.db.execute(sql`
      INSERT INTO attendance_recalc_queue (organization_id, employee_id, work_date)
      SELECT organization_id, employee_id, work_date
      FROM daily_attendances
      WHERE organization_id = ${organizationId}
        AND provisional
        AND work_date >= current_date - ${this.queue.retroDays}::int
        AND calculated_at < now() - interval '10 minutes'
      ON CONFLICT (employee_id, work_date) DO NOTHING
    `);
    return result.rowCount ?? 0;
  }

  /** Queues each company's finished days that the cursor has not reached yet. */
  async sweep(): Promise<void> {
    const result = await this.db.execute(sql`
      SELECT o.id, o.default_timezone AS tz, s.swept_through::text AS swept
      FROM organizations o
      LEFT JOIN attendance_sweeps s ON s.organization_id = o.id
      WHERE o.status IN ('TRIAL', 'ACTIVE')
    `);
    const now = Date.now();
    for (const org of result.rows as { id: string; tz: string; swept: string | null }[]) {
      const finished = addDays(localDateOf(new Date(now - DAY_SETTLE_MS), org.tz), -1);
      // Swept past what has finished: the server clock ran ahead and was put right. Those days have not
      // really been swept, so start again from as far back as the engine reaches.
      const clockWasAhead = org.swept !== null && org.swept > addDays(finished, 1);
      const start =
        org.swept && !clockWasAhead ? addDays(org.swept, 1) : this.queue.retroFloor(localDateOf(new Date(now), org.tz));
      // Today, once a day: everyone with a shift gets a "Not in yet" row until their first punch.
      const today = localDateOf(new Date(now), org.tz);
      if (this.todayQueued.get(org.id) !== today) {
        try {
          const queuedToday = await runWithTenant(org.id, () => this.db.transaction((tx) => this.queue.queueRange(tx, org.id, { all: true }, today, today)));
          this.todayQueued.set(org.id, today);
          if (queuedToday > 0) this.events.queueChanged(org.id);
        } catch (err) {
          this.logger.warn(`Queueing today for company ${org.id} failed: ${errorText(err)}`);
        }
      }
      // Days saved while still running ("Not in yet", "so far") are worked out again, so they become
      // final soon after the shift's punch window closes without anyone pressing Recalculate.
      try {
        const reopened = await runWithTenant(org.id, () => this.queueUnfinished(org.id));
        if (reopened > 0) this.events.queueChanged(org.id);
      } catch (err) {
        this.logger.warn(`Queueing unfinished days for company ${org.id} failed: ${errorText(err)}`);
      }
      if (start > finished) continue;
      const lastCandidate = addDays(start, SWEEP_DAYS_PER_TICK - 1);
      const end = lastCandidate < finished ? lastCandidate : finished;
      try {
        const queued = await runWithTenant(org.id, () =>
          this.db.transaction(async (tx) => {
            const count = await this.queue.queueRange(tx, org.id, { all: true }, start, end);
            // Results for days that have not come cannot be right.
            if (clockWasAhead) {
              await tx.execute(sql`DELETE FROM daily_attendances WHERE organization_id = ${org.id} AND work_date > current_date + 1`);
            }
            await tx
              .insert(attendance_sweeps)
              .values({ organization_id: org.id, swept_through: end, updated_at: new Date() })
              .onConflictDoUpdate({
                target: attendance_sweeps.organization_id,
                set: { swept_through: end, updated_at: new Date() },
              });
            return count;
          })
        );
        if (queued > 0) this.events.queueChanged(org.id);
      } catch (err) {
        this.logger.warn(`Sweep for company ${org.id} failed: ${errorText(err)}`);
      }
    }
  }
}
