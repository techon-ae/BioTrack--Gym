import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  audit_logs,
  branches,
  departments,
  employee_groups,
  organizations,
  report_schedules,
  and,
  asc,
  eq,
  sql,
  type ReportScheduleRow,
} from "@biometric/db";
import {
  DEFAULT_PORT,
  FULL_SCOPE,
  MAX_SCHEDULES,
  MAX_SEND_ATTEMPTS,
  RETRY_MINUTES,
  isScheduleDue,
  localDateOf,
  needsEmployee,
  reportDefinition,
  scheduleFileName,
  schedulePeriod,
  type ScheduleFormat,
  type ScheduleFrequency,
  type SchedulePeriod,
} from "@biometric/shared";
import { DatabaseService } from "../../../database/database.service";
import { getJwtSecret } from "../../../common/config/jwt-secret";
import { open, seal } from "../../../common/utils/secret-box";
import { ReportFileService } from "../report-file.service";
import { ReportDeliveryService } from "./report-delivery.service";
import type { ReportScheduleDto } from "./report-schedule.dto";

const timeOf = (instant: Date, timeZone: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(instant);

const timingOf = (row: ReportScheduleRow) => ({
  frequency: row.frequency as ScheduleFrequency,
  weekday: row.weekday,
  monthDay: row.month_day,
  sendTime: row.send_time,
});

/** What the API returns: never the saved password. */
const toItem = (row: ReportScheduleRow) => ({
  id: row.id,
  name: row.name,
  reportKind: row.report_kind,
  format: row.format,
  frequency: row.frequency,
  weekday: row.weekday,
  monthDay: row.month_day,
  sendTime: row.send_time,
  period: row.period,
  branchId: row.branch_id,
  departmentId: row.department_id,
  groupId: row.group_id,
  hiddenColumns: row.hidden_columns,
  destination: row.destination,
  emails: row.emails,
  host: row.host,
  port: row.port,
  username: row.username,
  hasPassword: row.password_encrypted !== null,
  directory: row.directory,
  ftpSecure: row.ftp_secure,
  hostFingerprint: row.host_fingerprint,
  isActive: row.is_active,
  lastRunAt: row.last_run_at,
  lastStatus: row.last_status,
  lastError: row.last_error,
});

/**
 * Reports sent by themselves. Only a Company Administrator manages them (the controller says so), because
 * a schedule sends company data outside the app; they therefore run with the whole company in view.
 */
@Injectable()
export class ReportSchedulesService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly files: ReportFileService,
    private readonly delivery: ReportDeliveryService,
    private readonly config: ConfigService
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  private secret(): string {
    return this.config.get<string>("SECRETS_KEY") || getJwtSecret(this.config);
  }

  private async company(organizationId: string) {
    const [org] = await this.db
      .select({ timeZone: organizations.default_timezone, name: organizations.name })
      .from(organizations)
      .where(eq(organizations.id, organizationId));
    return { timeZone: org?.timeZone || "Asia/Dubai", name: org?.name ?? "" };
  }

  async list(organizationId: string) {
    const rows = await this.db
      .select()
      .from(report_schedules)
      .where(eq(report_schedules.organization_id, organizationId))
      .orderBy(asc(report_schedules.name));
    const { timeZone } = await this.company(organizationId);
    return { items: rows.map(toItem), emailAvailable: this.delivery.emailAvailable(), timeZone };
  }

  private async find(organizationId: string, id: string) {
    const [row] = await this.db
      .select()
      .from(report_schedules)
      .where(and(eq(report_schedules.id, id), eq(report_schedules.organization_id, organizationId)));
    if (!row) throw new NotFoundException("Schedule not found.");
    return row;
  }

  /** The columns to save, after the rules that depend on each other. */
  private async values(organizationId: string, dto: ReportScheduleDto, before?: ReportScheduleRow) {
    const definition = reportDefinition(dto.reportKind);
    if (!definition) throw new BadRequestException("There is no such report.");
    if (needsEmployee(definition)) throw new BadRequestException("A report about one person cannot be scheduled.");
    if (dto.frequency === "WEEKLY" && dto.weekday == null) throw new BadRequestException("Choose the day of the week.");
    if (dto.frequency === "MONTHLY" && dto.monthDay == null) throw new BadRequestException("Choose the day of the month.");
    await this.assertFiltersBelong(organizationId, dto);

    const base = {
      name: dto.name.trim(),
      report_kind: definition.kind,
      format: dto.format,
      frequency: dto.frequency,
      weekday: dto.frequency === "WEEKLY" ? dto.weekday! : null,
      month_day: dto.frequency === "MONTHLY" ? dto.monthDay! : null,
      send_time: dto.sendTime,
      period: dto.period,
      branch_id: dto.branchId || null,
      department_id: dto.departmentId || null,
      group_id: dto.groupId || null,
      hidden_columns: dto.hiddenColumns ?? [],
      destination: dto.destination,
    };

    if (dto.destination === "EMAIL") {
      const emails = [...new Set((dto.emails ?? []).map((e) => e.trim().toLowerCase()))];
      if (emails.length === 0) throw new BadRequestException("Add at least one email address.");
      return {
        ...base,
        emails,
        host: null,
        port: null,
        username: null,
        password_encrypted: null,
        directory: null,
        ftp_secure: true,
        host_fingerprint: null,
      };
    }

    const host = dto.host?.trim();
    const username = dto.username?.trim();
    const port = dto.port ?? DEFAULT_PORT[dto.destination];
    const ftpSecure = dto.ftpSecure ?? true;
    if (!host) throw new BadRequestException("Enter the server name or address.");
    if (!username) throw new BadRequestException("Enter the username for the server.");
    // The saved password goes only to the server it was typed for: changing where or how it is sent
    // asks for it again.
    const sameServer =
      before &&
      before.destination === dto.destination &&
      before.host === host &&
      before.port === port &&
      before.username === username &&
      (dto.destination !== "FTP" || before.ftp_secure === ftpSecure);
    if (!dto.password && !(sameServer && before.password_encrypted)) {
      throw new BadRequestException("Enter the password for the server.");
    }
    return {
      ...base,
      emails: [],
      host,
      port,
      username,
      password_encrypted: dto.password ? seal(this.secret(), dto.password) : before!.password_encrypted,
      directory: dto.directory?.trim() || null,
      ftp_secure: ftpSecure,
      // Typing the password again also forgets the server key, for a replaced server.
      host_fingerprint: sameServer && !dto.password ? before.host_fingerprint : null,
    };
  }

  private async assertFiltersBelong(organizationId: string, dto: ReportScheduleDto) {
    const checks = [
      [dto.branchId, branches, "branch"],
      [dto.departmentId, departments, "department"],
      [dto.groupId, employee_groups, "group"],
    ] as const;
    for (const [id, table, what] of checks) {
      if (!id) continue;
      const [row] = await this.db
        .select({ id: table.id })
        .from(table)
        .where(and(eq(table.id, id), eq(table.organization_id, organizationId)));
      if (!row) throw new NotFoundException(`The chosen ${what} does not belong to this company.`);
    }
  }

  /** Today, when today's send time has already passed, so saving never sends at once. */
  private async alreadyPassed(organizationId: string, timing: ReturnType<typeof timingOf>) {
    const { timeZone } = await this.company(organizationId);
    const now = new Date();
    const today = localDateOf(now, timeZone);
    return isScheduleDue(timing, today, timeOf(now, timeZone), null) ? today : null;
  }

  private audit(organizationId: string, userId: string | null, action: string, id: string, details: Record<string, unknown>) {
    return this.db.insert(audit_logs).values({
      organization_id: organizationId,
      user_id: userId,
      action,
      entity: "report_schedules",
      entity_id: id,
      details,
    });
  }

  /** Where a schedule sends, for the activity log. */
  private whereTo(row: ReportScheduleRow) {
    return row.destination === "EMAIL" ? { emails: row.emails } : { server: `${row.host}:${row.port}`, folder: row.directory };
  }

  async create(organizationId: string, userId: string, dto: ReportScheduleDto) {
    const [{ count }] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(report_schedules)
      .where(eq(report_schedules.organization_id, organizationId));
    if (count >= MAX_SCHEDULES) throw new BadRequestException(`A company can have at most ${MAX_SCHEDULES} schedules.`);
    const values = await this.values(organizationId, dto);
    const lastRunOn = await this.alreadyPassed(organizationId, {
      frequency: dto.frequency,
      weekday: values.weekday,
      monthDay: values.month_day,
      sendTime: dto.sendTime,
    });
    const [row] = await this.db
      .insert(report_schedules)
      .values({ ...values, organization_id: organizationId, created_by_user_id: userId, last_run_on: lastRunOn })
      .returning();
    await this.audit(organizationId, userId, "REPORT_SCHEDULE_CREATED", row.id, { name: row.name, ...this.whereTo(row) });
    return toItem(row);
  }

  async update(organizationId: string, userId: string, id: string, dto: ReportScheduleDto) {
    const before = await this.find(organizationId, id);
    const values = await this.values(organizationId, dto, before);
    const lastRunOn = await this.alreadyPassed(organizationId, {
      frequency: dto.frequency,
      weekday: values.weekday,
      monthDay: values.month_day,
      sendTime: dto.sendTime,
    });
    const [row] = await this.db
      .update(report_schedules)
      .set({ ...values, ...(lastRunOn ? { last_run_on: lastRunOn } : {}), attempts: 0, retry_after: null, updated_at: new Date() })
      .where(and(eq(report_schedules.id, id), eq(report_schedules.organization_id, organizationId)))
      .returning();
    await this.audit(organizationId, userId, "REPORT_SCHEDULE_UPDATED", id, { name: row.name, ...this.whereTo(row) });
    return toItem(row);
  }

  async setActive(organizationId: string, userId: string, id: string, isActive: boolean) {
    const before = await this.find(organizationId, id);
    const lastRunOn = isActive ? await this.alreadyPassed(organizationId, timingOf(before)) : null;
    const [row] = await this.db
      .update(report_schedules)
      .set({ is_active: isActive, ...(lastRunOn ? { last_run_on: lastRunOn } : {}), attempts: 0, retry_after: null, updated_at: new Date() })
      .where(and(eq(report_schedules.id, id), eq(report_schedules.organization_id, organizationId)))
      .returning();
    await this.audit(organizationId, userId, "REPORT_SCHEDULE_UPDATED", id, { name: row.name, isActive });
    return toItem(row);
  }

  async remove(organizationId: string, userId: string, id: string) {
    const row = await this.find(organizationId, id);
    await this.db
      .delete(report_schedules)
      .where(and(eq(report_schedules.id, id), eq(report_schedules.organization_id, organizationId)));
    await this.audit(organizationId, userId, "REPORT_SCHEDULE_DELETED", id, { name: row.name });
    return { message: `Schedule "${row.name}" deleted.` };
  }

  /** Sends one schedule now, whatever its timing, and says whether it worked. */
  async sendNow(organizationId: string, userId: string, id: string) {
    const row = await this.find(organizationId, id);
    const error = await this.send(organizationId, row, userId);
    if (error) throw new BadRequestException(`Not sent: ${error}`);
    return { message: `"${row.name}" was sent.` };
  }

  /** Sends the schedules of one company that are due now. Safe to run on several API copies. */
  async runDue(organizationId: string) {
    const rows = await this.db
      .select()
      .from(report_schedules)
      .where(and(eq(report_schedules.organization_id, organizationId), eq(report_schedules.is_active, true)));
    if (rows.length === 0) return;
    const { timeZone } = await this.company(organizationId);
    for (const row of rows) {
      const now = new Date();
      const today = localDateOf(now, timeZone);
      if (row.retry_after && row.retry_after > now) continue;
      if (!isScheduleDue(timingOf(row), today, timeOf(now, timeZone), row.last_run_on)) continue;
      // Claimed for today before sending: a second API copy finds it taken.
      const [claimed] = await this.db
        .update(report_schedules)
        .set({ last_run_on: today })
        .where(
          and(
            eq(report_schedules.id, row.id),
            eq(report_schedules.is_active, true),
            sql`${report_schedules.last_run_on} IS DISTINCT FROM ${today}::date`
          )
        )
        .returning({ id: report_schedules.id });
      if (!claimed) continue;
      const error = await this.send(organizationId, row, null);
      if (error && row.attempts + 1 < MAX_SEND_ATTEMPTS) {
        // Give the claim back, to try again a little later.
        await this.db
          .update(report_schedules)
          .set({ last_run_on: null, attempts: row.attempts + 1, retry_after: new Date(Date.now() + RETRY_MINUTES * 60_000) })
          .where(eq(report_schedules.id, row.id));
      } else {
        await this.db.update(report_schedules).set({ attempts: 0, retry_after: null }).where(eq(report_schedules.id, row.id));
      }
    }
  }

  /** Makes the file and delivers it; records the outcome. Returns the error message, or null. */
  private async send(organizationId: string, row: ReportScheduleRow, userId: string | null): Promise<string | null> {
    let error: string | null = null;
    let fingerprint = row.host_fingerprint;
    let fileName = "";
    try {
      const company = await this.company(organizationId);
      const dates = schedulePeriod(row.period as SchedulePeriod, localDateOf(new Date(), company.timeZone));
      const format = row.format as ScheduleFormat;
      const report = await this.files.render(
        organizationId,
        FULL_SCOPE,
        row.report_kind,
        {
          ...dates,
          branchId: row.branch_id ?? undefined,
          departmentId: row.department_id ?? undefined,
          groupId: row.group_id ?? undefined,
        },
        format,
        row.hidden_columns
      );
      fileName = scheduleFileName(row.name, report.from, report.to, format);
      const file = { name: fileName, content: report.content, contentType: report.contentType };
      if (row.destination === "EMAIL") {
        const period = report.from === report.to ? report.from : `${report.from} to ${report.to}`;
        await this.delivery.email(
          row.emails,
          `${row.name}: ${period}`,
          [
            `${report.label} for ${company.name}, ${period}.`,
            `${report.rows} line${report.rows === 1 ? "" : "s"} in the attached file.`,
            report.truncated ? "The report was too long: the file holds only the first part." : "",
            "",
            "Sent automatically by BioTrack.",
          ].join("\n"),
          file
        );
      } else {
        const target = {
          host: row.host!,
          port: row.port!,
          username: row.username!,
          password: this.passwordOf(row),
          directory: row.directory,
        };
        if (row.destination === "FTP") await this.delivery.ftp(target, row.ftp_secure, file);
        else fingerprint = await this.delivery.sftp(target, row.host_fingerprint, file);
      }
    } catch (err) {
      error = (err instanceof Error ? err.message : String(err)).slice(0, 500);
    }
    await this.db
      .update(report_schedules)
      .set({ last_run_at: new Date(), last_status: error ? "FAILED" : "SENT", last_error: error, host_fingerprint: fingerprint })
      .where(eq(report_schedules.id, row.id));
    await this.audit(organizationId, userId, error ? "REPORT_SEND_FAILED" : "REPORT_SENT", row.id, {
      name: row.name,
      file: fileName,
      ...this.whereTo(row),
      ...(error ? { error } : {}),
    });
    return error;
  }

  private passwordOf(row: ReportScheduleRow): string {
    try {
      return open(this.secret(), row.password_encrypted!);
    } catch {
      throw new Error("The saved server password cannot be read (the server secret changed). Enter it again.");
    }
  }
}
