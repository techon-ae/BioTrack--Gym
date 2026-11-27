import { DEFAULT_PORT, type ReportKind } from "@biometric/shared";
import type { ScheduleInput, ScheduleItem } from "../services/schedules.service";
import { readHiddenColumns } from "../hooks/useReports";

/** The form keeps text where the person types it; `toInput` turns it into what the API takes. */
export interface ScheduleForm {
  name: string;
  reportKind: string;
  format: ScheduleInput["format"];
  frequency: ScheduleInput["frequency"];
  weekday: number;
  monthDay: string;
  sendTime: string;
  period: ScheduleInput["period"];
  branchId: string;
  departmentId: string;
  groupId: string;
  destination: ScheduleInput["destination"];
  emails: string;
  host: string;
  port: string;
  username: string;
  password: string;
  directory: string;
  ftpSecure: boolean;
}

/** Filters taken from the report the person is looking at. */
export interface SchedulePreset {
  kind: ReportKind;
  name: string;
  branchId?: string | null;
  departmentId?: string | null;
  groupId?: string | null;
}

export function newForm(preset?: SchedulePreset, defaultKind: ReportKind = "daily_time_card"): ScheduleForm {
  return {
    name: preset?.name ?? "",
    reportKind: preset?.kind ?? defaultKind,
    format: "pdf",
    frequency: "DAILY",
    weekday: 1,
    monthDay: "1",
    sendTime: "08:00",
    period: "YESTERDAY",
    branchId: preset?.branchId ?? "",
    departmentId: preset?.departmentId ?? "",
    groupId: preset?.groupId ?? "",
    destination: "EMAIL",
    emails: "",
    host: "",
    port: "",
    username: "",
    password: "",
    directory: "",
    ftpSecure: true,
  };
}

export function formOf(item: ScheduleItem): ScheduleForm {
  return {
    name: item.name,
    reportKind: item.reportKind,
    format: item.format,
    frequency: item.frequency,
    weekday: item.weekday ?? 1,
    monthDay: String(item.monthDay ?? 1),
    sendTime: item.sendTime,
    period: item.period,
    branchId: item.branchId ?? "",
    departmentId: item.departmentId ?? "",
    groupId: item.groupId ?? "",
    destination: item.destination,
    emails: item.emails.join(", "),
    host: item.host ?? "",
    port: item.port ? String(item.port) : "",
    username: item.username ?? "",
    password: "",
    directory: item.directory ?? "",
    ftpSecure: item.ftpSecure,
  };
}

export const emailsOf = (text: string) => text.split(/[\s,;]+/).filter(Boolean);

export function toInput(form: ScheduleForm, editing: ScheduleItem | null): ScheduleInput {
  const server = form.destination !== "EMAIL";
  return {
    name: form.name.trim(),
    reportKind: form.reportKind,
    format: form.format,
    frequency: form.frequency,
    weekday: form.frequency === "WEEKLY" ? form.weekday : null,
    monthDay: form.frequency === "MONTHLY" ? Number(form.monthDay) : null,
    sendTime: form.sendTime,
    period: form.period,
    branchId: form.branchId || null,
    departmentId: form.departmentId || null,
    groupId: form.groupId || null,
    // The same report keeps its columns; a new choice of report takes the columns chosen on that report.
    hiddenColumns: editing?.reportKind === form.reportKind ? editing.hiddenColumns : readHiddenColumns(form.reportKind),
    destination: form.destination,
    emails: server ? [] : emailsOf(form.emails),
    host: server ? form.host.trim() : null,
    port: server ? Number(form.port) || DEFAULT_PORT[form.destination as "FTP" | "SFTP"] : null,
    username: server ? form.username.trim() : null,
    password: server && form.password ? form.password : undefined,
    directory: server ? form.directory.trim() || null : null,
    ftpSecure: form.ftpSecure,
  };
}
