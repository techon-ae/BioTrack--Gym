import { ConflictException, Injectable, NotFoundException, BadRequestException } from "@nestjs/common";
import { and, desc, eq, inArray, member_subscriptions, members, organizations, payments, punches, sql, subscription_plans } from "@biometric/db";
import { implausiblePunchTime, refreshVisits } from "@biometric/punch-core";
import { fromCents, localDateOf, toCents, visitVerdict, weekdayOf, type VisitMembership, type VisitVerdict } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { memberWhere, scopeOf } from "../../common/scope/scope-filter";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { auditLine, orgOf, writeAudit } from "../gym-setup/setup-util";
import { PunchEventsService } from "./punch-events.service";
import { PunchesService } from "./punches.service";
import { optionPaging, type OptionPaging } from "../../common/utils/option-paging";
import type { ManualPunchDto } from "./dto/manual-punch.dto";

const s = member_subscriptions;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Two entrances for the same person this close together are one click twice. */
const DOUBLE_ENTRY_MS = 60_000;

export interface VisitorMembership {
  planName: string;
  status: string;
  startDate: string;
  endDate: string;
  daysLeft: number | null;
  permittedDays: number[] | null;
  visitLimit: number | null;
  visitsUsed: number;
  owed: string;
}

export interface VisitorCard {
  punchId: number;
  punchedAt: Date;
  timeZone: string | null;
  source: string;
  verifyMode: string | null;
  deviceName: string | null;
  doorName: string | null;
  branchName: string | null;
  memberId: string;
  memberName: string | null;
  memberCode: string | null;
  mobile: string | null;
  /** What the person still owes on all their memberships. */
  balance: string;
  memberships: VisitorMembership[];
  verdict: VisitVerdict;
  /** Today (company day) is the member's birthday: the screen congratulates them. */
  birthdayToday: boolean;
}

/** Birthday on the given local day; a 29 Feb birthday is kept on 28 Feb in years without one. */
function isBirthday(birthDate: string | null, today: string): boolean {
  if (!birthDate) return false;
  const [y, m, d] = today.split("-").map(Number);
  const [, bm, bd] = birthDate.split("-").map(Number);
  if (bm === m && bd === d) return true;
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  return bm === 2 && bd === 29 && !leap && m === 2 && d === 28;
}

