import { Injectable } from "@nestjs/common";
import { punches, devices, employees, branches, requests, users, eq, and, desc, sql } from "@biometric/db";
import type { ResolvedScope } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { employeeWhere } from "../../common/scope/scope-filter";

export interface PunchFilters {
  branchId?: string;
  employeeId?: string;
  from?: string;
  to?: string;
}

const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 200;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const validDate = (value?: string) => {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
};

@Injectable()
export class PunchesService {
  constructor(private readonly databaseService: DatabaseService) {}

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

    // A manual punch has no device: its branch is the employee's.
    const punchBranch = sql`coalesce(${devices.branch_id}, ${employees.branch_id})`;
    const inScope =
      !scope || scope.kind === "ALL"
        ? undefined
        : scope.kind === "BRANCHES"
          ? scope.branchIds?.length
            ? sql`${punchBranch} in (${sql.join(scope.branchIds.map((id) => sql`${id}::uuid`), sql`, `)})`
            : sql`false`
          : employeeWhere(scope);
    const where = and(
      eq(punches.organization_id, organizationId),
      inScope,
      branch ? sql`${punchBranch} = ${branch}` : undefined,
      employee ? eq(punches.employee_id, employee) : undefined,
      from ? sql`${punches.punched_at} >= ${from}` : undefined,
      to ? sql`${punches.punched_at} <= ${to}` : undefined,
    );

    const [items, [{ total }]] = await Promise.all([
      db
        .select({
          id: punches.id,
          pin: punches.device_pin,
          punchedAt: punches.punched_at,
          state: punches.punch_state,
          verifyMode: punches.verify_mode,
          source: punches.source,
          receivedAt: punches.received_at,
          employeeId: punches.employee_id,
          employeeName: sql<string | null>`nullif(concat_ws(' ', ${employees.first_name}, ${employees.last_name}), '')`,
          deviceId: punches.device_id,
          deviceName: devices.name,
          branchId: sql<string | null>`${punchBranch}`,
          branchName: branches.name,
          // MANUAL punches only count while their request is APPROVED (a revoked one stays in the log).
          requestStatus: requests.status,
          addedBy: users.username,
          // WEB punches: where the phone was (lat, lng, accuracy, distance from the branch).
          location: sql<{ lat: number; lng: number; accuracyM: number; distanceM: number | null } | null>`case when ${punches.source} = 'WEB' then ${punches.raw_payload}->'location' end`,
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
        .where(where),
    ]);

    return { items, total, page: current, pageSize: size };
  }
}
