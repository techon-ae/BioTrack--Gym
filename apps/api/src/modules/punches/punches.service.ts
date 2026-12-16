import { Injectable } from "@nestjs/common";
import { punches, devices, members, branches, departments, eq, and, desc, sql } from "@biometric/db";
import type { ResolvedScope } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { memberWhere } from "../../common/scope/scope-filter";

export interface PunchFilters {
  branchId?: string;
  memberId?: string;
  from?: string;
  to?: string;
  /** "YYYY-MM-DD": first and last local day, in each punch's branch time zone. */
  fromDay?: string;
  toDay?: string;
  /** Name, member code, mobile or terminal User ID contains this text. */
  search?: string;
  deviceId?: string;
  /** FACE, FINGERPRINT, PASSWORD, CARD, ... as the list shows it. */
  verifyMode?: string;
  source?: string;
  /** true: only punches with a person; false: only unmatched ones. */
  matched?: boolean;
}

const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 200;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const validDate = (value?: string) => {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
};

/** Older Timmy punches were saved without a method; it is read from the terminal's own record (mode 8 face, 1 fingerprint, 2 password, 3 card). */
const VERIFY_SQL = sql<string | null>`coalesce(${punches.verify_mode}::text, case ${punches.raw_payload}->>'mode' when '8' then 'FACE' when '1' then 'FINGERPRINT' when '2' then 'PASSWORD' when '3' then 'CARD' end)`;

/** The doors of the punch's terminal, by name. */
const DOOR_SQL = sql<string | null>`(select string_agg(dr.name, ', ' order by dr.door_no) from doors dr where dr.device_id = ${devices.id} and dr.is_active)`;

const SOURCES = ["DEVICE_PULL", "DEVICE_PUSH", "MANUAL"];
export const VERIFY_MODES = ["FACE", "FINGERPRINT", "PASSWORD", "CARD", "OTHER"];

