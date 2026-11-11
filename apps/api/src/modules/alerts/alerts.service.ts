import { Injectable } from "@nestjs/common";
import { alert_logs, and, desc, employees, eq, sql } from "@biometric/db";
import type { AlertLogItem, AlertLogPage } from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { ListAlertLogsQueryDto } from "./dto";

const DEFAULT_PAGE_SIZE = 20;

@Injectable()
export class AlertsService {
  constructor(private readonly databaseService: DatabaseService) {}

  private get db() {
    return this.databaseService.db;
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
