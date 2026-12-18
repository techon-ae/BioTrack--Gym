import { Injectable, NotFoundException } from "@nestjs/common";
import { and, asc, branches, devices, eq, gym_settings, members, sql } from "@biometric/db";
import { DatabaseService } from "../../database/database.service";
import { assertCompanyWide, memberWhere, scopeOf } from "../../common/scope/scope-filter";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { AccessRulesService, type AccessSettings } from "../access-rules/access-rules.service";
import { DeviceSyncSignal } from "../device-sync/device-sync-signal";
import { auditLine, orgOf, writeAudit } from "../gym-setup/setup-util";

export interface MemberAccessItem {
  deviceId: string;
  deviceName: string;
  allowed: boolean;
  reason: string;
  until: string | null;
  timezoneSlots: number[];
  /** True when the company rule is on, so the terminal really follows this decision. */
  applied: boolean;
}

/** The company switch for "door access follows the plan", and an explanation of what a member can open. */
@Injectable()
export class AccessControlService {
  constructor(
    private readonly database: DatabaseService,
    private readonly rules: AccessRulesService,
    private readonly signal: DeviceSyncSignal
  ) {}

  private get db() {
    return this.database.db;
  }

  settings(user: UserResponseDto): Promise<AccessSettings> {
    return this.rules.settings(orgOf(user));
  }

  async saveSettings(user: UserResponseDto, dto: { followsPlan?: boolean; graceDays?: number }) {
    assertCompanyWide(scopeOf(user), "change the door access rule");
    const org = orgOf(user);
    const current = await this.rules.settings(org);
    const followsPlan = dto.followsPlan ?? current.followsPlan;
    const graceDays = dto.graceDays ?? current.graceDays;
    await this.db
      .insert(gym_settings)
      .values({ organization_id: org, door_access_follows_plan: followsPlan, grace_days: graceDays })
      .onConflictDoUpdate({
        target: gym_settings.organization_id,
        set: { door_access_follows_plan: followsPlan, grace_days: graceDays, updated_at: new Date() },
      });
    await writeAudit(this.db, auditLine(user, "DOOR_ACCESS_RULE_CHANGED", "gym_settings", org, { followsPlan, graceDays }));
    // Terminals are brought in line within a minute, or at once with "Sync members".
    this.signal.request(org);
    return {
      followsPlan,
      graceDays,
      message: dto.followsPlan === undefined
        ? `Grace period saved: ${graceDays} day${graceDays === 1 ? "" : "s"} after a membership ends.`
        : followsPlan
        ? "Door access now follows the plan. People without an active, paid-up plan are switched off on the terminals."
        : "Door access no longer follows the plan. People switched off earlier are switched on again.",
    };
  }

  /** What a member can open at each terminal of their branch, and why not when they cannot. */
  async memberAccess(user: UserResponseDto, memberId: string): Promise<MemberAccessItem[]> {
    const org = orgOf(user);
    const [member] = await this.db
      .select({ branchId: members.branch_id })
      .from(members)
      .where(and(eq(members.id, memberId), eq(members.organization_id, org), memberWhere(scopeOf(user))));
    if (!member) throw new NotFoundException("Member not found.");

    const terminals = await this.db
      .select({ id: devices.id, name: devices.name, timezone: branches.timezone })
      .from(devices)
      .innerJoin(branches, eq(branches.id, devices.branch_id))
      .where(and(eq(devices.organization_id, org), eq(devices.branch_id, member.branchId), eq(devices.is_active, true), sql`${devices.removed_at} IS NULL`))
      .orderBy(asc(devices.name));

    const items: MemberAccessItem[] = [];
    for (const t of terminals) {
      const decision = await this.rules.explain({ id: t.id, organizationId: org, branchId: member.branchId, timezone: t.timezone }, memberId);
      items.push({
        deviceId: t.id,
        deviceName: t.name,
        allowed: decision.allowed,
        reason: decision.reason,
        until: decision.until,
        timezoneSlots: decision.timezoneSlots,
        applied: decision.followsPlan,
      });
    }
    return items;
  }
}