/** A manual punch has no device: its branch is the member's. */
const PUNCH_BRANCH = sql`coalesce(${devices.branch_id}, ${members.branch_id})`;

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
    return memberWhere(scope);
  }

  /**
   * Today's numbers for the dashboard, in each branch's own time zone: how many punches, how
   * many different people punched, and the latest few.
   */
  async today(organizationId: string, branchId: string | undefined, scope: ResolvedScope | null, recentCount = 10) {
    const branch = branchId && UUID.test(branchId) ? branchId : undefined;
    const db = this.databaseService.db;
    const where = and(
      eq(punches.organization_id, organizationId),
      // ID 0 is a device event with no person, not a punch (older ones are kept in the database but not shown).
      // Manual punches have no ID at all (NULL), so a plain <> would hide them.
      sql`${punches.device_pin} IS DISTINCT FROM '0'`,
      this.scopeCondition(scope),
      branch ? sql`${PUNCH_BRANCH} = ${branch}` : undefined,
      sql`(${punches.punched_at} AT TIME ZONE ${branches.timezone})::date = (now() AT TIME ZONE ${branches.timezone})::date`
    );
    const [[counts], recent] = await Promise.all([
      db
        .select({
          punchCount: sql<number>`count(*)::int`,
          presentCount: sql<number>`count(distinct ${punches.member_id})::int`,
        })
        .from(punches)
        .leftJoin(devices, eq(punches.device_id, devices.id))
        .leftJoin(members, eq(punches.member_id, members.id))
        .leftJoin(branches, sql`${branches.id} = ${PUNCH_BRANCH}`)
        .where(where),
      db
        .select({
          id: punches.id,
          pin: punches.device_pin,
          punchedAt: punches.punched_at,
          state: punches.punch_state,
          // Older Timmy punches were saved without a method; it is read from the terminal's own record (mode 8 face, 1 fingerprint, 2 password, 3 card).
          verifyMode: sql<string | null>`coalesce(${punches.verify_mode}::text, case ${punches.raw_payload}->>'mode' when '8' then 'FACE' when '1' then 'FINGERPRINT' when '2' then 'PASSWORD' when '3' then 'CARD' end)`,
          memberName: sql<string | null>`nullif(concat_ws(' ', ${members.first_name}, ${members.last_name}), '')`,
          memberCode: members.member_code,
          departmentName: departments.name,
          deviceName: sql<string | null>`${devices.name} || CASE WHEN ${devices.removed_at} IS NOT NULL THEN ' (removed)' ELSE '' END`,
          branchName: branches.name,
          timeZone: branches.timezone,
        })
        .from(punches)
        .leftJoin(devices, eq(punches.device_id, devices.id))
        .leftJoin(members, eq(punches.member_id, members.id))
        .leftJoin(departments, eq(members.department_id, departments.id))
        .leftJoin(branches, sql`${branches.id} = ${PUNCH_BRANCH}`)
        .where(where)
        .orderBy(desc(punches.punched_at), desc(punches.id))
        .limit(recentCount),
    ]);

    return { punchCount: counts?.punchCount ?? 0, presentCount: counts?.presentCount ?? 0, recent };
  }

  /**
   * `scope` is the person's data access (null for "my own punches", already limited by member).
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
    const member = filters.memberId && UUID.test(filters.memberId) ? filters.memberId : undefined;
    const from = validDate(filters.from);
    const to = validDate(filters.to);
    const device = filters.deviceId && UUID.test(filters.deviceId) ? filters.deviceId : undefined;
    const verify = filters.verifyMode && VERIFY_MODES.includes(filters.verifyMode) ? filters.verifyMode : undefined;
    const source = filters.source && SOURCES.includes(filters.source) ? filters.source : undefined;
    const text = filters.search?.trim().slice(0, 60);
    const like = text ? `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%` : undefined;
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
      member ? eq(punches.member_id, member) : undefined,
      device ? eq(punches.device_id, device) : undefined,
      verify ? sql`${VERIFY_SQL} = ${verify}` : undefined,
      source ? sql`${punches.source}::text = ${source}` : undefined,
      filters.matched === true ? sql`${punches.member_id} IS NOT NULL` : filters.matched === false ? sql`${punches.member_id} IS NULL` : undefined,
      like
        ? sql`(concat_ws(' ', ${members.first_name}, ${members.last_name}) ILIKE ${like} OR ${members.member_code} ILIKE ${like} OR ${members.mobile} ILIKE ${like} OR ${members.phone} ILIKE ${like} OR ${punches.device_pin} ILIKE ${like})`
        : undefined,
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
          memberId: punches.member_id,
          memberCode: members.member_code,
          mobile: sql<string | null>`coalesce(${members.mobile}, ${members.phone})`,
          cardNo: members.card_no,
          doorName: DOOR_SQL,
          memberName: sql<string | null>`nullif(concat_ws(' ', ${members.first_name}, ${members.last_name}), '')`,
          deviceId: punches.device_id,
          deviceName: sql<string | null>`${devices.name} || CASE WHEN ${devices.removed_at} IS NOT NULL THEN ' (removed)' ELSE '' END`,
          branchId: sql<string | null>`${punchBranch}`,
          branchName: branches.name,
          timeZone: branches.timezone,
        })
        .from(punches)
        .leftJoin(devices, eq(punches.device_id, devices.id))
        .leftJoin(members, eq(punches.member_id, members.id))
        .leftJoin(branches, sql`${branches.id} = ${punchBranch}`)
        .where(where)
        .orderBy(desc(punches.punched_at), desc(punches.id))
        .limit(size)
        .offset((current - 1) * size),
      db
        .select({ total: sql<number>`count(*)::int` })
        .from(punches)
        .leftJoin(devices, eq(punches.device_id, devices.id))
        .leftJoin(members, eq(punches.member_id, members.id))
        .leftJoin(branches, sql`${branches.id} = ${punchBranch}`)
        .where(where),
    ]);

    return { items, total, page: current, pageSize: size };
  }
}
