import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { holidays, rule_sets, audit_logs, eq, and, asc } from "@biometric/db";
import { validateHoliday, type HolidayItem, type HolidayListItem } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { RulesService, type RulesActor } from "./rules.service";
import type { HolidayDto } from "./dto";

const HOLIDAY_COLUMNS = {
  id: holidays.id,
  name: holidays.name,
  startDate: holidays.start_date,
  endDate: holidays.end_date,
};

/** Holidays belong to one rule set each; they are never inherited by other rule sets. */
@Injectable()
export class HolidaysService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly rulesService: RulesService
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  /** Every holiday of the company with the rule set it belongs to, oldest first. */
  async listAll(organizationId: string): Promise<HolidayListItem[]> {
    const rows = await this.db
      .select({
        ...HOLIDAY_COLUMNS,
        ruleSetId: rule_sets.id,
        ruleSetName: rule_sets.name,
        scope: rule_sets.scope,
        ruleSetActive: rule_sets.is_active,
      })
      .from(holidays)
      .innerJoin(rule_sets, eq(rule_sets.id, holidays.rule_set_id))
      .where(eq(holidays.organization_id, organizationId))
      .orderBy(asc(holidays.start_date), asc(holidays.name));
    return rows as HolidayListItem[];
  }

  async create(organizationId: string, actor: RulesActor, ruleSetId: string, dto: HolidayDto): Promise<HolidayItem> {
    const { ruleSet, values } = await this.prepare(organizationId, actor, ruleSetId, dto);
    return this.db.transaction(async (tx) => {
      await this.assertNotThere(tx, ruleSetId, values);
      const [created] = await tx
        .insert(holidays)
        .values({ organization_id: organizationId, rule_set_id: ruleSetId, ...values })
        .returning(HOLIDAY_COLUMNS);
      await this.rulesService.queueCovered(tx, organizationId, ruleSet, { from: created.startDate, to: created.endDate });
      await tx.insert(audit_logs).values(this.audit(organizationId, actor, "HOLIDAY_ADDED", ruleSetId, created));
      return created;
    });
  }

  async update(
    organizationId: string,
    actor: RulesActor,
    ruleSetId: string,
    holidayId: string,
    dto: HolidayDto
  ): Promise<HolidayItem> {
    const { ruleSet, values } = await this.prepare(organizationId, actor, ruleSetId, dto);
    return this.db.transaction(async (tx) => {
      await this.assertNotThere(tx, ruleSetId, values, holidayId);
      const [before] = await tx.select(HOLIDAY_COLUMNS).from(holidays).where(this.owned(organizationId, ruleSetId, holidayId));
      const [updated] = await tx
        .update(holidays)
        .set({ ...values, updated_at: new Date() })
        .where(this.owned(organizationId, ruleSetId, holidayId))
        .returning(HOLIDAY_COLUMNS);
      if (!updated || !before) throw new NotFoundException("Holiday not found.");
      // The days it covered before and the days it covers now both change.
      const from = before.startDate < updated.startDate ? before.startDate : updated.startDate;
      const to = before.endDate > updated.endDate ? before.endDate : updated.endDate;
      await this.rulesService.queueCovered(tx, organizationId, ruleSet, { from, to });
      await tx.insert(audit_logs).values(this.audit(organizationId, actor, "HOLIDAY_UPDATED", ruleSetId, updated));
      return updated;
    });
  }

  async remove(organizationId: string, actor: RulesActor, ruleSetId: string, holidayId: string) {
    this.rulesService.assertCanWrite(actor);
    const ruleSet = await this.rulesService.findOwned(organizationId, ruleSetId);
    return this.db.transaction(async (tx) => {
      const [removed] = await tx
        .delete(holidays)
        .where(this.owned(organizationId, ruleSetId, holidayId))
        .returning(HOLIDAY_COLUMNS);
      if (!removed) throw new NotFoundException("Holiday not found.");
      await this.rulesService.queueCovered(tx, organizationId, ruleSet, { from: removed.startDate, to: removed.endDate });
      await tx.insert(audit_logs).values(this.audit(organizationId, actor, "HOLIDAY_REMOVED", ruleSetId, removed));
      return { message: `${removed.name} removed.`, id: holidayId };
    });
  }

  /**
   * The same name on the same dates twice in one rule set is a mistake. The lock on the rule set makes
   * two saves made at once wait for each other.
   */
  private async assertNotThere(
    tx: Pick<DatabaseService["db"], "select">,
    ruleSetId: string,
    values: { name: string; start_date: string; end_date: string },
    exceptId?: string
  ) {
    await tx.select({ id: rule_sets.id }).from(rule_sets).where(eq(rule_sets.id, ruleSetId)).for("update");
    const sameDates = await tx
      .select({ id: holidays.id, name: holidays.name })
      .from(holidays)
      .where(and(eq(holidays.rule_set_id, ruleSetId), eq(holidays.start_date, values.start_date), eq(holidays.end_date, values.end_date)));
    if (sameDates.some((h) => h.id !== exceptId && h.name.toLowerCase() === values.name.toLowerCase())) {
      throw new ConflictException(`"${values.name}" is already a holiday on these dates.`);
    }
  }

  /** Role check, rule set ownership and the holiday's own rules, then the column values. */
  private async prepare(organizationId: string, actor: RulesActor, ruleSetId: string, dto: HolidayDto) {
    this.rulesService.assertCanWrite(actor);
    const ruleSet = await this.rulesService.findOwned(organizationId, ruleSetId);
    const errors = validateHoliday(dto);
    if (errors.length) throw new BadRequestException(errors);
    return { ruleSet, values: { name: dto.name.trim(), start_date: dto.startDate, end_date: dto.endDate } };
  }

  private owned(organizationId: string, ruleSetId: string, holidayId: string) {
    return and(
      eq(holidays.id, holidayId),
      eq(holidays.rule_set_id, ruleSetId),
      eq(holidays.organization_id, organizationId)
    );
  }

  private audit(organizationId: string, actor: RulesActor, action: string, ruleSetId: string, h: HolidayItem) {
    return {
      organization_id: organizationId,
      user_id: actor.id,
      action,
      entity: "holidays",
      entity_id: h.id,
      details: { ruleSetId, name: h.name, startDate: h.startDate, endDate: h.endDate },
    };
  }
}
