import { Injectable } from "@nestjs/common";
import {
  and, eq, inArray, sql, access_timezones, doors, gym_settings, member_subscriptions, payments, subscription_plan_doors, subscription_plans,
} from "@biometric/db";
import { memberDoorAccess, toCents, type AccessDoor, type AccessSubscription, type DoorAccess } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";

export interface AccessSettings {
  /** On: a terminal lets in only members with an active, paid-up plan that covers it. */
  followsPlan: boolean;
  graceDays: number;
}

/** Today's date (YYYY-MM-DD) in a time zone; UTC when the zone is unknown. */
export function todayIn(timeZone: string, at: Date = new Date()): string {
  const format = (zone: string) => new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
  try {
    return format(timeZone);
  } catch {
    return format("UTC");
  }
}

export interface TerminalForAccess {
  id: string;
  organizationId: string;
  branchId: string;
  /** Time zone of the terminal's branch: "today" is read in it. */
  timezone: string;
}

/** Decides, per member, whether a terminal lets them in. `decide` is null when the company has the rule switched off. */
export interface TerminalAccess {
  settings: AccessSettings;
  decide: ((memberId: string) => DoorAccess) | null;
}

const S = member_subscriptions;

/**
 * Door access follows the plan (phase 5): reads memberships, payments, plan doors and access hours,
 * and applies the pure rule in `@biometric/shared` (`memberDoorAccess`). Terminal sync uses it to
 * switch people off or on; the access screens use it to explain a decision.
 */
@Injectable()
export class AccessRulesService {
  constructor(private readonly database: DatabaseService) {}

  private get db() {
    return this.database.db;
  }

  async settings(organizationId: string): Promise<AccessSettings> {
    const [row] = await this.db
      .select({ followsPlan: gym_settings.door_access_follows_plan, graceDays: gym_settings.grace_days })
      .from(gym_settings)
      .where(eq(gym_settings.organization_id, organizationId));
    return row ?? { followsPlan: false, graceDays: 0 };
  }

  /** The doors of one terminal. A terminal with no door registered counts as one open door of its branch. */
  private async doorsOf(terminal: TerminalForAccess): Promise<AccessDoor[]> {
    const rows = await this.db
      .select({ id: doors.id, branchId: doors.branch_id, isActive: doors.is_active, slot: access_timezones.device_tz_no })
      .from(doors)
      .leftJoin(access_timezones, eq(access_timezones.id, doors.access_timezone_id))
      .where(and(eq(doors.organization_id, terminal.organizationId), eq(doors.device_id, terminal.id)));
    if (rows.length === 0) return [{ id: `device:${terminal.id}`, branchId: terminal.branchId, isActive: true, timezoneSlot: null }];
    return rows.map((r) => ({ id: r.id, branchId: r.branchId, isActive: r.isActive, timezoneSlot: r.slot }));
  }

  /** Every non-cancelled membership sold at the terminal's branch, by member. */
  private async subscriptionsAt(terminal: TerminalForAccess): Promise<Map<string, AccessSubscription[]>> {
    const rows = await this.db
      .select({
        memberId: S.member_id,
        status: S.status,
        startDate: S.start_date,
        endDate: S.end_date,
        total: S.total_amount,
        branchId: S.branch_id,
        planId: S.plan_id,
        slot: access_timezones.device_tz_no,
        paid: sql<string>`COALESCE((SELECT SUM(p.amount) FROM ${payments} p WHERE p.subscription_id = ${S.id} AND p.voided_at IS NULL), 0)::numeric(12,2)::text`,
      })
      .from(S)
      .innerJoin(subscription_plans, eq(subscription_plans.id, S.plan_id))
      .leftJoin(access_timezones, eq(access_timezones.id, subscription_plans.access_timezone_id))
      .where(and(eq(S.organization_id, terminal.organizationId), eq(S.branch_id, terminal.branchId), sql`${S.status} <> 'CANCELLED'`));

    const planIds = [...new Set(rows.map((r) => r.planId))];
    const doorRows = planIds.length
      ? await this.db
          .select({ planId: subscription_plan_doors.plan_id, doorId: subscription_plan_doors.door_id })
          .from(subscription_plan_doors)
          .where(inArray(subscription_plan_doors.plan_id, planIds))
      : [];
    const doorsOfPlan = new Map<string, string[]>();
    for (const d of doorRows) doorsOfPlan.set(d.planId, [...(doorsOfPlan.get(d.planId) ?? []), d.doorId]);

    const byMember = new Map<string, AccessSubscription[]>();
    for (const r of rows) {
      const sub: AccessSubscription = {
        status: r.status,
        startDate: r.startDate,
        endDate: r.endDate,
        totalCents: toCents(r.total),
        paidCents: toCents(r.paid),
        branchId: r.branchId,
        planDoorIds: doorsOfPlan.get(r.planId) ?? [],
        planTimezoneSlot: r.slot,
      };
      byMember.set(r.memberId, [...(byMember.get(r.memberId) ?? []), sub]);
    }
    return byMember;
  }

  /** Loads what is needed once, then answers per member without further queries. */
  async forTerminal(terminal: TerminalForAccess): Promise<TerminalAccess> {
    const settings = await this.settings(terminal.organizationId);
    if (!settings.followsPlan) return { settings, decide: null };
    const [terminalDoors, subs] = await Promise.all([this.doorsOf(terminal), this.subscriptionsAt(terminal)]);
    const today = todayIn(terminal.timezone);
    return { settings, decide: (memberId) => memberDoorAccess(subs.get(memberId) ?? [], terminalDoors, today, settings.graceDays) };
  }

  /** The decision for one member at one terminal even when the company rule is off (for the explanation screen). */
  async explain(terminal: TerminalForAccess, memberId: string): Promise<DoorAccess & { followsPlan: boolean }> {
    const settings = await this.settings(terminal.organizationId);
    const [terminalDoors, subs] = await Promise.all([this.doorsOf(terminal), this.subscriptionsAt(terminal)]);
    const access = memberDoorAccess(subs.get(memberId) ?? [], terminalDoors, todayIn(terminal.timezone), settings.graceDays);
    return { ...access, followsPlan: settings.followsPlan };
  }
}
