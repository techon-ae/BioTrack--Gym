import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { audit_logs, leave_types, payroll_formulas, and, asc, eq } from "@biometric/db";
import {
  LEAVE_TYPES,
  formulaEffect,
  parseFormula,
  type PayrollFormula,
  type ResolvedScope,
} from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { assertCompanyWide } from "../../common/scope/scope-filter";
import { pgCode } from "../../common/pg-error";
import type { SaveFormulaDto } from "./dto";

const MAX_FORMULAS = 200;
const NAME_TAKEN = "There is already a formula with this name.";

export interface FormulaActor {
  userId: string;
  scope: ResolvedScope;
}

/** Salary formulas. They apply company-wide, so changing one needs access to the whole company. */
@Injectable()
export class PayrollFormulasService {
  constructor(private readonly databaseService: DatabaseService) {}

  private get db() {
    return this.databaseService.db;
  }

  async list(organizationId: string): Promise<PayrollFormula[]> {
    const rows = await this.db
      .select()
      .from(payroll_formulas)
      .where(eq(payroll_formulas.organization_id, organizationId))
      .orderBy(asc(payroll_formulas.kind), asc(payroll_formulas.name))
      .limit(MAX_FORMULAS);
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      kind: r.kind as PayrollFormula["kind"],
      effect: r.effect as PayrollFormula["effect"],
      leaveType: r.leave_type,
      expression: r.expression,
      remarks: r.remarks,
    }));
  }

  async create(organizationId: string, actor: FormulaActor, dto: SaveFormulaDto) {
    assertCompanyWide(actor.scope, "change salary formulas");
    const values = await this.checked(organizationId, dto);
    const saved = await this.list(organizationId);
    if (saved.length >= MAX_FORMULAS) throw new ConflictException(`A company can have ${MAX_FORMULAS} formulas.`);
    this.assertNameFree(saved, values.name);
    return this.saving(() =>
      this.db.transaction(async (tx) => {
        const [row] = await tx
          .insert(payroll_formulas)
          .values({ ...values, organization_id: organizationId, updated_by_user_id: actor.userId })
          .returning({ id: payroll_formulas.id });
        await tx.insert(audit_logs).values(this.audit(organizationId, actor, "FORMULA_ADDED", row.id, values.name));
        return row;
      })
    );
  }

  async update(organizationId: string, actor: FormulaActor, id: string, dto: SaveFormulaDto) {
    assertCompanyWide(actor.scope, "change salary formulas");
    const values = await this.checked(organizationId, dto);
    const saved = await this.list(organizationId);
    if (!saved.some((f) => f.id === id)) throw new NotFoundException("Formula not found.");
    this.assertNameFree(saved.filter((f) => f.id !== id), values.name);
    await this.saving(() =>
      this.db.transaction(async (tx) => {
        await tx
          .update(payroll_formulas)
          .set({ ...values, updated_by_user_id: actor.userId, updated_at: new Date() })
          .where(this.one(organizationId, id));
        await tx.insert(audit_logs).values(this.audit(organizationId, actor, "FORMULA_CHANGED", id, values.name));
      })
    );
    return { id };
  }

  async remove(organizationId: string, actor: FormulaActor, id: string) {
    assertCompanyWide(actor.scope, "change salary formulas");
    await this.db.transaction(async (tx) => {
      const [row] = await tx.delete(payroll_formulas).where(this.one(organizationId, id)).returning({ name: payroll_formulas.name });
      if (!row) throw new NotFoundException("Formula not found.");
      await tx.insert(audit_logs).values(this.audit(organizationId, actor, "FORMULA_REMOVED", id, row.name));
    });
    return { removed: true };
  }

  private one(organizationId: string, id: string) {
    return and(eq(payroll_formulas.organization_id, organizationId), eq(payroll_formulas.id, id));
  }

  private audit(organizationId: string, actor: FormulaActor, action: string, id: string, name: string) {
    return {
      organization_id: organizationId,
      user_id: actor.userId,
      action,
      entity: "payroll_formulas",
      entity_id: id,
      details: { name },
    };
  }

  private async checked(organizationId: string, dto: SaveFormulaDto) {
    const parsed = parseFormula(dto.expression, dto.kind);
    if (!parsed.ok) throw new BadRequestException(parsed.error);
    return {
      name: dto.name,
      kind: dto.kind,
      effect: formulaEffect(dto.kind, dto.effect),
      leave_type: dto.kind === "LEAVE" ? await this.leaveType(organizationId, dto.leaveType) : null,
      expression: dto.expression,
      remarks: dto.remarks || null,
    };
  }

  private async leaveType(organizationId: string, type: string | undefined) {
    if (!type) throw new BadRequestException("Choose the leave type.");
    if ((LEAVE_TYPES as readonly string[]).includes(type)) return type;
    const [own] = await this.db
      .select({ name: leave_types.name })
      .from(leave_types)
      .where(and(eq(leave_types.organization_id, organizationId), eq(leave_types.name, type)));
    if (!own) throw new BadRequestException("Choose one of the company's leave types.");
    return own.name;
  }

  private assertNameFree(others: PayrollFormula[], name: string) {
    if (others.some((f) => f.name.toLowerCase() === name.toLowerCase())) throw new ConflictException(NAME_TAKEN);
  }

  /** Two people saving the same name at once: the unique index decides. */
  private async saving<T>(write: () => Promise<T>): Promise<T> {
    try {
      return await write();
    } catch (err) {
      if (pgCode(err) === "23505") throw new ConflictException(NAME_TAKEN);
      throw err;
    }
  }
}
