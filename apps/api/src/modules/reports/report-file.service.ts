import { Injectable } from "@nestjs/common";
import {
  MAX_REPORT_EXPORT_ROWS,
  MAX_REPORT_PDF_ROWS,
  reportDefinition,
  reportToCsv,
  type ResolvedScope,
  companyAddressLine,
} from "@biometric/shared";
import { ReportsService } from "./reports.service";
import { CompanyProfileService } from "../organization/company-profile.service";
import { reportToPdf } from "./report-pdf";
import { reportToXlsx } from "./report-xlsx";
import type { ReportQueryDto } from "./dto";

const BYTE_ORDER_MARK = String.fromCharCode(0xfeff);

export const REPORT_CONTENT_TYPE = {
  csv: "text/csv; charset=utf-8",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pdf: "application/pdf",
} as const;

export type ReportFileFormat = keyof typeof REPORT_CONTENT_TYPE;

export interface ReportFile {
  content: Buffer;
  contentType: string;
  kind: string;
  label: string;
  from: string;
  to: string;
  rows: number;
  truncated: boolean;
}

const day = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** A report as a file, for a download and for a scheduled delivery. */
@Injectable()
export class ReportFileService {
  constructor(
    private readonly reports: ReportsService,
    private readonly profiles: CompanyProfileService
  ) {}

  /** Name, contact details and logo printed on a PDF. */
  private async companyHeader(organizationId: string) {
    const [profile, logo] = await Promise.all([this.profiles.get(organizationId), this.profiles.logo(organizationId)]);
    const details = [companyAddressLine(profile), profile.phone, profile.email, profile.website].filter(Boolean).join("  |  ");
    return { name: profile.name, details, logo: logo?.data ?? null };
  }

  async render(
    organizationId: string,
    scope: ResolvedScope,
    kind: string,
    q: ReportQueryDto,
    format: ReportFileFormat,
    hiddenColumns: readonly string[] = []
  ): Promise<ReportFile> {
    // A PDF is built in memory page by page, so it holds fewer rows than a spreadsheet file.
    const full = await this.reports.run(organizationId, scope, kind, q, format === "pdf" ? MAX_REPORT_PDF_ROWS : MAX_REPORT_EXPORT_ROWS);
    // Columns hidden on the screen are left out of the file; at least one column always stays.
    const hide = new Set(hiddenColumns);
    const kept = full.columns.filter((c) => !hide.has(c.key));
    const columns = kept.length > 0 ? kept : full.columns;
    const definition = reportDefinition(full.kind);
    const label = definition?.label ?? full.kind;

    let content: Buffer;
    if (format === "pdf") {
      content = Buffer.from(
        await reportToPdf({
          title: label,
          description: definition?.description ?? "",
          period: full.from === full.to ? day(full.from) : `${day(full.from)} - ${day(full.to)}`,
          filters: await this.reports.filterLabels(organizationId, q),
          columns,
          rows: full.rows,
          truncated: full.truncated,
          generatedAt: new Date().toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }) + " UTC",
          company: await this.companyHeader(organizationId),
        })
      );
    } else if (format === "xlsx") {
      content = Buffer.from(await reportToXlsx(label, columns, full.rows));
    } else {
      content = Buffer.from(`${BYTE_ORDER_MARK}${reportToCsv(columns, full.rows)}`, "utf8");
    }
    return {
      content,
      contentType: REPORT_CONTENT_TYPE[format],
      kind: full.kind,
      label,
      from: full.from,
      to: full.to,
      rows: full.rows.length,
      truncated: full.truncated,
    };
  }
}
