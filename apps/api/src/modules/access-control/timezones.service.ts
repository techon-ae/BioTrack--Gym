import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { access_timezones, and, asc, devices, doors, eq, sql, subscription_plans } from "@biometric/db";
import { zkWriteTimezones } from "@biometric/punch-core";
import { deviceLinkOf, nextFreeSlot, windowsProblem, windowsText } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { assertCompanyWide, inIds, scopeOf } from "../../common/scope/scope-filter";
import type { UserResponseDto } from "../auth/dto/user-response.dto";
import { auditLine, orgOf, uniqueName, writeAudit } from "../gym-setup/setup-util";
import type { AccessTimezoneDto, ExportTimezonesDto } from "./dto/access-control.dto";

export interface AccessTimezoneItem {
  id: string;
  name: string;
  /** The slot (2 to 50) the hours take on a terminal. */
  slot: number;
  windows: { day: number; from: string; to: string }[];
  text: string;
  isActive: boolean;
  plansCount: number;
  doorsCount: number;
}

export interface ExportResult {
  message: string;
  devices: { deviceId: string; name: string; ok: boolean; message: string }[];
}

const T = access_timezones;

/** Access time zones: the hours members may come in, and sending them to terminals. */
@Injectable()
export class TimezonesService {
  constructor(private readonly database: DatabaseService) {}

  private get db() {
    return this.database.db;
  }

  async list(user: UserResponseDto): Promise<AccessTimezoneItem[]> {
    const rows = await this.db
      .select({
        id: T.id,
        name: T.name,
        slot: T.device_tz_no,
        windows: T.windows,
        isActive: T.is_active,
        plansCount: sql<number>`(select count(*)::int from ${subscription_plans} p where p.access_timezone_id = ${T}.id)`,
        doorsCount: sql<number>`(select count(*)::int from ${doors} d where d.access_timezone_id = ${T}.id)`,
      })
      .from(T)
      .where(eq(T.organization_id, orgOf(user)))
      .orderBy(asc(T.device_tz_no));
    return rows.map((r) => ({ ...r, text: windowsText(r.windows) }));
  }

  private check(dto: AccessTimezoneDto) {
    const problem = windowsProblem(dto.windows);
    if (problem) throw new BadRequestException(problem);
    return [...dto.windows].sort((a, b) => a.day - b.day).map((w) => ({ day: w.day, from: w.from, to: w.to }));
  }

