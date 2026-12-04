import { Injectable } from "@nestjs/common";
import { punches, devices, employees, branches, departments, requests, users, eq, and, desc, sql } from "@biometric/db";
import type { ResolvedScope } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { employeeWhere } from "../../common/scope/scope-filter";

export interface PunchFilters {
  branchId?: string;
  employeeId?: string;
  from?: string;
  to?: string;
  /** "YYYY-MM-DD": first and last local day, in each punch's branch time zone. */
  fromDay?: string;
  toDay?: string;
  /** Only punches made from the app. */
  appOnly?: boolean;
}

const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 200;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const validDate = (value?: string) => {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
};

/** A manual punch has no device: its branch is the employee's. */
const PUNCH_BRANCH = sql`coalesce(${devices.branch_id}, ${employees.branch_id})`;

@Injectable()
export class PunchesService {
  constructor(private readonly databaseService: DatabaseService) {}

  /** Which punches the person's data access allows (null/ALL = everything of the company). */
  private scopeCondition(scope: ResolvedScope | null) {
    if (!scope || scope.kind === "ALL") return undefined;
    if (scope.kind === "BRANCHES") {
      return scope.branchIds?.length
        ? sql`${PUNCH_BRANCH} in (${sql.join(scope.branchIds.map((id) => sql`${id}::uuid`), sql`, `)})`
        : sql`false`;
    }
    return employeeWhere(scope);
  }

  /**
   * Today's numbers for the dashboard, in each branch's own time zone: how many punches, how
   * many different people punched, and the latest few. A manual punch counts only while its
   * request is approved.
   */
  async today(organizationId: string, branchId: string | undefined, scope: ResolvedScope | null, recentCount = 10) {
    const branch = branchId && UUID.test(branchId) ? branchId : undefined;
    const db = this.databaseService.db;
    const where = and(
      eq(punches.organization_id, organizationId),
      // ID 0 is a device event with no person, not a punch (older ones are kept in the database but not shown).
      // App and manual punches have no ID at all (NULL), so a plain <> would hide them.
      sql`${punches.device_pin} IS DISTINCT FROM '0'`,
      this.scopeCondition(scope),
      branch ? sql`${PUNCH_BRANCH} = ${branch}` : undefined,
      sql`(${punches.punched_at} AT TIME ZONE ${branches.timezone})::date = (now() AT TIME ZONE ${branches.timezone})::date`,
      sql`(${punches.request_id} IS NULL OR ${requests.status} = 'APPROVED')`
    );
    const [[counts], recent] = await Promise.all([
      db
        .select({
          punchCount: sql<number>`count(*)::int`,
          presentCount: sql<number>`count(distinct ${punches.employee_id})::int`,
        })
        .from(punches)
        .leftJoin(devices, eq(punches.device_id, devices.id))
        .leftJoin(employees, eq(punches.employee_id, employees.id))
        .leftJoin(branches, sql`${branches.id} = ${PUNCH_BRANCH}`)
        .leftJoin(requests, eq(punches.request_id, requests.id))
        .where(where),
      db
        .select({
          id: punches.id,
          pin: punches.device_pin,
          punchedAt: punches.punched_at,
          state: punches.punch_state,
          // Older Timmy punches were saved without a method; it is read from the terminal's own record (mode 8 face, 1 fingerprint, 2 password, 3 card).
          verifyMode: sql<string | null>`coalesce(${punches.verify_mode}::text, case ${punches.raw_payload}->>'mode' when '8' then 'FACE' when '1' then 'FINGERPRINT' when '2' then 'PASSWORD' when '3' then 'CARD' end)`,
          employeeName: sql<string | null>`nullif(concat_ws(' ', ${employees.first_name}, ${employees.last_name}), '')`,
          employeeCode: employees.employee_code,
          departmentName: departments.name,
          deviceName: sql<string | null>`${devices.name} || CASE WHEN ${devices.removed_at} IS NOT NULL THEN ' (removed)' ELSE '' END`,
          branchName: branches.name,
          timeZone: branches.timezone,
        })
        .from(punches)
        .leftJoin(devices, eq(punches.device_id, devices.id))
        .leftJoin(employees, eq(punches.employee_id, employees.id))
        .leftJoin(departments, eq(employees.department_id, departments.id))
        .leftJoin(branches, sql`${branches.id} = ${PUNCH_BRANCH}`)
        .leftJoin(requests, eq(punches.request_id, requests.id))
        .where(where)
        .orderBy(desc(punches.punched_at), desc(punches.id))
        .limit(recentCount),
    ]);

    return { punchCount: counts?.punchCount ?? 0, presentCount: counts?.presentCount ?? 0, recent };
  }

