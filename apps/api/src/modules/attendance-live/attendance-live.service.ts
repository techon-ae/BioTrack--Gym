import { Injectable, Logger, type MessageEvent } from "@nestjs/common";
import { employees, and, eq, runWithTenant, errorText } from "@biometric/db";
import { LIVE_MAX_DAYS_PER_MESSAGE, type AttendanceLiveMessage, type ResolvedScope } from "@biometric/shared";
import {
  EMPTY,
  Observable,
  bufferTime,
  catchError,
  defer,
  filter,
  from,
  interval,
  map,
  merge,
  of,
  shareReplay,
  switchMap,
  takeUntil,
  timer,
  withLatestFrom,
} from "rxjs";
import { DatabaseService } from "../../database/database.service";
import { employeeWhere } from "../../common/scope/scope-filter";
import { AttendanceEventsService, type AttendanceEvent } from "./attendance-events.service";

/** Changes are collected for this long and sent as one message. */
const BATCH_MS = 1_000;
/** A comment line keeps proxies (nginx, load balancers) from closing a quiet stream. */
const HEARTBEAT_MS = 25_000;
/** How long the browser waits before reconnecting. */
const RETRY_MS = 3_000;
/** The stream ends after this long; the browser reconnects, which checks the login again. */
const MAX_STREAM_MS = 15 * 60_000;
/** The list of people in the viewer's data access is reloaded this often. */
const SCOPE_REFRESH_MS = 5 * 60_000;

/** Whose changes a stream may carry. */
export type LiveViewer = { kind: "scope"; scope: ResolvedScope } | { kind: "self"; employeeId: string };

/**
 * Turns the internal event bus into one stream per browser tab.
 *
 * Safety: an event reaches a viewer only when it is about their own company and inside
 * their data access, by the same rule as the attendance list (branch or department the
 * day was worked in; group members; or their own days). The
 * message holds ids and dates only; the browser fetches real data through guarded endpoints.
 */
@Injectable()
export class AttendanceLiveService {
  private readonly logger = new Logger("AttendanceLive");

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly events: AttendanceEventsService
  ) {}

  get enabled(): boolean {
    return this.events.enabled;
  }

  stream(orgId: string, viewer: LiveViewer): Observable<MessageEvent> {
    const ofOrg$ = this.events.events$.pipe(filter((e) => e.orgId === orgId));
    const visible$ = this.visibleTo(orgId, viewer, ofOrg$);

    const batches$ = visible$.pipe(
      bufferTime(BATCH_MS),
      filter((batch) => batch.length > 0),
      map((batch): MessageEvent => ({ type: "change", data: toMessage(batch) }))
    );
    const heartbeat$ = interval(HEARTBEAT_MS).pipe(map((): MessageEvent => ({ comment: "ping" })));
    // First message: tells the browser how long to wait before reconnecting.
    const hello$ = of<MessageEvent>({ type: "ready", data: "1", retry: RETRY_MS });

    return merge(hello$, batches$, heartbeat$).pipe(takeUntil(timer(MAX_STREAM_MS)));
  }

  private visibleTo(orgId: string, viewer: LiveViewer, events$: Observable<AttendanceEvent>): Observable<AttendanceEvent> {
    if (viewer.kind === "self") {
      // The employee portal only cares about its own days, never the queue.
      return events$.pipe(filter((e) => e.kind === "day" && e.employeeId === viewer.employeeId));
    }
    // Same rule as the attendance list: a day belongs to the branch and department it was worked in.
    const f = viewer.scope.employees;
    if (f.by === "ALL") return events$;
    if (f.by === "BRANCH") {
      const ids = new Set(f.ids);
      return events$.pipe(filter((e) => e.kind === "queue" || ids.has(e.branchId)));
    }
    if (f.by === "DEPARTMENT") {
      const ids = new Set(f.ids);
      return events$.pipe(filter((e) => e.kind === "queue" || ids.has(e.departmentId)));
    }
    if (f.by === "SELF") {
      return events$.pipe(filter((e) => e.kind === "queue" || (!!f.id && e.employeeId === f.id)));
    }

    // Group access (membership has no history): keep a set of the members, reloaded now and then.
    const allowed$ = timer(0, SCOPE_REFRESH_MS).pipe(
      switchMap(() =>
        defer(() => from(this.peopleInScope(orgId, viewer.scope))).pipe(
          catchError((err: Error) => {
            this.logger.warn(`Could not load data access for the live stream: ${errorText(err)}`);
            return EMPTY; // keep the last good set
          })
        )
      ),
      shareReplay({ bufferSize: 1, refCount: true })
    );
    // Events before the first set has loaded are dropped; the browser refetches on connect anyway.
    return events$.pipe(
      withLatestFrom(allowed$),
      filter(([e, ids]) => e.kind === "queue" || ids.has(e.employeeId)),
      map(([e]) => e)
    );
  }

  private peopleInScope(orgId: string, scope: ResolvedScope): Promise<Set<string>> {
    // Timers run outside the request, so set the tenant again for row-level security.
    return runWithTenant(orgId, async () => {
      const rows = await this.databaseService.db
        .select({ id: employees.id })
        .from(employees)
        .where(and(eq(employees.organization_id, orgId), employeeWhere(scope)));
      return new Set(rows.map((r) => r.id));
    });
  }
}

/** One batch of events as the message the browser gets (days de-duplicated). */
function toMessage(batch: AttendanceEvent[]): AttendanceLiveMessage {
  const days = new Map<string, { employeeId: string; workDate: string }>();
  let queue = false;
  for (const e of batch) {
    if (e.kind === "queue") queue = true;
    else days.set(`${e.employeeId}|${e.workDate}`, { employeeId: e.employeeId, workDate: e.workDate });
  }
  if (days.size > LIVE_MAX_DAYS_PER_MESSAGE) return { days: [], queue: true, refetchAll: true };
  return { days: [...days.values()], queue, refetchAll: false };
}