  async save(user: UserResponseDto, id: string | null, dto: AccessTimezoneDto) {
    assertCompanyWide(scopeOf(user), "change access hours");
    const org = orgOf(user);
    const windows = this.check(dto);
    return uniqueName("Access hours named", dto.name, () =>
      this.db.transaction(async (tx) => {
        let savedId = id;
        if (id) {
          const [row] = await tx
            .update(T)
            .set({ name: dto.name, windows, is_active: dto.isActive ?? true, updated_at: new Date() })
            .where(and(eq(T.id, id), eq(T.organization_id, org)))
            .returning({ id: T.id });
          if (!row) throw new NotFoundException("Access hours not found.");
        } else {
          // The slot is the lowest free one; taken under a lock so two people adding at once never clash.
          await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`tz-slot:${org}`}))`);
          const used = await tx.select({ n: T.device_tz_no }).from(T).where(eq(T.organization_id, org));
          const slot = nextFreeSlot(used.map((u) => u.n));
          if (slot === null) throw new ConflictException("All 49 time zone slots are in use. Delete one first.");
          const [row] = await tx.insert(T).values({ organization_id: org, name: dto.name, device_tz_no: slot, windows, is_active: dto.isActive ?? true }).returning({ id: T.id });
          savedId = row.id;
        }
        await writeAudit(tx, auditLine(user, id ? "ACCESS_TIMEZONE_UPDATED" : "ACCESS_TIMEZONE_CREATED", "access_timezones", savedId!, { name: dto.name }));
        return { id: savedId!, message: id ? `"${dto.name}" saved. Send it to the devices to apply the change.` : `"${dto.name}" added.` };
      })
    );
  }

  /**
   * Plans and doors that use hours are limited by them; without them they have no limit, so
   * deleting hours that are in use would open more than before. Switch them off instead.
   */
  async remove(user: UserResponseDto, id: string) {
    assertCompanyWide(scopeOf(user), "change access hours");
    const org = orgOf(user);
    return this.db.transaction(async (tx) => {
      const [existing] = await tx.select({ name: T.name }).from(T).where(and(eq(T.id, id), eq(T.organization_id, org)));
      if (!existing) throw new NotFoundException("Access hours not found.");
      const [plans] = await tx.select({ n: sql<number>`count(*)::int` }).from(subscription_plans).where(eq(subscription_plans.access_timezone_id, id));
      const [theDoors] = await tx.select({ n: sql<number>`count(*)::int` }).from(doors).where(eq(doors.access_timezone_id, id));
      if ((plans?.n ?? 0) + (theDoors?.n ?? 0) > 0) {
        throw new ConflictException("Plans or doors use these hours, so they cannot be deleted. Switch them off instead.");
      }
      await tx.delete(T).where(eq(T.id, id));
      await writeAudit(tx, auditLine(user, "ACCESS_TIMEZONE_DELETED", "access_timezones", id, { name: existing.name }));
      return { id, message: `"${existing.name}" deleted.` };
    });
  }

  /** Writes the hours into their slots on the terminals the server connects to. Push and other terminals are reported as skipped. */
  async exportToDevices(user: UserResponseDto, dto: ExportTimezonesDto): Promise<ExportResult> {
    assertCompanyWide(scopeOf(user), "send access hours to devices");
    const org = orgOf(user);
    const zones = await this.db
      .select({ id: T.id, name: T.name, slot: T.device_tz_no, windows: T.windows, isActive: T.is_active })
      .from(T)
      .where(and(eq(T.organization_id, org), dto.timezoneId ? eq(T.id, dto.timezoneId) : eq(T.is_active, true)))
      .orderBy(asc(T.device_tz_no));
    if (dto.timezoneId && zones.length === 0) throw new NotFoundException("Access hours not found.");
    if (zones.some((z) => !z.isActive)) throw new BadRequestException("Switch these hours on before sending them.");
    if (zones.length === 0) throw new BadRequestException("There are no access hours to send.");

    const list = await this.db
      .select({ id: devices.id, name: devices.name, protocol: devices.protocol, ip: devices.ip_address, port: devices.port })
      .from(devices)
      .where(
        and(
          eq(devices.organization_id, org),
          eq(devices.is_active, true),
          sql`${devices.removed_at} IS NULL`,
          inIds(devices.id, dto.deviceIds?.length ? dto.deviceIds : null)
        )
      )
      .orderBy(asc(devices.name));

    const results: ExportResult["devices"] = [];
    for (const d of list) {
      const link = deviceLinkOf(d.protocol);
      if (link !== "TCP" || !d.ip) {
        results.push({
          deviceId: d.id,
          name: d.name,
          ok: false,
          message: link === "PUSH" ? "Skipped: the command text for push terminals is not confirmed yet." : "Skipped: the server does not connect to this terminal.",
        });
        continue;
      }
      try {
        const slots = await zkWriteTimezones({ ip: d.ip, port: d.port }, zones.map((z) => ({ slot: z.slot, windows: z.windows })));
        results.push({ deviceId: d.id, name: d.name, ok: true, message: `Sent ${slots.length} access hour set${slots.length === 1 ? "" : "s"} (slots ${slots.join(", ")}).` });
      } catch (err) {
        results.push({ deviceId: d.id, name: d.name, ok: false, message: err instanceof Error ? err.message : String(err) });
      }
    }
    const sent = results.filter((r) => r.ok).length;
    await writeAudit(this.db, auditLine(user, "ACCESS_TIMEZONES_EXPORTED", "access_timezones", org, { zones: zones.length, devices: sent }));
    return { message: sent === 0 ? "Nothing was sent." : `Sent to ${sent} of ${results.length} devices.`, devices: results };
  }
}
