import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { audit_logs, departments, employee_formulas, employees, payroll_formulas, and, asc, eq, inArray, sql } from "@biometric/db";
import { structureProblem, type PayrollEmployeeOption, type PayrollFormula, type ResolvedScope } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { employeeWhere } from "../../common/scope/scope-filter";
import { isOwnRecord, type PayrollActor } from "./payroll.service";
import type { SaveStructureDto } from "./dto";

const MAX_OPTIONS = 1000;

/** The payroll structure: which formulas apply to each person. */
@Injectable()
export class PayrollStructureService {
  constructor(private readonly databaseService: DatabaseService) {}

  private get db() {
    return this.databaseService.db;
  }

  /** The people formulas can be set for, for the picker. */
  async options(organizationId: string, scope: ResolvedScope): Promise<PayrollEmployeeOption[]> {
    return this.db
      .select({
        id: employees.id,
        name: sql<string>`concat_ws(' ', ${employees.first_name}, ${employees.last_name})`,
        code: employees.employee_code,
        departmentName: departments.name,
      })
      .from(employees)
      .leftJoin(departments, eq(departments.id, employees.department_id))
      .where(and(eq(employees.organization_id, organizationId), employeeWhere(scope)))
      .orderBy(asc(employees.first_name), asc(employees.last_name), asc(employees.id))
      .limit(MAX_OPTIONS);
  }

  /** Gives every listed person exactly these formulas, replacing what they had. All or nobody. */
  async save(organizationId: string, actor: PayrollActor, dto: SaveStructureDto) {
    const employeeIds = [...new Set(dto.employeeIds)];
    const formulaIds = [...new Set(dto.formulaIds)];
    if (employeeIds.some((id) => isOwnRecord(actor, id))) {
      throw new ForbiddenException("You cannot change your own pay. Take yourself off the list.");
    }
    const found = await this.db
      .select({ id: employees.id })
      .from(employees)
      .where(and(eq(employees.organization_id, organizationId), inArray(employees.id, employeeIds), employeeWhere(actor.scope)));
    if (found.length !== employeeIds.length) throw new NotFoundException("Employee not found.");

    await this.db.transaction(async (tx) => {
      // One at a time per company, so two saves cannot add up to a mix neither person chose.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`payroll-structure:${organizationId}`}))`);
      const formulas = formulaIds.length
        ? await tx
            .select({ name: payroll_formulas.name, kind: payroll_formulas.kind, leaveType: payroll_formulas.leave_type })
            .from(payroll_formulas)
            .where(and(eq(payroll_formulas.organization_id, organizationId), inArray(payroll_formulas.id, formulaIds)))
        : [];
      if (formulas.length !== formulaIds.length) throw new BadRequestException("A chosen formula no longer exists.");
      const problem = structureProblem(formulas as Pick<PayrollFormula, "name" | "kind" | "leaveType">[]);
      if (problem) throw new BadRequestException(problem);

      await tx
        .delete(employee_formulas)
        .where(and(eq(employee_formulas.organization_id, organizationId), inArray(employee_formulas.employee_id, employeeIds)));
      if (formulaIds.length) {
        await tx.insert(employee_formulas).values(
          employeeIds.flatMap((employee_id) =>
            formulaIds.map((formula_id) => ({ organization_id: organizationId, employee_id, formula_id }))
          )
        );
      }
      await tx.insert(audit_logs).values({
        organization_id: organizationId,
        user_id: actor.userId,
        action: "PAYROLL_STRUCTURE_SAVED",
        entity: "employee_formulas",
        entity_id: employeeIds[0],
        details: { employeeIds, formulas: formulas.map((f) => f.name) },
      });
    });
    return { saved: employeeIds.length };
  }
}
