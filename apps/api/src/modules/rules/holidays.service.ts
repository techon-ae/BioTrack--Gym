import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import {
  holidays,
  holiday_targets,
  organizations,
  departments,
  employee_groups,
  employees,
  audit_logs,
  eq,
  and,
  asc,
  inArray,
  sql,
} from "@biometric/db";
import { validateHoliday, type HolidayAppliesTo, type HolidayItem, type HolidayListItem, type ResolvedScope } from "@biometric/shared";
import { employeeWhere } from "../../common/scope/scope-filter";
import { DatabaseService } from "../../database/database.service";
import { RecalcQueueService, type DbOrTx, type RecalcTarget } from "../attendance-queue/recalc-queue.service";
import { RulesService, type RulesActor } from "./rules.service";
import type { HolidayDto } from "./dto";

const HOLIDAY_COLUMNS = {
  id: holidays.id,
  name: holidays.name,
  startDate: holidays.start_date,
  endDate: holidays.end_date,
  appliesTo: holidays.applies_to,
};

/** Who a holiday is for, and the ids when it is not everyone. */
interface Audience {
  appliesTo: HolidayAppliesTo;
  ids: string[];
}

/** The column of `holiday_targets` each kind of list fills. */
const TARGET_FIELD = { DEPARTMENTS: "department_id", GROUPS: "employee_group_id", EMPLOYEES: "employee_id" } as const;

