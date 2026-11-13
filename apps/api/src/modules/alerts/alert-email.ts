import type { AlertType } from "@biometric/shared";
import type { AlertPeriod } from "./alert-schedule";

export interface AlertEmailInput {
  employeeName: string;
  employeeCode: string;
  departmentName: string;
  type: AlertType;
  count: number;
  limit: number;
  period: AlertPeriod;
}

export interface AlertEmailContent {
  subject: string;
  text: string;
}

/** What is counted, as it reads after a number: "1 late arrival", "3 late arrivals". */
const COUNTED_THING: Record<AlertType, { one: string; many: string }> = {
  LATE: { one: "late arrival", many: "late arrivals" },
  EARLY_LEAVE: { one: "early departure", many: "early departures" },
  ABSENCE: { one: "absent day", many: "absent days" },
};

export function countedText(type: AlertType, count: number): string {
  const thing = COUNTED_THING[type];
  return `${count} ${count === 1 ? thing.one : thing.many}`;
}

function periodText({ start, end }: AlertPeriod): string {
  return start === end ? start : `${start} to ${end}`;
}

/**
 * Every alert email has the same layout:
 *   subject: "Attendance alert: <name> - <count> <thing> (limit <limit>)"
 *   body:    a heading, then Employee / Department / Alert / Period lines, then a footer.
 */
export function buildAlertEmail(input: AlertEmailInput): AlertEmailContent {
  const counted = countedText(input.type, input.count);
  const subject = `Attendance alert: ${input.employeeName} - ${counted} (limit ${input.limit})`;
  const text = [
    "Attendance alert",
    "",
    `Employee:   ${input.employeeName} (${input.employeeCode})`,
    `Department: ${input.departmentName}`,
    `Alert:      ${counted}, above the limit of ${input.limit}`,
    `Period:     ${periodText(input.period)}`,
    "",
    "This is an automatic message. Please do not reply to it.",
  ].join("\n");
  return { subject, text };
}
