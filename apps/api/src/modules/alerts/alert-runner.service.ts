import { Injectable, Logger } from "@nestjs/common";
import {
  alert_logs,
  and,
  daily_attendances,
  departments,
  employees,
  eq,
  inArray,
  or,
  rule_sets,
  sql,
  users,
  type RuleSet,
} from "@biometric/db";
import type { AlertType } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { resolveScope } from "../../common/scope/resolve-scope";
import { employeeWhere } from "../../common/scope/scope-filter";
import { MailerService } from "../../common/mail/mailer.service";
import { buildAlertEmail } from "./alert-email";
import { alertPeriodFor, type AlertPeriod } from "./alert-schedule";

interface AlertKind {
  type: AlertType;
  limit: (rule: RuleSet) => number | null;
  /** SQL condition that marks one attendance day as counting towards this alert. */
  dayCondition: ReturnType<typeof sql>;
}

const ALERT_KINDS: readonly AlertKind[] = [
  {
    type: "LATE",
    limit: (rule) => rule.alert_late_limit,
    dayCondition: sql`${daily_attendances.late_minutes} > 0`,
  },
  {
    type: "EARLY_LEAVE",
    limit: (rule) => rule.alert_early_leave_limit,
    dayCondition: sql`${daily_attendances.early_leave_minutes} > 0`,
  },
  {
    type: "ABSENCE",
    limit: (rule) => rule.alert_absence_limit,
    // A day still running can still improve, so only finished days count.
    dayCondition: sql`${daily_attendances.status} = 'ABSENT' AND NOT ${daily_attendances.provisional}`,
  },
];

interface PendingAlert {
  id: string;
  employeeId: string;
  kind: AlertKind;
  count: number;
  limit: number;
  period: AlertPeriod;
}

@Injectable()
export class AlertRunnerService {
  private readonly logger = new Logger(AlertRunnerService.name);

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly mailer: MailerService
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  /** Creates and sends every alert that is due on `today` for one company. Call inside runWithTenant. */
  async runForOrganization(organizationId: string, today: string): Promise<void> {
    const rules = await this.db
      .select()
      .from(rule_sets)
      .where(
        and(
          eq(rule_sets.organization_id, organizationId),
          eq(rule_sets.is_active, true),
          inArray(rule_sets.alert_frequency, ["DAILY", "WEEKLY", "MONTHLY"])
        )
      );

    for (const rule of rules) {
      const period = alertPeriodFor(
        { frequency: rule.alert_frequency, weekday: rule.alert_weekday, monthDay: rule.alert_month_day },
        today
      );
      if (!period) continue;
      const created = await this.createAlerts(organizationId, rule, period);
      if (created.length > 0) await this.sendAlerts(organizationId, created);
    }
  }

  /** Inserts a row per employee over the limit. The unique key skips alerts that already exist. */
  private async createAlerts(
    organizationId: string,
    rule: RuleSet,
    period: AlertPeriod
  ): Promise<PendingAlert[]> {
    const created: PendingAlert[] = [];
    const ruleMatch =
      rule.scope === "GLOBAL"
        ? or(eq(daily_attendances.rule_set_id, rule.id), sql`${daily_attendances.rule_set_id} is null`)
        : eq(daily_attendances.rule_set_id, rule.id);

    for (const kind of ALERT_KINDS) {
      const limit = kind.limit(rule);
      if (limit === null) continue;

      const over = await this.db
        .select({ employeeId: daily_attendances.employee_id, count: sql<number>`count(*)::int` })
        .from(daily_attendances)
        .where(
          and(
            eq(daily_attendances.organization_id, organizationId),
            sql`${daily_attendances.work_date} between ${period.start} and ${period.end}`,
            ruleMatch,
            kind.dayCondition
          )
        )
        .groupBy(daily_attendances.employee_id)
        .having(sql`count(*) > ${limit}`);
      if (over.length === 0) continue;

      const inserted = await this.db
        .insert(alert_logs)
        .values(
          over.map((row) => ({
            organization_id: organizationId,
            rule_set_id: rule.id,
            employee_id: row.employeeId,
            alert_type: kind.type,
            period_start: period.start,
            period_end: period.end,
            count_found: row.count,
            limit_value: limit,
          }))
        )
        .onConflictDoNothing()
        .returning({ id: alert_logs.id, employeeId: alert_logs.employee_id });

      const countByEmployee = new Map(over.map((row) => [row.employeeId, row.count]));
      for (const row of inserted) {
        created.push({
          id: row.id,
          employeeId: row.employeeId,
          kind,
          count: countByEmployee.get(row.employeeId) ?? limit + 1,
          limit,
          period,
        });
      }
    }
    return created;
  }

