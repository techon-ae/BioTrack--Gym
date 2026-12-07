import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { audit_logs, employee_payment_details, employees, payroll_run_lines, payroll_runs, and, asc, desc, eq, sql } from "@biometric/db";
import {
  PAYROLL_REPORTS,
  companyAddressLine,
  currencyDecimals,
  payrollReport,
  payrollReportRangeProblem,
  reportToCsv,
  type MyPayslip,
  type PayDetails,
  type PayrollReportKind,
  type PayrollReportLine,
  type PayrollReportPage,
  type ResolvedScope,
} from "@biometric/shared";
import { DatabaseService } from "../../database/database.service";
import { employeeWhere } from "../../common/scope/scope-filter";
import { CompanyProfileService } from "../organization/company-profile.service";
import { REPORT_CONTENT_TYPE, type ReportFileFormat } from "../reports/report-file.service";
import { reportToPdf } from "../reports/report-pdf";
import { reportToXlsx } from "../reports/report-xlsx";
import { payslipToPdf } from "./payslip-pdf";
import type { PayrollActor } from "./payroll.service";

const L = payroll_run_lines;
const R = payroll_runs;
const BYTE_ORDER_MARK = String.fromCharCode(0xfeff);
const DEFAULT_PAGE_SIZE = 50;
/** Run lines read for one report; a year of a large company fits. */
const MAX_LINES = 50_000;
const METHOD_LABEL: Record<string, string> = { BANK_TRANSFER: "Bank transfer", CASH: "Cash", CHEQUE: "Cheque" };

export interface PayrollFile {
  content: Buffer;
  contentType: string;
  fileName: string;
}

const monthText = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });

/**
 * Salary reports and payslips. Both read only finalised months (run lines keep their own copy of every
 * figure), so a draft never shows, and both follow the person's data access. They live in the payroll
 * module under the `payroll` right, so the `reports` right alone never shows pay.
 */
