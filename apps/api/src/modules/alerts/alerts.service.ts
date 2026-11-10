import { BadRequestException, Injectable } from "@nestjs/common";
import { alert_logs, and, desc, employees, eq, rule_sets, sql } from "@biometric/db";
import type { AlertLogItem, AlertLogPage, AlertSettings } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { ListAlertLogsQueryDto, UpdateAlertSettingsDto } from "./dto";

const DEFAULT_RULE_NAME = "Global Company Attendance Policy";
const DEFAULT_PAGE_SIZE = 20;

const EMPTY_SETTINGS: AlertSettings = {
  lateLimit: null,
  earlyLeaveLimit: null,
  absenceLimit: null,
  frequency: "NONE",
  weekday: null,
  monthDay: null,
};

@Injectable()
export class AlertsService {
  constructor(private readonly databaseService: DatabaseService) {}

  private get db() {
    return this.databaseService.db;
  }

  private async findGlobalRule(organizationId: string) {
    const [rule] = await this.db
      .select()
      .from(rule_sets)
      .where(and(eq(rule_sets.organization_id, organizationId), eq(rule_sets.scope, "GLOBAL")))
      .limit(1);
    return rule ?? null;
  }

  async getSettings(organizationId: string): Promise<AlertSettings> {
    const rule = await this.findGlobalRule(organizationId);
    if (!rule) return { ...EMPTY_SETTINGS };
    return {
      lateLimit: rule.alert_late_limit,
      earlyLeaveLimit: rule.alert_early_leave_limit,
      absenceLimit: rule.alert_absence_limit,
      frequency: rule.alert_frequency,
      weekday: rule.alert_weekday,
      monthDay: rule.alert_month_day,
    };
  }

  async updateSettings(organizationId: string, dto: UpdateAlertSettingsDto): Promise<AlertSettings> {
    const rule = await this.findGlobalRule(organizationId);
    const current = await this.getSettings(organizationId);
    const next: AlertSettings = {
      lateLimit: dto.lateLimit !== undefined ? dto.lateLimit : current.lateLimit,
      earlyLeaveLimit: dto.earlyLeaveLimit !== undefined ? dto.earlyLeaveLimit : current.earlyLeaveLimit,
      absenceLimit: dto.absenceLimit !== undefined ? dto.absenceLimit : current.absenceLimit,
      frequency: dto.frequency ?? current.frequency,
      weekday: dto.weekday !== undefined ? dto.weekday : current.weekday,
      monthDay: dto.monthDay !== undefined ? dto.monthDay : current.monthDay,
    };

    if (next.frequency === "WEEKLY" && next.weekday === null) {
      throw new BadRequestException("Choose the day of the week for weekly alerts.");
    }
    if (next.frequency === "MONTHLY" && next.monthDay === null) {
      throw new BadRequestException("Choose the day of the month for monthly alerts.");
    }
    if (
      next.frequency !== "NONE" &&
      next.lateLimit === null &&
      next.earlyLeaveLimit === null &&
      next.absenceLimit === null
    ) {
      throw new BadRequestException("Set at least one limit, or switch the sending frequency to No.");
    }

    const values = {
      alert_late_limit: next.lateLimit,
      alert_early_leave_limit: next.earlyLeaveLimit,
      alert_absence_limit: next.absenceLimit,
      alert_frequency: next.frequency,
      alert_weekday: next.frequency === "WEEKLY" ? next.weekday : null,
      alert_month_day: next.frequency === "MONTHLY" ? next.monthDay : null,
      updated_at: new Date(),
    };

    if (rule) {
      await this.db
        .update(rule_sets)
        .set(values)
        .where(and(eq(rule_sets.id, rule.id), eq(rule_sets.organization_id, organizationId)));
    } else {
      await this.db
        .insert(rule_sets)
        .values({ organization_id: organizationId, scope: "GLOBAL", name: DEFAULT_RULE_NAME, ...values });
    }
    return this.getSettings(organizationId);
  }

  async listLogs(
    organizationId: string,
    branchScope: string | null,
    query: ListAlertLogsQueryDto
  ): Promise<AlertLogPage> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? DEFAULT_PAGE_SIZE;
    const where = and(
      eq(alert_logs.organization_id, organizationId),
      branchScope ? eq(employees.branch_id, branchScope) : undefined,
      query.status ? eq(alert_logs.status, query.status) : undefined,
      query.alertType ? eq(alert_logs.alert_type, query.alertType) : undefined
    );

    const [rows, [{ total }]] = await Promise.all([
      this.db
        .select({
          id: alert_logs.id,
          employeeId: alert_logs.employee_id,
          firstName: employees.first_name,
          lastName: employees.last_name,
          employeeCode: employees.employee_code,
          alertType: alert_logs.alert_type,
          periodStart: alert_logs.period_start,
          periodEnd: alert_logs.period_end,
          countFound: alert_logs.count_found,
          limitValue: alert_logs.limit_value,
          recipientEmails: alert_logs.recipient_emails,
          status: alert_logs.status,
          sentAt: alert_logs.sent_at,
          error: alert_logs.error,
          createdAt: alert_logs.created_at,
        })
        .from(alert_logs)
        .innerJoin(employees, eq(employees.id, alert_logs.employee_id))
        .where(where)
        .orderBy(desc(alert_logs.created_at))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      this.db
        .select({ total: sql<number>`count(*)::int` })
        .from(alert_logs)
        .innerJoin(employees, eq(employees.id, alert_logs.employee_id))
        .where(where),
    ]);

    const items: AlertLogItem[] = rows.map((row) => ({
      id: row.id,
      employeeId: row.employeeId,
      employeeName: [row.firstName, row.lastName].filter(Boolean).join(" "),
      employeeCode: row.employeeCode,
      alertType: row.alertType,
      periodStart: row.periodStart,
      periodEnd: row.periodEnd,
      countFound: row.countFound,
      limitValue: row.limitValue,
      recipientEmails: row.recipientEmails ?? [],
      status: row.status,
      sentAt: row.sentAt ? row.sentAt.toISOString() : null,
      error: row.error,
      createdAt: row.createdAt.toISOString(),
    }));
    return { items, total, page, pageSize };
  }
}