  /**
   * Active HR admins with an email, each with the employees (of `employeeIds`) they may see.
   * An alert names a person and their attendance, so it only goes to someone whose data access
   * covers that person (the same rule as every list in the app). An HR admin with full access
   * and a home branch keeps getting only that branch's alerts.
   */
  private async loadHrAdmins(organizationId: string, employeeIds: string[]) {
    const rows = await this.db
      .select({
        id: users.id,
        email: users.email,
        role: users.role,
        branchId: users.branch_id,
        employeeId: users.employee_id,
        accessScope: users.access_scope,
      })
      .from(users)
      .where(
        and(
          eq(users.organization_id, organizationId),
          eq(users.role, "HR_ADMIN"),
          eq(users.is_active, true),
          sql`${users.email} is not null`
        )
      );

    const admins: { email: string; branchId: string | null; fullAccess: boolean; visible: Set<string> }[] = [];
    for (const row of rows) {
      if (!row.email) continue;
      const scope = await resolveScope(this.db, { ...row, organizationId });
      const seen = await this.db
        .select({ id: employees.id })
        .from(employees)
        .where(and(eq(employees.organization_id, organizationId), inArray(employees.id, employeeIds), employeeWhere(scope)));
      admins.push({
        email: row.email,
        branchId: row.branchId,
        fullAccess: scope.employees.by === "ALL",
        visible: new Set(seen.map((s) => s.id)),
      });
    }
    return admins;
  }

  /** Sends one email per alert to the head of department and HR, then marks it SENT or FAILED. */
  private async sendAlerts(organizationId: string, alerts: PendingAlert[]): Promise<void> {
    const employeeIds = [...new Set(alerts.map((alert) => alert.employeeId))];
    const people = await this.db
      .select({
        id: employees.id,
        firstName: employees.first_name,
        lastName: employees.last_name,
        code: employees.employee_code,
        branchId: employees.branch_id,
        departmentName: departments.name,
        hodEmail: sql<string | null>`(select h.email from employees h where h.id = ${departments.hod_employee_id})`,
      })
      .from(employees)
      .innerJoin(departments, eq(departments.id, employees.department_id))
      .where(and(eq(employees.organization_id, organizationId), inArray(employees.id, employeeIds)));
    const peopleById = new Map(people.map((person) => [person.id, person]));
    const hrAdmins = await this.loadHrAdmins(organizationId, employeeIds);

    for (const alert of alerts) {
      const person = peopleById.get(alert.employeeId);
      const recipients = person
        ? [
            ...new Set([
              ...(person.hodEmail ? [person.hodEmail] : []),
              ...hrAdmins
                .filter(
                  (hr) =>
                    hr.visible.has(person.id) &&
                    (!hr.fullAccess || hr.branchId === null || hr.branchId === person.branchId)
                )
                .map((hr) => hr.email),
            ]),
          ]
        : [];

      try {
        if (!person || recipients.length === 0) {
          throw new Error("No recipient: add an email to the department head or to an HR admin account.");
        }
        const name = [person.firstName, person.lastName].filter(Boolean).join(" ");
        await this.mailer.send({
          to: recipients,
          ...buildAlertEmail({
            employeeName: name,
            employeeCode: person.code,
            departmentName: person.departmentName,
            type: alert.kind.type,
            count: alert.count,
            limit: alert.limit,
            period: alert.period,
          }),
        });
        await this.markResult(organizationId, alert.id, {
          status: "SENT",
          sent_at: new Date(),
          recipient_emails: recipients,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Unknown error while sending the email";
        this.logger.warn(`Alert ${alert.id} failed: ${message}`);
        await this.markResult(organizationId, alert.id, {
          status: "FAILED",
          error: message.slice(0, 500),
          recipient_emails: recipients,
        });
      }
    }
  }

  private async markResult(
    organizationId: string,
    alertId: string,
    values: Partial<typeof alert_logs.$inferInsert>
  ) {
    await this.db
      .update(alert_logs)
      .set(values)
      .where(and(eq(alert_logs.id, alertId), eq(alert_logs.organization_id, organizationId)));
  }
}
