import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from "@nestjs/common";
import { from, mergeMap, type Observable } from "rxjs";
import { runWithTenant, errorText } from "@biometric/db";
import { addDays } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { RecalcQueueService } from "../attendance-queue/recalc-queue.service";
import { RosterService } from "./roster.service";

/**
 * Before any change (POST, PATCH, DELETE) to shifts, time tables, breaks or assignments, lock every
 * finished day first. That way an edit can only ever affect today and later, never a day that has
 * already been worked.
 *
 * After a successful change, today's attendance (and the days either side, to cover every time
 * zone and night shifts) is queued for recalculation for everyone, since past days cannot change.
 */
@Injectable()
export class RosterLockInterceptor implements NestInterceptor {
  private readonly logger = new Logger(RosterLockInterceptor.name);

  constructor(
    private readonly roster: RosterService,
    private readonly recalc: RecalcQueueService,
    private readonly databaseService: DatabaseService
  ) {}

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    const req = context.switchToHttp().getRequest<{
      method: string;
      user?: { organizationId?: string };
    }>();
    const organizationId = req.user?.organizationId;
    if (req.method === "GET" || !organizationId) return next.handle();

    await this.roster.lockBeforeChange(organizationId);
    return next.handle().pipe(mergeMap((body) => from(this.queueToday(organizationId).then(() => body))));
  }

  private async queueToday(organizationId: string): Promise<void> {
    const today = new Date().toISOString().slice(0, 10);
    try {
      await runWithTenant(organizationId, () =>
        this.recalc.queueRange(this.databaseService.db, organizationId, { all: true }, addDays(today, -1), addDays(today, 1))
      );
    } catch (err) {
      // The change itself is saved; the nightly sweep will still pick these days up.
      this.logger.warn(`Could not queue today's attendance after a shift change: ${errorText(err)}`);
    }
  }
}