/** Company holidays. Each says for itself who gets the day off: everyone, departments, groups or people. */
@Injectable()
export class HolidaysService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly rulesService: RulesService,
    private readonly recalc: RecalcQueueService
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  /** Every holiday of the company with who it is for, oldest first. */
  async listAll(organizationId: string, access: ResolvedScope): Promise<HolidayListItem[]> {
    // Only the people the viewer may see are named; a holiday for none of them is left out.
    const people = employeeWhere(access);
    const [rows, targets] = await Promise.all([
      this.db
        .select(HOLIDAY_COLUMNS)
        .from(holidays)
        .where(eq(holidays.organization_id, organizationId))
        .orderBy(asc(holidays.start_date), asc(holidays.name)),
      this.db
        .select({
          holidayId: holiday_targets.holiday_id,
          id: sql<string>`coalesce(${holiday_targets.department_id}, ${holiday_targets.employee_group_id}, ${holiday_targets.employee_id})`,
          name: sql<string>`coalesce(${departments.name}, ${employee_groups.name}, concat_ws(' ', ${employees.first_name}, ${employees.last_name}))`,
        })
        .from(holiday_targets)
        .leftJoin(departments, eq(departments.id, holiday_targets.department_id))
        .leftJoin(employee_groups, eq(employee_groups.id, holiday_targets.employee_group_id))
        .leftJoin(employees, eq(employees.id, holiday_targets.employee_id))
        .where(
          and(
            eq(holiday_targets.organization_id, organizationId),
            people ? sql`(${holiday_targets.employee_id} IS NULL OR ${people})` : undefined
          )
        )
        .orderBy(sql`2`),
    ]);
    const list = rows.map((h) => ({
      ...h,
      appliesTo: h.appliesTo as HolidayAppliesTo,
      targets: targets.filter((t) => t.holidayId === h.id).map((t) => ({ id: t.id, name: t.name })),
    }));
    return people ? list.filter((h) => h.appliesTo !== "EMPLOYEES" || h.targets.length > 0) : list;
  }

  async create(organizationId: string, actor: RulesActor, dto: HolidayDto): Promise<HolidayItem> {
    const { values, audience } = await this.prepare(organizationId, actor, dto);
    return this.db.transaction(async (tx) => {
      await this.assertNotThere(tx, organizationId, values);
      const [created] = await tx
        .insert(holidays)
        .values({ organization_id: organizationId, applies_to: audience.appliesTo, ...values })
        .returning(HOLIDAY_COLUMNS);
      await this.saveTargets(tx, organizationId, created.id, audience);
      await this.queue(tx, organizationId, audience, created.startDate, created.endDate);
      await tx.insert(audit_logs).values(this.audit(organizationId, actor, "HOLIDAY_ADDED", created, audience));
      return created;
    });
  }

  async update(organizationId: string, actor: RulesActor, holidayId: string, dto: HolidayDto): Promise<HolidayItem> {
    const { values, audience } = await this.prepare(organizationId, actor, dto);
    return this.db.transaction(async (tx) => {
      await this.assertNotThere(tx, organizationId, values, holidayId);
      const before = await this.find(tx, organizationId, holidayId);
      const [updated] = await tx
        .update(holidays)
        .set({ ...values, applies_to: audience.appliesTo, updated_at: new Date() })
        .where(this.owned(organizationId, holidayId))
        .returning(HOLIDAY_COLUMNS);
      await tx.delete(holiday_targets).where(eq(holiday_targets.holiday_id, holidayId));
      await this.saveTargets(tx, organizationId, holidayId, audience);
      // Who had it on the old days, and who has it on the new ones, may both change.
      const from = before.startDate < updated.startDate ? before.startDate : updated.startDate;
      const to = before.endDate > updated.endDate ? before.endDate : updated.endDate;
      await this.queue(tx, organizationId, before.audience, from, to);
      await this.queue(tx, organizationId, audience, from, to);
      await tx.insert(audit_logs).values(this.audit(organizationId, actor, "HOLIDAY_UPDATED", updated, audience));
      return updated;
    });
  }

  async remove(organizationId: string, actor: RulesActor, holidayId: string) {
    this.rulesService.assertCanWrite(actor);
    return this.db.transaction(async (tx) => {
      const before = await this.find(tx, organizationId, holidayId);
      await tx.delete(holidays).where(this.owned(organizationId, holidayId));
      await this.queue(tx, organizationId, before.audience, before.startDate, before.endDate);
      await tx.insert(audit_logs).values(this.audit(organizationId, actor, "HOLIDAY_REMOVED", before, before.audience));
      return { message: `${before.name} removed.`, id: holidayId };
    });
  }

  private async find(tx: DbOrTx, organizationId: string, holidayId: string) {
    const [holiday] = await tx.select(HOLIDAY_COLUMNS).from(holidays).where(this.owned(organizationId, holidayId));
    if (!holiday) throw new NotFoundException("Holiday not found.");
    const targets = await tx
      .select({
        id: sql<string>`coalesce(${holiday_targets.department_id}, ${holiday_targets.employee_group_id}, ${holiday_targets.employee_id})`,
      })
      .from(holiday_targets)
      .where(eq(holiday_targets.holiday_id, holidayId));
    const audience: Audience = { appliesTo: holiday.appliesTo as HolidayAppliesTo, ids: targets.map((t) => t.id) };
    return { ...holiday, audience };
  }

  private async saveTargets(tx: DbOrTx, organizationId: string, holidayId: string, { appliesTo, ids }: Audience) {
    if (appliesTo === "ALL") return;
    await tx
      .insert(holiday_targets)
      .values(ids.map((id) => ({ organization_id: organizationId, holiday_id: holidayId, [TARGET_FIELD[appliesTo]]: id })));
  }

  /** Works out the covered people's days again. */
  private async queue(tx: DbOrTx, organizationId: string, { appliesTo, ids }: Audience, from: string, to: string) {
    const target: RecalcTarget =
      appliesTo === "ALL"
        ? { all: true }
        : appliesTo === "DEPARTMENTS"
          ? { departmentIds: ids }
          : appliesTo === "GROUPS"
            ? { groupIds: ids }
            : { employeeIds: ids };
    await this.recalc.queueRange(tx, organizationId, target, from, to);
  }

  /**
   * The same name on the same dates twice is a mistake: add people to the first one instead. The lock on
   * the company makes two saves made at once wait for each other.
   */
  private async assertNotThere(
    tx: DbOrTx,
    organizationId: string,
    values: { name: string; start_date: string; end_date: string },
    exceptId?: string
  ) {
    await tx.select({ id: organizations.id }).from(organizations).where(eq(organizations.id, organizationId)).for("update");
    const sameDates = await tx
      .select({ id: holidays.id, name: holidays.name })
      .from(holidays)
      .where(
        and(
          eq(holidays.organization_id, organizationId),
          eq(holidays.start_date, values.start_date),
          eq(holidays.end_date, values.end_date)
        )
      );
    if (sameDates.some((h) => h.id !== exceptId && h.name.toLowerCase() === values.name.toLowerCase())) {
      throw new ConflictException(`"${values.name}" is already a holiday on these dates. Edit it to change who gets it.`);
    }
  }

  /** Role check, the holiday's own rules and who it is for. */
  private async prepare(organizationId: string, actor: RulesActor, dto: HolidayDto) {
    this.rulesService.assertCanWrite(actor);
    const errors = validateHoliday(dto);
    if (errors.length) throw new BadRequestException(errors);
    const audience: Audience = { appliesTo: dto.appliesTo, ids: dto.appliesTo === "ALL" ? [] : [...new Set(dto.targetIds ?? [])] };
    await this.assertTargets(organizationId, audience);
    return { audience, values: { name: dto.name.trim(), start_date: dto.startDate, end_date: dto.endDate } };
  }

  /** At least one choice, and every chosen department, group or person is this company's. */
  private async assertTargets(organizationId: string, { appliesTo, ids }: Audience) {
    if (appliesTo === "ALL") return;
    const noun = appliesTo.toLowerCase();
    if (ids.length === 0) throw new BadRequestException(`Choose at least one of the ${noun}.`);
    const table = appliesTo === "DEPARTMENTS" ? departments : appliesTo === "GROUPS" ? employee_groups : employees;
    const found = await this.db
      .select({ id: table.id })
      .from(table)
      .where(and(eq(table.organization_id, organizationId), inArray(table.id, ids)));
    if (found.length !== ids.length) throw new NotFoundException(`Some of the chosen ${noun} were not found.`);
  }

  private owned(organizationId: string, holidayId: string) {
    return and(eq(holidays.id, holidayId), eq(holidays.organization_id, organizationId));
  }

  private audit(organizationId: string, actor: RulesActor, action: string, h: Omit<HolidayItem, never>, audience: Audience) {
    return {
      organization_id: organizationId,
      user_id: actor.id,
      action,
      entity: "holidays",
      entity_id: h.id,
      details: { name: h.name, startDate: h.startDate, endDate: h.endDate, appliesTo: audience.appliesTo, count: audience.ids.length },
    };
  }
}