  /**
   * `scope` is the person's data access (null for "my own punches", already limited by employee).
   * Chosen branches see every punch of those branches, unmatched ones included; narrower
   * access sees only punches of the people they can see.
   */
  async list(
    organizationId: string,
    filters: PunchFilters,
    scope: ResolvedScope | null,
    page = 1,
    pageSize = DEFAULT_PAGE_SIZE,
  ) {
    const size = Math.min(Math.max(Math.trunc(pageSize) || DEFAULT_PAGE_SIZE, 1), MAX_PAGE_SIZE);
    const current = Math.max(Math.trunc(page) || 1, 1);
    const branch = filters.branchId && UUID.test(filters.branchId) ? filters.branchId : undefined;
    const employee = filters.employeeId && UUID.test(filters.employeeId) ? filters.employeeId : undefined;
    const from = validDate(filters.from);
    const to = validDate(filters.to);
    const db = this.databaseService.db;

    const punchBranch = PUNCH_BRANCH;
    const inScope = this.scopeCondition(scope);
    const where = and(
      eq(punches.organization_id, organizationId),
      // ID 0 is a device event with no person, not a punch (older ones are kept in the database but not shown).
      // App and manual punches have no ID at all (NULL), so a plain <> would hide them.
      sql`${punches.device_pin} IS DISTINCT FROM '0'`,
      inScope,
      branch ? sql`${punchBranch} = ${branch}` : undefined,
      employee ? eq(punches.employee_id, employee) : undefined,
      filters.appOnly ? eq(punches.source, "WEB") : undefined,
      from ? sql`${punches.punched_at} >= ${from}` : undefined,
      to ? sql`${punches.punched_at} <= ${to}` : undefined,
      // The plain time bound lets the (company, time) index narrow first; the local date then decides.
      filters.fromDay
        ? sql`${punches.punched_at} >= (${filters.fromDay}::date - 1)::timestamptz AND (${punches.punched_at} AT TIME ZONE coalesce(${branches.timezone}, 'UTC'))::date >= ${filters.fromDay}::date`
        : undefined,
      filters.toDay
        ? sql`${punches.punched_at} < (${filters.toDay}::date + 2)::timestamptz AND (${punches.punched_at} AT TIME ZONE coalesce(${branches.timezone}, 'UTC'))::date <= ${filters.toDay}::date`
        : undefined,
    );

    const [items, [{ total }]] = await Promise.all([
      db
        .select({
          id: punches.id,
          pin: punches.device_pin,
          punchedAt: punches.punched_at,
          state: punches.punch_state,
          // Older Timmy punches were saved without a method; it is read from the terminal's own record (mode 8 face, 1 fingerprint, 2 password, 3 card).
          verifyMode: sql<string | null>`coalesce(${punches.verify_mode}::text, case ${punches.raw_payload}->>'mode' when '8' then 'FACE' when '1' then 'FINGERPRINT' when '2' then 'PASSWORD' when '3' then 'CARD' end)`,
          source: punches.source,
          receivedAt: punches.received_at,
          employeeId: punches.employee_id,
          employeeName: sql<string | null>`nullif(concat_ws(' ', ${employees.first_name}, ${employees.last_name}), '')`,
          deviceId: punches.device_id,
          deviceName: sql<string | null>`${devices.name} || CASE WHEN ${devices.removed_at} IS NOT NULL THEN ' (removed)' ELSE '' END`,
          branchId: sql<string | null>`${punchBranch}`,
          branchName: branches.name,
          timeZone: branches.timezone,
          // MANUAL punches only count while their request is APPROVED (a revoked one stays in the log).
          requestStatus: requests.status,
          addedBy: sql<string | null>`coalesce(${users.email}, ${users.username})`,
          // WEB punches: where the phone was (lat, lng, accuracy, distance from the branch, address).
          location: sql<{ lat: number; lng: number; accuracyM: number; distanceM: number | null; address?: string | null } | null>`case when ${punches.source} = 'WEB' then ${punches.raw_payload}->'location' end`,
          // WEB punches: the person's own note.
          remark: sql<string | null>`case when ${punches.source} = 'WEB' then ${punches.raw_payload}->>'remark' end`,
          // WEB punches: the branch's punching area, to draw beside the punch.
          // The place the punch was measured against; older punches only have today's branch point.
          office: sql<{ lat: number; lng: number; radiusM: number; name?: string | null } | null>`case when ${punches.source} = 'WEB' then coalesce((nullif(${punches.raw_payload}->'location'->'area', 'null'::jsonb))::json, case when ${branches.latitude} is not null then json_build_object('lat', ${branches.latitude}, 'lng', ${branches.longitude}, 'radiusM', ${branches.geofence_radius_m}) end) end`,
          // A face check picture is still kept for this punch.
          hasPicture: sql<boolean>`exists (select 1 from punch_face_checks f where f.punch_id = ${punches.id} and f.selfie is not null)`,
        })
        .from(punches)
        .leftJoin(devices, eq(punches.device_id, devices.id))
        .leftJoin(employees, eq(punches.employee_id, employees.id))
        .leftJoin(branches, sql`${branches.id} = ${punchBranch}`)
        .leftJoin(requests, eq(punches.request_id, requests.id))
        .leftJoin(users, eq(requests.created_by_user_id, users.id))
        .where(where)
        .orderBy(desc(punches.punched_at), desc(punches.id))
        .limit(size)
        .offset((current - 1) * size),
      db
        .select({ total: sql<number>`count(*)::int` })
        .from(punches)
        .leftJoin(devices, eq(punches.device_id, devices.id))
        .leftJoin(employees, eq(punches.employee_id, employees.id))
        .leftJoin(branches, sql`${branches.id} = ${punchBranch}`)
        .where(where),
    ]);

    return { items, total, page: current, pageSize: size };
  }
}