@Injectable()
export class CheckinsService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly punchesService: PunchesService,
    private readonly punchEvents: PunchEventsService,
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  private async today(organizationId: string): Promise<string> {
    const [org] = await this.db.select({ tz: organizations.default_timezone }).from(organizations).where(eq(organizations.id, organizationId));
    return localDateOf(new Date(), org?.tz || "UTC");
  }

  /** The memberships (not cancelled) and balance of each person, newest first. */
  private async membershipsOf(organizationId: string, memberIds: string[], today: string) {
    const byMember = new Map<string, { list: VisitorMembership[]; owedCents: number }>();
    if (memberIds.length === 0) return byMember;
    const rows = await this.db
      .select({
        memberId: s.member_id,
        planName: s.plan_name,
        status: sql<string>`CASE
          WHEN ${s.status} IN ('STOPPED', 'CANCELLED') THEN ${s.status}::text
          WHEN ${s.end_date} < ${today}::date THEN 'EXPIRED'
          WHEN ${s.start_date} > ${today}::date THEN 'PENDING'
          ELSE 'ACTIVE' END`,
        startDate: s.start_date,
        endDate: s.end_date,
        permittedDays: s.permitted_days,
        visitLimit: s.visit_limit,
        visitsUsed: s.visits_used,
        total: s.total_amount,
        paid: sql<string>`COALESCE((SELECT SUM(p.amount) FROM ${payments} p WHERE p.subscription_id = ${s.id} AND p.voided_at IS NULL), 0)::numeric(12,2)::text`,
      })
      .from(s)
      .innerJoin(subscription_plans, eq(subscription_plans.id, s.plan_id))
      .where(and(eq(s.organization_id, organizationId), inArray(s.member_id, memberIds), sql`${s.status} <> 'CANCELLED'`))
      .orderBy(desc(s.end_date));
    for (const r of rows) {
      const owed = toCents(r.total) - toCents(r.paid);
      const entry = byMember.get(r.memberId) ?? { list: [], owedCents: 0 };
      entry.owedCents += owed;
      entry.list.push({
        planName: r.planName,
        status: r.status,
        startDate: r.startDate,
        endDate: r.endDate,
        daysLeft: r.status === "ACTIVE" ? Math.max(0, Math.round((Date.parse(`${r.endDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000)) : null,
        permittedDays: r.permittedDays,
        visitLimit: r.visitLimit,
        visitsUsed: r.visitsUsed,
        owed: fromCents(owed),
      });
      byMember.set(r.memberId, entry);
    }
    return byMember;
  }

  /** The people who came in last (newest first), each with balance, memberships and a verdict. */
  async live(user: UserResponseDto, branchId?: string, count = 8): Promise<{ visitors: VisitorCard[] }> {
    const orgId = orgOf(user);
    const page = await this.punchesService.list(orgId, { branchId, matched: true }, scopeOf(user), 1, Math.min(Math.max(count, 1), 20));
    const ids = [...new Set(page.items.flatMap((i) => (i.memberId ? [i.memberId] : [])))];
    const today = await this.today(orgId);
    const owned = await this.membershipsOf(orgId, ids, today);
    const births = ids.length
      ? await this.db.select({ id: members.id, birthDate: members.birth_date }).from(members).where(and(eq(members.organization_id, orgId), inArray(members.id, ids)))
      : [];
    const birthOf = new Map(births.map((b) => [b.id, b.birthDate]));
    const visitors = page.items.flatMap((i): VisitorCard[] => {
      if (!i.memberId) return [];
      const entry = owned.get(i.memberId);
      const list = entry?.list ?? [];
      const day = localDateOf(i.punchedAt, i.timeZone || "UTC");
      const verdictFor: VisitMembership[] = list.map((m) => ({ planName: m.planName, status: m.status, permittedDays: m.permittedDays, visitLimit: m.visitLimit, visitsUsed: m.visitsUsed }));
      return [
        {
          punchId: i.id,
          punchedAt: i.punchedAt,
          timeZone: i.timeZone,
          source: i.source,
          verifyMode: i.verifyMode,
          deviceName: i.deviceName,
          doorName: i.doorName,
          branchName: i.branchName,
          memberId: i.memberId,
          memberName: i.memberName,
          memberCode: i.memberCode,
          mobile: i.mobile,
          balance: fromCents(entry?.owedCents ?? 0),
          memberships: list,
          verdict: visitVerdict(verdictFor, weekdayOf(day)),
          birthdayToday: isBirthday(birthOf.get(i.memberId) ?? null, today),
        },
      ];
    });
    return { visitors };
  }

  /** Members the person may add a check-in for (name, code or mobile; at most 20). */
  async memberOptions(user: UserResponseDto, search?: string, paging: OptionPaging = optionPaging(undefined, undefined, 20)) {
    const text = search?.trim().slice(0, 60);
    const like = text ? `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%` : undefined;
    const rows = await this.db
      .select({ id: members.id, name: sql<string>`trim(concat_ws(' ', ${members.first_name}, ${members.last_name}))`, code: members.member_code })
      .from(members)
      .where(
        and(
          eq(members.organization_id, orgOf(user)),
          memberWhere(scopeOf(user)),
          like ? sql`(concat_ws(' ', ${members.first_name}, ${members.last_name}) ILIKE ${like} OR ${members.member_code} ILIKE ${like} OR ${members.mobile} ILIKE ${like} OR ${members.phone} ILIKE ${like})` : undefined
        )
      )
      .orderBy(members.first_name, members.last_name, members.id)
      .limit(paging.limit)
      .offset(paging.offset);
    return rows.map((r) => ({ id: r.id, name: r.code ? `${r.name} (${r.code})` : r.name }));
  }

  /** A check-in added by hand for someone the terminal did not (or could not) record. */
  async addManual(user: UserResponseDto, dto: ManualPunchDto) {
    const orgId = orgOf(user);
    if (!UUID.test(dto.memberId)) throw new BadRequestException("Choose a member.");
    const at = dto.punchedAt ? new Date(dto.punchedAt) : new Date();
    const problem = implausiblePunchTime(at);
    if (problem) throw new BadRequestException(problem.replace("Device clock looks wrong: the time", "The time"));

    const [member] = await this.db
      .select({ id: members.id, status: members.status })
      .from(members)
      .where(and(eq(members.id, dto.memberId), eq(members.organization_id, orgId), memberWhere(scopeOf(user))));
    if (!member) throw new NotFoundException("Member not found.");

    const punchId = await this.db.transaction(async (tx) => {
      const [recent] = await tx
        .select({ id: punches.id })
        .from(punches)
        .where(
          and(
            eq(punches.member_id, member.id),
            sql`${punches.punched_at} BETWEEN ${new Date(at.getTime() - DOUBLE_ENTRY_MS)} AND ${new Date(at.getTime() + DOUBLE_ENTRY_MS)}`
          )
        )
        .limit(1);
      if (recent) throw new ConflictException("This member already has a check-in at this time.");
      const [row] = await tx
        .insert(punches)
        .values({ organization_id: orgId, member_id: member.id, punched_at: at, punch_state: "UNKNOWN", source: "MANUAL", raw_payload: { by: user.id } })
        .returning({ id: punches.id });
      await refreshVisits(tx, orgId, [member.id]);
      await writeAudit(tx, auditLine(user, "PUNCH_MANUAL_ADDED", "punches", String(row.id)));
      return row.id;
    });
    this.punchEvents.punchesSaved(orgId);

    // Tell the desk at once whether this person is really allowed in today.
    const { visitors } = await this.live(user, undefined, 20);
    const card = visitors.find((v) => v.punchId === punchId) ?? null;
    return { message: "Check-in added.", warning: card && !card.verdict.allowed ? card.verdict.reason : null };
  }
}
