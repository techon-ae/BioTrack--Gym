import type { AuditLogItem } from "@biometric/shared";

export type AuditCategory = "SIGNIN" | "PEOPLE" | "ROLES" | "SCHEDULE" | "ATTENDANCE" | "DEVICES" | "OTHER";

export const AUDIT_CATEGORIES: { id: "ALL" | AuditCategory; label: string }[] = [
  { id: "ALL", label: "Everything" },
  { id: "SIGNIN", label: "Sign-ins" },
  { id: "PEOPLE", label: "People & accounts" },
  { id: "ROLES", label: "Roles & access" },
  { id: "SCHEDULE", label: "Shifts & rules" },
  { id: "ATTENDANCE", label: "Attendance & requests" },
  { id: "DEVICES", label: "Devices" },
];

const ACTION_LABELS: Record<string, string> = {
  LOGIN: "Signed in",
  SUPER_ADMIN_LOGIN: "Platform admin signed in",
  USER_CREATED: "Created an account",
  USER_ACTIVATED: "Switched an account on",
  USER_SUSPENDED: "Switched an account off",
  USER_ROLE_CHANGED: "Changed an account's role",
  EMPLOYEE_DELETED: "Deleted an employee",
  ROLE_PERMISSIONS_UPDATED: "Changed what a role can do",
  ROLE_PERMISSIONS_RESET: "Reset a role to its defaults",
  CUSTOM_ROLE_CREATED: "Created a custom role",
  CUSTOM_ROLE_UPDATED: "Edited a custom role",
  CUSTOM_ROLE_PERMISSIONS_UPDATED: "Changed what a custom role can do",
  CUSTOM_ROLE_DELETED: "Deleted a custom role",
  RULE_SET_CREATED: "Created a rule set",
  RULE_SET_UPDATED: "Edited a rule set",
  RULE_SET_DELETED: "Deleted a rule set",
  RULE_SET_SWITCHED_ON: "Switched a rule set on",
  RULE_SET_SWITCHED_OFF: "Switched a rule set off",
  SHIFT_CREATE: "Created a shift",
  SHIFT_UPDATE: "Edited a shift",
  SHIFT_DELETE: "Deleted a shift",
  TIMETABLE_CREATE: "Created a timetable",
  TIMETABLE_UPDATE: "Edited a timetable",
  TIMETABLE_DELETE: "Deleted a timetable",
  BREAK_CREATE: "Created a break",
  BREAK_UPDATE: "Edited a break",
  BREAK_DELETE: "Deleted a break",
  ASSIGNMENT_CREATE: "Assigned a shift",
  ASSIGNMENT_CHANGE: "Changed a shift assignment",
  ASSIGNMENT_END: "Ended a shift assignment",
  ASSIGNMENT_DELETE: "Removed a shift assignment",
  WEB_PUNCH: "Clocked in or out from the app",
  AUTO_APPROVED: "Request approved automatically",
  ATTENDANCE_RANGE_RECALCULATED: "Recalculated attendance for a period",
  ATTENDANCE_DAY_RECALCULATED: "Recalculated one attendance day",
  DEVICE_USER_SYNC_ON: "Turned on people sync for a device",
  DEVICE_USER_SYNC_OFF: "Turned off people sync for a device",
  RELEASE_DEVICE_SERIAL: "Released a device serial number",
  DEVICE_REMOVED: "Removed a device",
  DEVICE_RESTORED: "Added a removed device again",
  PASSWORD_CHANGED: "Changed their password",
  PASSWORD_RESET_REQUESTED: "Asked for a password reset link",
  PASSWORD_RESET: "Reset their password by email",
  USER_PASSWORD_RESET: "Reset an account's password",
  TWO_STEP_ENABLED: "Turned on two-step sign-in",
  TWO_STEP_DISABLED: "Turned off two-step sign-in",
  TWO_STEP_RECOVERY_CODE_USED: "Signed in with a recovery code",
  USER_TWO_STEP_DISABLED: "Turned off an account's two-step sign-in",
  EMPLOYEES_IMPORTED: "Imported employees from Excel",
  COMPANY_PROFILE_UPDATED: "Changed the company profile",
  COMPANY_LOGO_CHANGED: "Changed the company logo",
  COMPANY_LOGO_REMOVED: "Removed the company logo",
  REPORT_SCHEDULE_CREATED: "Scheduled a report",
  REPORT_SCHEDULE_UPDATED: "Changed a scheduled report",
  REPORT_SCHEDULE_DELETED: "Deleted a scheduled report",
  REPORT_SENT: "Sent a scheduled report",
  REPORT_SEND_FAILED: "A scheduled report was not sent",
  USER_EMAIL_CHANGED: "Changed an account's email",
  COMPANY_UPDATED: "Changed a company",
  COMPANY_EXPIRED: "End date passed: company suspended",
  COMPANY_RENEWED: "End date extended: company reactivated",
  PROVISION_COMPANY: "Created a company",
  SUSPEND_COMPANY: "Suspended a company",
  SUPER_ADMIN_PASSWORD_CHANGED: "Super Admin changed their password",
  COMPANY_ADMIN_PASSWORD_RESET: "Super Admin reset a company admin's password",
  REACTIVATE_COMPANY: "Reactivated a company",
  SALARY_ADDED: "Added a salary",
  SALARY_REMOVED: "Removed a salary",
  PAYMENT_DETAILS_SAVED: "Saved payment details",
  PAYROLL_CURRENCY_CHANGED: "Changed the payroll currency",
  FORMULA_ADDED: "Added a salary formula",
  FORMULA_CHANGED: "Changed a salary formula",
  FORMULA_REMOVED: "Removed a salary formula",
  PAYROLL_STRUCTURE_SAVED: "Set salary formulas for employees",
  PAYROLL_CALCULATED: "Calculated a month's payroll",
  PAYROLL_FINALISED: "Finalised a month's payroll",
  PAYROLL_REOPENED: "Reopened a month's payroll",
  PAYROLL_DRAFT_REMOVED: "Removed a draft payroll",
};

