import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  branches,
  employees,
  organizations,
  request_histories,
  requests,
  users,
  and,
  desc,
  eq,
  sql,
  errorText,
} from "@biometric/db";
import {
  REQUEST_MODULE,
  REQUEST_TYPE_LABEL,
  Role,
  hasPermission,
  isWholeDayRequest,
  leaveTypeLabel,
  requestEmailRecipients,
  storedToInput,
  type Approver,
} from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { MailerService } from "../../common/mail/mailer.service";
import { resolveScope } from "../../common/scope/resolve-scope";
import { employeeWhere } from "../../common/scope/scope-filter";
import { AuthService } from "../auth/auth.service";
import { PushService } from "../notifications/push.service";

/** Most approvers one request writes to. */
const MAX_RECIPIENTS = 20;

type Loaded = NonNullable<Awaited<ReturnType<RequestNotifierService["load"]>>>;

const readable = (local: string | null | undefined) => (local ? local.replace("T", " ") : "");

/**
 * Emails and phone notifications about requests: approvers when one waits, the employee when it is decided. Called
 * after the change is saved and never awaited, so a mail problem cannot fail or slow a request.
 */
@Injectable()
export class RequestNotifierService {
  private readonly log = new Logger(RequestNotifierService.name);

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly mailer: MailerService,
    private readonly auth: AuthService,
    private readonly config: ConfigService,
    private readonly push: PushService
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  /** A new request waits for approval, or a manager agreed and it now waits for the final one. */
  waiting(organizationId: string, requestId: string, actorId: string, stage: "FIRST" | "FINAL") {
    this.run(organizationId, requestId, async (r) => {
      const approvers = await this.approvers(r, actorId);
      const to = requestEmailRecipients(approvers, stage, r.twoStep).slice(0, MAX_RECIPIENTS);
      const lead = stage === "FINAL" ? "A manager approved this request. It waits for your final approval." : "A request waits for your approval.";
      const ids = approvers.filter((a) => to.includes(a.email)).map((a) => a.userId);
      await this.push.send(organizationId, ids, { title: "Request waiting", body: lead, screen: "approvals" });
      if (this.emails(r)) await this.send(to, `${r.typeLabel} request from ${r.employeeName}`, this.body(r, lead, "requests"));
    });
  }

  /** The request was approved, rejected or revoked: tell the person it is about. */
  decided(organizationId: string, requestId: string, actorId: string) {
    this.run(organizationId, requestId, async (r) => {
      const [account] = await this.db
        .select({ id: users.id, email: users.email })
        .from(users)
        .where(and(eq(users.organization_id, organizationId), eq(users.employee_id, r.employeeId), eq(users.is_active, true)));
      if (account?.id === actorId) return;
      const word = r.status.toLowerCase();
      if (account) await this.push.send(organizationId, [account.id], { title: `Request ${word}`, body: `Your ${r.typeLabel.toLowerCase()} request was ${word}.`, screen: "requests" });
      const to = r.employeeEmail || account?.email;
      if (!to || !this.emails(r)) return;
      const [last] = await this.db
        .select({ note: request_histories.note })
        .from(request_histories)
        .where(and(eq(request_histories.organization_id, organizationId), eq(request_histories.request_id, requestId)))
        .orderBy(desc(request_histories.created_at))
        .limit(1);
      const lead = `Your ${r.typeLabel.toLowerCase()} request was ${word}.${last?.note ? `\nNote: ${last.note}` : ""}`;
      await this.send([to], `Your ${r.typeLabel.toLowerCase()} request was ${word}`, this.body(r, lead, "my-requests"));
    });
  }

  private run(organizationId: string, requestId: string, work: (r: Loaded) => Promise<void>) {
    if (!this.mailer.isConfigured() && !this.push.enabled) return;
    void (async () => {
      const loaded = await this.load(organizationId, requestId);
      if (loaded) await work(loaded);
    })().catch((err) => this.log.warn(`Could not tell anyone about request ${requestId}: ${errorText(err)}`));
  }

  /** Email also needs a mail server and the company's switch. */
  private emails(r: Loaded): boolean {
    return this.mailer.isConfigured() && r.enabled;
  }

