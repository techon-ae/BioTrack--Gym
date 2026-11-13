import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Observable, Subject } from "rxjs";

/** Something about attendance changed. Never leaves the server as is (see AttendanceLiveService). */
export type AttendanceEvent =
  | {
      kind: "day";
      orgId: string;
      employeeId: string;
      workDate: string;
      /** Branch and department the day was worked in (as saved on the row). */
      branchId: string;
      departmentId: string;
    }
  | { kind: "queue"; orgId: string };

/**
 * In-process event bus for live attendance updates.
 *
 * The attendance engine only runs inside the API process (queue consumer and "recalculate
 * this day"), so every saved day passes through here. One API process is enough today;
 * running several API copies would need a shared bus (for example Postgres LISTEN/NOTIFY
 * on a direct, non-pooled connection) so a browser on copy B hears about work done on copy A.
 * Until then, browsers fall back to polling once a minute, so nothing is ever lost.
 *
 * Env: ATTENDANCE_LIVE=false switches the stream off (browsers then poll as before).
 */
@Injectable()
export class AttendanceEventsService {
  private readonly logger = new Logger("AttendanceLive");
  private readonly subject = new Subject<AttendanceEvent>();
  readonly enabled: boolean;

  constructor(config: ConfigService) {
    this.enabled = String(config.get("ATTENDANCE_LIVE") ?? "true").toLowerCase() !== "false";
    if (!this.enabled) this.logger.log("Live attendance updates are off (ATTENDANCE_LIVE=false)");
  }

  get events$(): Observable<AttendanceEvent> {
    return this.subject.asObservable();
  }

  /** A day's saved result was written or removed. Call only after the transaction committed. */
  dayChanged(day: { orgId: string; employeeId: string; workDate: string; branchId: string; departmentId: string }): void {
    if (this.enabled) this.subject.next({ kind: "day", ...day });
  }

  /** Days were added to or removed from the recalculation queue. */
  queueChanged(orgId: string): void {
    if (this.enabled) this.subject.next({ kind: "queue", orgId });
  }
}