function humanize(code: string) {
  const text = code.toLowerCase().replace(/_/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function actionLabel(action: string) {
  return ACTION_LABELS[action] ?? humanize(action);
}

export function categoryOf(log: Pick<AuditLogItem, "action" | "entity">): AuditCategory {
  const a = log.action;
  if (a.includes("LOGIN")) return "SIGNIN";
  if (a.includes("ROLE")) return "ROLES";
  if (log.entity === "devices" || a.includes("DEVICE")) return "DEVICES";
  if (["rule_sets", "holidays", "shifts", "time_tables", "break_policies", "shift_assignments"].includes(log.entity) || /^(RULE_SET|SHIFT|TIMETABLE|BREAK|ASSIGNMENT)/.test(a)) {
    return "SCHEDULE";
  }
  if (["requests", "daily_attendances", "punches"].includes(log.entity) || /^(ATTENDANCE|WEB_PUNCH|AUTO_APPROVED|APPROVED|REJECTED|REVOKED)/.test(a)) {
    return "ATTENDANCE";
  }
  if (["users", "employees"].includes(log.entity) || a.startsWith("USER") || a.startsWith("EMPLOYEE")) return "PEOPLE";
  return "OTHER";
}

/** Plain name of what the event touched, when the record kept one. */
export function targetName(log: Pick<AuditLogItem, "details">): string | null {
  const d = log.details ?? {};
  for (const key of ["name", "username", "employeeName", "title"]) {
    const v = d[key];
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  return null;
}

export function isChange(action: string) {
  return !action.includes("LOGIN");
}

const FIELD_LABELS: Record<string, string> = {
  employeeCode: "Employee code",
  devicePin: "Device ID",
  username: "Account",
  previousEmail: "Previous email",
  role: "Role",
  name: "Name",
  startDate: "From",
  endDate: "To",
  aiAssistant: "AI assistant",
};

export function detailRows(details: AuditLogItem["details"]): { label: string; value: string }[] {
  return Object.entries(details ?? {})
    .filter(([, v]) => v !== null && v !== undefined && v !== "")
    .map(([k, v]) => ({
      label: FIELD_LABELS[k] ?? humanize(k.replace(/([A-Z])/g, "_$1")),
      value: typeof v === "object" ? JSON.stringify(v) : String(v),
    }));
}

export const ROLE_LABELS: Record<string, string> = {
  COMPANY_ADMIN: "Company admin",
  BRANCH_ADMIN: "Branch admin",
  HR_ADMIN: "HR admin",
  MANAGER: "Manager",
  EMPLOYEE: "Employee",
};