@Injectable()
export class PayrollReportsService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly profiles: CompanyProfileService
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  /** Finalised run lines of the people in reach, oldest month first, then by name. */
  private async lines(organizationId: string, scope: ResolvedScope, from: string, to: string, search?: string) {
    const problem = payrollReportRangeProblem(from, to);
    if (problem) throw new BadRequestException(problem);
    const term = search?.trim();
    const rows = await this.db
      .select({
        month: R.month,
        currency: R.currency,
        code: L.employee_code,
        name: L.employee_name,
        departmentName: L.department_name,
        branchName: L.branch_name,
        basic: L.basic,
        additions: L.additions,
        deductions: L.deductions,
        net: L.net,
        details: L.details,
      })
      .from(L)
      .innerJoin(R, eq(R.id, L.run_id))
      .innerJoin(employees, eq(employees.id, L.employee_id))
      .where(
        and(
          eq(L.organization_id, organizationId),
          eq(R.organization_id, organizationId),
          eq(R.status, "FINAL"),
          sql`${R.month} BETWEEN ${from} AND ${to}`,
          employeeWhere(scope),
          term ? sql`(${L.employee_name} ILIKE ${`%${term}%`} OR ${L.employee_code} ILIKE ${`%${term}%`})` : undefined
        )
      )
      .orderBy(asc(R.month), asc(L.employee_name), asc(L.employee_code))
      .limit(MAX_LINES);
    return rows.map((r) => ({ ...r, details: r.details as PayDetails }));
  }

  private async currency(organizationId: string, lines: { currency: string }[]) {
    if (lines.length) return lines[lines.length - 1].currency;
    const [run] = await this.db.select({ currency: R.currency }).from(R).where(eq(R.organization_id, organizationId)).orderBy(desc(R.month)).limit(1);
    return run?.currency ?? "";
  }

  async report(
    organizationId: string,
    scope: ResolvedScope,
    kind: PayrollReportKind,
    q: { from: string; to: string; search?: string; page?: number; pageSize?: number }
  ): Promise<PayrollReportPage> {
    const lines = await this.lines(organizationId, scope, q.from, q.to, q.search);
    const { columns, rows } = payrollReport(kind, lines as PayrollReportLine[]);
    const page = Math.max(1, q.page ?? 1);
    const pageSize = Math.min(200, Math.max(1, q.pageSize ?? DEFAULT_PAGE_SIZE));
    return {
      kind,
      columns,
      rows: rows.slice((page - 1) * pageSize, page * pageSize),
      total: rows.length,
      page,
      pageSize,
      currency: await this.currency(organizationId, lines),
      months: [...new Set(lines.map((l) => l.month))],
    };
  }

  /** Name, contact details and logo printed on a PDF. */
  private async companyHeader(organizationId: string) {
    const [profile, logo] = await Promise.all([this.profiles.get(organizationId), this.profiles.logo(organizationId)]);
    const details = [companyAddressLine(profile), profile.phone, profile.email, profile.website].filter(Boolean).join("  |  ");
    return { name: profile.name, details, logo: logo?.data ?? null };
  }

  async export(
    organizationId: string,
    scope: ResolvedScope,
    kind: PayrollReportKind,
    q: { from: string; to: string; search?: string },
    format: ReportFileFormat
  ): Promise<PayrollFile> {
    const lines = await this.lines(organizationId, scope, q.from, q.to, q.search);
    const { columns, rows } = payrollReport(kind, lines as PayrollReportLine[]);
    const { label, description } = PAYROLL_REPORTS[kind];
    const currency = await this.currency(organizationId, lines);
    const titled = columns.map((c) => (c.type === "number" && currency ? { ...c, label: `${c.label} (${currency})` } : c));
    let content: Buffer;
    if (format === "pdf") {
      content = await reportToPdf({
        title: label,
        description,
        period: q.from === q.to ? monthText(q.from) : `${monthText(q.from)} - ${monthText(q.to)}`,
        filters: [q.search?.trim() ? `Search: ${q.search.trim()}` : "", "Finalised months only"].filter(Boolean),
        columns: titled,
        rows,
        truncated: false,
        generatedAt: new Date().toISOString(),
        company: await this.companyHeader(organizationId),
      });
    } else if (format === "xlsx") {
      content = Buffer.from(await reportToXlsx(label, titled, rows));
    } else {
      content = Buffer.from(`${BYTE_ORDER_MARK}${reportToCsv(titled, rows)}`, "utf8");
    }
    return { content, contentType: REPORT_CONTENT_TYPE[format], fileName: `salary-${kind}-${q.from}-to-${q.to}.${format}` };
  }

  /** One person's payslip of a finalised month. Someone else's needs the payroll right and data access. */
  async payslip(organizationId: string, actor: PayrollActor, runId: string, employeeId: string, own: boolean): Promise<PayrollFile> {
    const [line] = await this.db
      .select({
        month: R.month,
        currency: R.currency,
        name: L.employee_name,
        code: L.employee_code,
        branch: L.branch_name,
        department: L.department_name,
        basic: L.basic,
        additions: L.additions,
        deductions: L.deductions,
        net: L.net,
        details: L.details,
        method: employee_payment_details.method,
        bank: employee_payment_details.bank_name,
        last4: employee_payment_details.account_last4,
      })
      .from(L)
      .innerJoin(R, eq(R.id, L.run_id))
      .innerJoin(employees, eq(employees.id, L.employee_id))
      .leftJoin(employee_payment_details, eq(employee_payment_details.employee_id, L.employee_id))
      .where(
        and(
          eq(L.organization_id, organizationId),
          eq(R.organization_id, organizationId),
          eq(L.run_id, runId),
          eq(L.employee_id, employeeId),
          eq(R.status, "FINAL"),
          own ? undefined : employeeWhere(actor.scope)
        )
      );
    if (!line) throw new NotFoundException("Payslip not found. Only finalised months have payslips.");
    const payment = line.method
      ? [METHOD_LABEL[line.method] ?? line.method, line.bank, line.last4 ? `account ending ${line.last4}` : null].filter(Boolean).join(", ")
      : null;
    const content = await payslipToPdf({
      company: await this.companyHeader(organizationId),
      month: line.month,
      currency: line.currency,
      decimals: currencyDecimals(line.currency),
      person: { name: line.name, code: line.code, branch: line.branch, department: line.department },
      basic: line.basic,
      additions: line.additions,
      deductions: line.deductions,
      net: line.net,
      details: line.details as PayDetails,
      payment,
    });
    await this.db.insert(audit_logs).values({
      organization_id: organizationId,
      user_id: actor.userId,
      action: "PAYSLIP_DOWNLOADED",
      entity: "employees",
      entity_id: employeeId,
      details: { month: line.month, own },
    });
    return { content, contentType: REPORT_CONTENT_TYPE.pdf, fileName: `payslip-${line.month}-${line.code}.pdf` };
  }

  /** Finalised months the signed-in employee was paid in, newest first. */
  async mine(organizationId: string, employeeId: string): Promise<MyPayslip[]> {
    return this.db
      .select({ runId: R.id, month: R.month, currency: R.currency, net: L.net })
      .from(L)
      .innerJoin(R, eq(R.id, L.run_id))
      .where(and(eq(L.organization_id, organizationId), eq(L.employee_id, employeeId), eq(R.status, "FINAL")))
      .orderBy(desc(R.month))
      .limit(120);
  }
}
