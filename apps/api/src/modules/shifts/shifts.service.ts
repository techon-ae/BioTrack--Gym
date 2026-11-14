import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from "@nestjs/common";
import {
  break_times,
  time_tables,
  time_table_breaks,
  shifts,
  shift_period_items,
  schedule_assignments,
  eq,
  and,
  sql,
  asc,
  inArray,
} from "@biometric/db";
import { findBreakProblems, timeTableWindowProblem, type NamedBreakWindow, type WorkingHours } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { ShiftAuditService } from "./shift-audit.service";
import {
  CreateBreakDto,
  UpdateBreakDto,
  CreateTimeTableDto,
  UpdateTimeTableDto,
  CreateShiftDto,
  UpdateShiftDto,
  type PeriodType,
} from "./dto";

/** Postgres returns TIME as HH:MM:SS; the API speaks HH:MM. */
const hhmm = (t: string) => t.slice(0, 5);
const hhmmOrNull = (t: string | null) => (t ? t.slice(0, 5) : null);
/** An empty box clears a punch window. */
const windowValue = (v: string | undefined | null) => (v ? v : null);

@Injectable()
export class ShiftsService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly audit: ShiftAuditService
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  // Validation helpers

  private assertBreakRange(start: string, end: string) {
    if (end <= start) {
      throw new BadRequestException(
        "Break end time must be after its start time. A break over midnight must be entered as two breaks."
      );
    }
  }

  private assertTimeTableRange(start: string, end: string, crossesMidnight: boolean) {
    if (start === end) {
      throw new BadRequestException("Start and end time cannot be the same.");
    }
    if (!crossesMidnight && end < start) {
      throw new BadRequestException(
        "End time must be after start time. Tick 'Crosses midnight' for night work."
      );
    }
    if (crossesMidnight && end > start) {
      throw new BadRequestException(
        "A time table that crosses midnight must end before it starts (e.g. 22:00 to 06:00)."
      );
    }
  }

  /** The punch windows must fit around the shift (see timeTableWindowProblem). */
  private assertPunchWindows(tt: Parameters<typeof timeTableWindowProblem>[0]) {
    const problem = timeTableWindowProblem(tt);
    if (problem) throw new BadRequestException(problem);
  }

  private normalizePeriodItems(
    periodType: PeriodType,
    weeks: number[] | undefined,
    weekdays: number[] | undefined
  ) {
    if (periodType === "WEEKLY") {
      if (weekdays && weekdays.length > 0) {
        throw new BadRequestException("A weekly shift can only hold weeks, not weekdays.");
      }
      const list = weeks ?? [];
      if (list.length === 0) throw new BadRequestException("Select at least one week (1 to 5).");
      if (new Set(list).size !== list.length) {
        throw new BadRequestException("A week cannot be repeated in a shift.");
      }
      return list
        .slice()
        .sort((a, b) => a - b)
        .map((w) => ({ period_type: "WEEKLY" as const, week_no: w, weekday: null }));
    }
    if (weeks && weeks.length > 0) {
      throw new BadRequestException("A daily shift can only hold weekdays, not weeks.");
    }
    const list = weekdays ?? [];
    if (list.length === 0) throw new BadRequestException("Select at least one weekday.");
    if (new Set(list).size !== list.length) {
      throw new BadRequestException("A weekday cannot be repeated in a shift.");
    }
    return list
      .slice()
      .sort((a, b) => a - b)
      .map((d) => ({ period_type: "DAILY" as const, week_no: null, weekday: d }));
  }

  /** Loads the selected breaks (and checks they all exist in this company). */
  private async loadBreaks(organizationId: string, ids: string[]): Promise<NamedBreakWindow[]> {
    if (ids.length === 0) return [];
    const rows = await this.db
      .select()
      .from(break_times)
      .where(and(eq(break_times.organization_id, organizationId), inArray(break_times.id, ids)));
    if (rows.length !== new Set(ids).size) {
      throw new BadRequestException("One or more selected breaks do not exist.");
    }
    return rows.map((r) => ({ name: r.name, startTime: hhmm(r.start_time), endTime: hhmm(r.end_time) }));
  }

  /** Every attached break must lie inside the working hours and not overlap another break. */
  private assertBreaksFit(hours: WorkingHours, breaks: NamedBreakWindow[]) {
    const problems = findBreakProblems(hours, breaks);
    if (problems.length > 0) throw new BadRequestException(problems.join(" "));
  }

  private async assertTimeTableExists(organizationId: string, id: string) {
    const [row] = await this.db
      .select({ id: time_tables.id })
      .from(time_tables)
      .where(and(eq(time_tables.id, id), eq(time_tables.organization_id, organizationId)))
      .limit(1);
    if (!row) throw new BadRequestException("Selected time table does not exist.");
  }

  private async assertUniqueName(
    table: typeof break_times | typeof time_tables | typeof shifts,
    label: string,
    organizationId: string,
    name: string,
    excludeId?: string
  ) {
    const rows = await this.db
      .select({ id: table.id })
      .from(table)
      .where(and(eq(table.organization_id, organizationId), sql`lower(${table.name}) = lower(${name})`));
    if (rows.some((r) => r.id !== excludeId)) {
      throw new ConflictException(`A ${label} named "${name}" already exists.`);
    }
  }

  // Breaks

  private toBreak(r: typeof break_times.$inferSelect) {
    return { id: r.id, name: r.name, startTime: hhmm(r.start_time), endTime: hhmm(r.end_time) };
  }

  async listBreaks(organizationId: string) {
    const rows = await this.db
      .select()
      .from(break_times)
      .where(eq(break_times.organization_id, organizationId))
      .orderBy(asc(break_times.start_time), asc(break_times.name));
    return rows.map((r) => this.toBreak(r));
  }

  async createBreak(organizationId: string, dto: CreateBreakDto, actor: string | null = null) {
    const name = dto.name.trim();
    this.assertBreakRange(dto.startTime, dto.endTime);
    await this.assertUniqueName(break_times, "break", organizationId, name);
    const [created] = await this.db
      .insert(break_times)
      .values({
        organization_id: organizationId,
        name,
        start_time: dto.startTime,
        end_time: dto.endTime,
      })
      .returning();
    await this.audit.record({
      organizationId,
      userId: actor,
      action: "BREAK_CREATE",
      entity: "break_time",
      entityId: created.id,
      details: this.toBreak(created),
    });
    return { message: `Break "${name}" created.`, break: this.toBreak(created) };
  }

  /** A break that is already attached to time tables must keep fitting all of them. */
  private async assertBreakStillFits(organizationId: string, id: string, changed: NamedBreakWindow) {
    const tables = (await this.loadTimeTables(organizationId)).filter((t) =>
      t.breaks.some((b) => b.id === id)
    );
    for (const t of tables) {
      const breaks = t.breaks.map((b) => (b.id === id ? changed : b));
      const problems = findBreakProblems(t, breaks);
      if (problems.length > 0) {
        throw new BadRequestException(
          `Cannot change this break: it is used by time table "${t.name}" (${t.startTime}-${t.endTime}). ` +
            `${problems.join(" ")} Edit the time table first, or detach the break from it.`
        );
      }
    }
  }

  async updateBreak(
    organizationId: string,
    id: string,
    dto: UpdateBreakDto,
    actor: string | null = null
  ) {
    const [existing] = await this.db
      .select()
      .from(break_times)
      .where(and(eq(break_times.id, id), eq(break_times.organization_id, organizationId)))
      .limit(1);
    if (!existing) throw new NotFoundException("Break not found in this organization.");

    const name = dto.name?.trim() ?? existing.name;
    const startTime = dto.startTime ?? hhmm(existing.start_time);
    const endTime = dto.endTime ?? hhmm(existing.end_time);
    this.assertBreakRange(startTime, endTime);
    if (dto.name !== undefined) {
      await this.assertUniqueName(break_times, "break", organizationId, name, id);
    }
    await this.assertBreakStillFits(organizationId, id, { name, startTime, endTime });

    const [updated] = await this.db
      .update(break_times)
      .set({ name, start_time: startTime, end_time: endTime, updated_at: new Date() })
      .where(and(eq(break_times.id, id), eq(break_times.organization_id, organizationId)))
      .returning();
    await this.audit.record({
      organizationId,
      userId: actor,
      action: "BREAK_UPDATE",
      entity: "break_time",
      entityId: id,
      details: { before: this.toBreak(existing), after: this.toBreak(updated) },
    });
    return { message: `Break "${name}" updated.`, break: this.toBreak(updated) };
  }

  async removeBreak(organizationId: string, id: string, actor: string | null = null) {
    const [deleted] = await this.db
      .delete(break_times)
      .where(and(eq(break_times.id, id), eq(break_times.organization_id, organizationId)))
      .returning({ id: break_times.id, name: break_times.name });
    if (!deleted) throw new NotFoundException("Break not found in this organization.");
    await this.audit.record({
      organizationId,
      userId: actor,
      action: "BREAK_DELETE",
      entity: "break_time",
      entityId: deleted.id,
      details: { name: deleted.name },
    });
    return { message: `Break "${deleted.name}" deleted.`, id: deleted.id };
  }

  // Time tables

  private async loadTimeTables(organizationId: string, id?: string) {
    const tables = await this.db
      .select()
      .from(time_tables)
      .where(
        and(
          eq(time_tables.organization_id, organizationId),
          id ? eq(time_tables.id, id) : undefined
        )
      )
      .orderBy(asc(time_tables.start_time), asc(time_tables.name));
    if (tables.length === 0) return [];

    const links = await this.db
      .select({
        timeTableId: time_table_breaks.time_table_id,
        id: break_times.id,
        name: break_times.name,
        start: break_times.start_time,
        end: break_times.end_time,
      })
      .from(time_table_breaks)
      .innerJoin(break_times, eq(time_table_breaks.break_time_id, break_times.id))
      .where(
        and(
          eq(time_table_breaks.organization_id, organizationId),
          inArray(
            time_table_breaks.time_table_id,
            tables.map((t) => t.id)
          )
        )
      )
      .orderBy(asc(break_times.start_time));

    return tables.map((t) => ({
      id: t.id,
      name: t.name,
      startTime: hhmm(t.start_time),
      endTime: hhmm(t.end_time),
      crossesMidnight: t.crosses_midnight,
      checkInStart: hhmmOrNull(t.checkin_start),
      checkInEnd: hhmmOrNull(t.checkin_end),
      checkOutStart: hhmmOrNull(t.checkout_start),
      checkOutEnd: hhmmOrNull(t.checkout_end),
      breaks: links
        .filter((l) => l.timeTableId === t.id)
        .map((l) => ({ id: l.id, name: l.name, startTime: hhmm(l.start), endTime: hhmm(l.end) })),
    }));
  }

  listTimeTables(organizationId: string) {
    return this.loadTimeTables(organizationId);
  }

  async createTimeTable(
    organizationId: string,
    dto: CreateTimeTableDto,
    actor: string | null = null
  ) {
    const name = dto.name.trim();
    const crosses = dto.crossesMidnight ?? false;
    this.assertTimeTableRange(dto.startTime, dto.endTime, crosses);
    this.assertPunchWindows({
      startTime: dto.startTime,
      endTime: dto.endTime,
      crossesMidnight: crosses,
      checkInStart: dto.checkInStart,
      checkInEnd: dto.checkInEnd,
      checkOutStart: dto.checkOutStart,
      checkOutEnd: dto.checkOutEnd,
    });
    await this.assertUniqueName(time_tables, "time table", organizationId, name);
    const attached = await this.loadBreaks(organizationId, dto.breakIds);
    this.assertBreaksFit(
      { startTime: dto.startTime, endTime: dto.endTime, crossesMidnight: crosses },
      attached
    );

    const createdId = await this.db.transaction(async (tx) => {
      const [created] = await tx
        .insert(time_tables)
        .values({
          organization_id: organizationId,
          name,
          start_time: dto.startTime,
          end_time: dto.endTime,
          crosses_midnight: crosses,
          checkin_start: windowValue(dto.checkInStart),
          checkin_end: windowValue(dto.checkInEnd),
          checkout_start: windowValue(dto.checkOutStart),
          checkout_end: windowValue(dto.checkOutEnd),
        })
        .returning({ id: time_tables.id });
      if (dto.breakIds.length > 0) {
        await tx.insert(time_table_breaks).values(
          dto.breakIds.map((b) => ({
            time_table_id: created.id,
            break_time_id: b,
            organization_id: organizationId,
          }))
        );
      }
      return created.id;
    });

    const [item] = await this.loadTimeTables(organizationId, createdId);
    await this.audit.record({
      organizationId,
      userId: actor,
      action: "TIMETABLE_CREATE",
      entity: "time_table",
      entityId: item.id,
      details: item,
    });
    return { message: `Time table "${name}" created.`, timeTable: item };
  }

  async updateTimeTable(
    organizationId: string,
    id: string,
    dto: UpdateTimeTableDto,
    actor: string | null = null
  ) {
    const [existing] = await this.loadTimeTables(organizationId, id);
    if (!existing) throw new NotFoundException("Time table not found in this organization.");

    const name = dto.name?.trim() ?? existing.name;
    const startTime = dto.startTime ?? existing.startTime;
    const endTime = dto.endTime ?? existing.endTime;
    const crosses = dto.crossesMidnight ?? existing.crossesMidnight;
    this.assertTimeTableRange(startTime, endTime, crosses);
    // A window that was not sent keeps its value; an empty one clears it.
    const pick = (sent: string | undefined, current: string | null) => (sent === undefined ? current : windowValue(sent));
    const windows = {
      checkInStart: pick(dto.checkInStart, existing.checkInStart),
      checkInEnd: pick(dto.checkInEnd, existing.checkInEnd),
      checkOutStart: pick(dto.checkOutStart, existing.checkOutStart),
      checkOutEnd: pick(dto.checkOutEnd, existing.checkOutEnd),
    };
    this.assertPunchWindows({ startTime, endTime, crossesMidnight: crosses, ...windows });
    if (dto.name !== undefined) {
      await this.assertUniqueName(time_tables, "time table", organizationId, name, id);
    }
    // Changing the hours alone can strand an attached break, so always check the effective set.
    const effective = dto.breakIds ? await this.loadBreaks(organizationId, dto.breakIds) : existing.breaks;
    this.assertBreaksFit({ startTime, endTime, crossesMidnight: crosses }, effective);

    await this.db.transaction(async (tx) => {
      await tx
        .update(time_tables)
        .set({
          name,
          start_time: startTime,
          end_time: endTime,
          crosses_midnight: crosses,
          checkin_start: windows.checkInStart,
          checkin_end: windows.checkInEnd,
          checkout_start: windows.checkOutStart,
          checkout_end: windows.checkOutEnd,
          updated_at: new Date(),
        })
        .where(and(eq(time_tables.id, id), eq(time_tables.organization_id, organizationId)));
      if (dto.breakIds) {
        await tx.delete(time_table_breaks).where(eq(time_table_breaks.time_table_id, id));
        if (dto.breakIds.length > 0) {
          await tx.insert(time_table_breaks).values(
            dto.breakIds.map((b) => ({
              time_table_id: id,
              break_time_id: b,
              organization_id: organizationId,
            }))
          );
        }
      }
    });

    const [item] = await this.loadTimeTables(organizationId, id);
    await this.audit.record({
      organizationId,
      userId: actor,
      action: "TIMETABLE_UPDATE",
      entity: "time_table",
      entityId: id,
      details: { before: existing, after: item },
    });
    return { message: `Time table "${name}" updated.`, timeTable: item };
  }

  async removeTimeTable(organizationId: string, id: string, actor: string | null = null) {
    const [inUse] = await this.db
      .select({ id: shifts.id })
      .from(shifts)
      .where(and(eq(shifts.time_table_id, id), eq(shifts.organization_id, organizationId)))
      .limit(1);
    if (inUse) {
      throw new ConflictException("This time table is used by a shift. Remove or change the shift first.");
    }
    const [deleted] = await this.db
      .delete(time_tables)
      .where(and(eq(time_tables.id, id), eq(time_tables.organization_id, organizationId)))
      .returning({ id: time_tables.id, name: time_tables.name });
    if (!deleted) throw new NotFoundException("Time table not found in this organization.");
    await this.audit.record({
      organizationId,
      userId: actor,
      action: "TIMETABLE_DELETE",
      entity: "time_table",
      entityId: deleted.id,
      details: { name: deleted.name },
    });
    return { message: `Time table "${deleted.name}" deleted.`, id: deleted.id };
  }

  // Shifts

  private async loadShifts(organizationId: string, id?: string) {
    const rows = await this.db
      .select({
        id: shifts.id,
        name: shifts.name,
        periodType: shifts.period_type,
        timeTableId: shifts.time_table_id,
        timeTableName: time_tables.name,
        startTime: time_tables.start_time,
        endTime: time_tables.end_time,
        crossesMidnight: time_tables.crosses_midnight,
        checkInStart: time_tables.checkin_start,
        checkInEnd: time_tables.checkin_end,
        checkOutStart: time_tables.checkout_start,
        checkOutEnd: time_tables.checkout_end,
      })
      .from(shifts)
      .innerJoin(time_tables, eq(shifts.time_table_id, time_tables.id))
      .where(and(eq(shifts.organization_id, organizationId), id ? eq(shifts.id, id) : undefined))
      .orderBy(asc(shifts.name));
    if (rows.length === 0) return [];

    const items = await this.db
      .select()
      .from(shift_period_items)
      .where(
        and(
          eq(shift_period_items.organization_id, organizationId),
          inArray(
            shift_period_items.shift_id,
            rows.map((r) => r.id)
          )
        )
      );

    return rows.map((r) => {
      const mine = items.filter((i) => i.shift_id === r.id);
      return {
        id: r.id,
        name: r.name,
        periodType: r.periodType,
        timeTableId: r.timeTableId,
        timeTableName: r.timeTableName,
        startTime: hhmm(r.startTime),
        endTime: hhmm(r.endTime),
        crossesMidnight: r.crossesMidnight,
        checkInStart: hhmmOrNull(r.checkInStart),
        checkInEnd: hhmmOrNull(r.checkInEnd),
        checkOutStart: hhmmOrNull(r.checkOutStart),
        checkOutEnd: hhmmOrNull(r.checkOutEnd),
        weeks: mine
          .filter((i) => i.week_no !== null)
          .map((i) => i.week_no as number)
          .sort((a, b) => a - b),
        weekdays: mine
          .filter((i) => i.weekday !== null)
          .map((i) => i.weekday as number)
          .sort((a, b) => a - b),
      };
    });
  }

  listShifts(organizationId: string) {
    return this.loadShifts(organizationId);
  }

  async createShift(organizationId: string, dto: CreateShiftDto, actor: string | null = null) {
    const name = dto.name.trim();
    const items = this.normalizePeriodItems(dto.periodType, dto.weeks, dto.weekdays);
    await this.assertUniqueName(shifts, "shift", organizationId, name);
    await this.assertTimeTableExists(organizationId, dto.timeTableId);

    const createdId = await this.db.transaction(async (tx) => {
      const [created] = await tx
        .insert(shifts)
        .values({
          organization_id: organizationId,
          name,
          time_table_id: dto.timeTableId,
          period_type: dto.periodType,
        })
        .returning({ id: shifts.id });
      await tx.insert(shift_period_items).values(
        items.map((i) => ({ ...i, organization_id: organizationId, shift_id: created.id }))
      );
      return created.id;
    });

    const [item] = await this.loadShifts(organizationId, createdId);
    await this.audit.record({
      organizationId,
      userId: actor,
      action: "SHIFT_CREATE",
      entity: "shift",
      entityId: item.id,
      details: item,
    });
    return { message: `Shift "${name}" created.`, shift: item };
  }

  async updateShift(
    organizationId: string,
    id: string,
    dto: UpdateShiftDto,
    actor: string | null = null
  ) {
    const [existing] = await this.loadShifts(organizationId, id);
    if (!existing) throw new NotFoundException("Shift not found in this organization.");

    const name = dto.name?.trim() ?? existing.name;
    const periodType = dto.periodType ?? existing.periodType;
    const periodChanged = periodType !== existing.periodType;
    const touchesItems = periodChanged || dto.weeks !== undefined || dto.weekdays !== undefined;

    let items: ReturnType<ShiftsService["normalizePeriodItems"]> | null = null;
    if (touchesItems) {
      items = this.normalizePeriodItems(
        periodType,
        dto.weeks ?? (periodChanged ? undefined : existing.weeks),
        dto.weekdays ?? (periodChanged ? undefined : existing.weekdays)
      );
    }
    if (dto.name !== undefined) await this.assertUniqueName(shifts, "shift", organizationId, name, id);
    if (dto.timeTableId) await this.assertTimeTableExists(organizationId, dto.timeTableId);

    await this.db.transaction(async (tx) => {
      await tx
        .update(shifts)
        .set({
          name,
          period_type: periodType,
          time_table_id: dto.timeTableId ?? existing.timeTableId,
          updated_at: new Date(),
        })
        .where(and(eq(shifts.id, id), eq(shifts.organization_id, organizationId)));
      if (items) {
        await tx.delete(shift_period_items).where(eq(shift_period_items.shift_id, id));
        await tx
          .insert(shift_period_items)
          .values(items.map((i) => ({ ...i, organization_id: organizationId, shift_id: id })));
      }
    });

    const [item] = await this.loadShifts(organizationId, id);
    await this.audit.record({
      organizationId,
      userId: actor,
      action: "SHIFT_UPDATE",
      entity: "shift",
      entityId: id,
      details: { before: existing, after: item },
    });
    return { message: `Shift "${name}" updated.`, shift: item };
  }

  async removeShift(organizationId: string, id: string, actor: string | null = null) {
    // Deleting a shift would silently delete every assignment that uses it.
    const [assigned] = await this.db
      .select({ id: schedule_assignments.id })
      .from(schedule_assignments)
      .where(
        and(
          eq(schedule_assignments.shift_id, id),
          eq(schedule_assignments.organization_id, organizationId)
        )
      )
      .limit(1);
    if (assigned) {
      throw new ConflictException(
        "This shift is assigned to a department, group or employee. Remove its assignments first."
      );
    }
    const [deleted] = await this.db
      .delete(shifts)
      .where(and(eq(shifts.id, id), eq(shifts.organization_id, organizationId)))
      .returning({ id: shifts.id, name: shifts.name });
    if (!deleted) throw new NotFoundException("Shift not found in this organization.");
    await this.audit.record({
      organizationId,
      userId: actor,
      action: "SHIFT_DELETE",
      entity: "shift",
      entityId: deleted.id,
      details: { name: deleted.name },
    });
    return { message: `Shift "${deleted.name}" deleted.`, id: deleted.id };
  }
}