  private async load(organizationId: string, requestId: string) {
    const [row] = await this.db
      .select({
        organizationId: requests.organization_id,
        type: requests.type,
        status: requests.status,
        employeeId: requests.employee_id,
        punchTime: requests.punch_time,
        punchState: requests.punch_state,
        startAt: requests.start_at,
        endAt: requests.end_at,
        leaveType: requests.leave_type,
        shiftName: sql<string | null>`(select s.name from shifts s where s.id = ${requests.shift_id})`,
        reason: requests.reason,
        employeeName: sql<string>`concat_ws(' ', ${employees.first_name}, ${employees.last_name})`,
        employeeCode: employees.employee_code,
        employeeEmail: employees.email,
        timezone: branches.timezone,
        company: organizations.name,
        enabled: organizations.request_emails,
        twoStep: organizations.two_step_approval,
      })
      .from(requests)
      .innerJoin(employees, eq(employees.id, requests.employee_id))
      .innerJoin(branches, eq(branches.id, employees.branch_id))
      .innerJoin(organizations, eq(organizations.id, requests.organization_id))
      .where(and(eq(requests.organization_id, organizationId), eq(requests.id, requestId)));
    return row ? { ...row, typeLabel: REQUEST_TYPE_LABEL[row.type] } : null;
  }

  /** Accounts that may decide this request: the right on its type, the employee in their access, not their own. */
  private async approvers(r: Loaded, actorId: string): Promise<(Approver & { userId: string })[]> {
    const accounts = await this.db
      .select({
        id: users.id,
        email: users.email,
        role: users.role,
        customRoleId: users.custom_role_id,
        branchId: users.branch_id,
        employeeId: users.employee_id,
        accessScope: users.access_scope,
      })
      .from(users)
      .where(and(eq(users.organization_id, r.organizationId), eq(users.is_active, true), sql`${users.role} <> 'EMPLOYEE'`, sql`${users.email} IS NOT NULL`));

    const found: (Approver & { userId: string })[] = [];
    for (const account of accounts) {
      if (account.id === actorId || account.employeeId === r.employeeId) continue;
      if (account.role !== Role.COMPANY_ADMIN) {
        const permissions = await this.auth.getEffectivePermissions(r.organizationId, account.role, account.customRoleId);
        if (!hasPermission(permissions.modules, REQUEST_MODULE[r.type], "update")) continue;
      }
      const scope = await resolveScope(this.db, { ...account, organizationId: r.organizationId });
      const [visible] = await this.db
        .select({ id: employees.id })
        .from(employees)
        .where(and(eq(employees.organization_id, r.organizationId), eq(employees.id, r.employeeId), employeeWhere(scope)));
      if (visible) found.push({ email: account.email!, role: account.role, userId: account.id });
    }
    return found;
  }

  private body(r: Loaded, lead: string, page: "requests" | "my-requests"): string {
    const input = storedToInput(r, r.timezone);
    const when =
      r.type === "MANUAL_LOG"
        ? readable(input.punchTime)
        : isWholeDayRequest(r.type)
          ? input.startDate === input.endDate
            ? input.startDate!
            : `${input.startDate} to ${input.endDate}`
          : `${readable(input.startAt)} to ${readable(input.endAt)}`;
    const appUrl = this.config.get<string>("APP_URL")?.trim().replace(/\/+$/, "");
    return [
      lead,
      "",
      `Company:  ${r.company}`,
      `Employee: ${r.employeeName} (${r.employeeCode})`,
      `Request:  ${r.typeLabel}${r.leaveType ? `, ${leaveTypeLabel(r.leaveType)}` : ""}`,
      `When:     ${when}`,
      ...(r.shiftName ? [`Shift:    ${r.shiftName}`] : []),
      ...(r.reason ? [`Reason:   ${r.reason}`] : []),
      ...(appUrl ? ["", `Open it: ${appUrl}/${page}`] : []),
    ].join("\n");
  }

  /** One message each, so nobody sees the others' addresses and one bad address stops nobody else. */
  private async send(to: string[], subject: string, text: string) {
    for (const address of to) {
      try {
        await this.mailer.send({ to: [address], subject, text });
      } catch (err) {
        this.log.warn(`Could not email ${address}: ${errorText(err)}`);
      }
    }
  }
}
