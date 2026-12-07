import type { ModuleKey } from "@biometric/shared";

export interface SearchPage {
  /** Address to open. */
  to: string;
  title: string;
  /** Other words people may type for it. */
  keywords: string;
  /** Needs read on one of these. Empty: open to everyone with the search box. */
  modules: ModuleKey[];
  companyAdminOnly?: boolean;
}

/** Every page the top-bar search can open. */
export const SEARCH_PAGES: SearchPage[] = [
  { to: "dashboard", title: "Dashboard", keywords: "home overview today", modules: [] },
  { to: "workbench", title: "Workbench", keywords: "setup guide steps start", modules: [] },
  { to: "punches", title: "Punches", keywords: "clock log in out transactions", modules: ["punches"] },
  { to: "daily", title: "Daily Attendance", keywords: "present absent late today", modules: ["daily_attendance"] },
  { to: "reports", title: "Reports", keywords: "export excel csv pdf payroll overtime time card", modules: ["reports"] },
  { to: "payroll", title: "Payroll", keywords: "salary pay wages payslip loan advance reimbursement salary report", modules: ["payroll"] },
  { to: "leave", title: "Employee Leave", keywords: "holiday request sick annual balance allowance leave type", modules: ["leave_requests"] },
  { to: "manual-logs", title: "Manual Log", keywords: "missed punch correction", modules: ["manual_logs"] },
  { to: "overtime", title: "Overtime requests", keywords: "ot extra hours", modules: ["overtime_requests"] },
  { to: "training", title: "Training", keywords: "course requests", modules: ["training_requests"] },
  { to: "shift-change", title: "Shift change requests", keywords: "swap roster temporary", modules: ["shift_change_requests"] },
  { to: "employees", title: "Employees", keywords: "staff people workforce register user id", modules: ["employees"] },
  { to: "groups", title: "Employee Groups", keywords: "team", modules: ["employee_groups"] },
  { to: "devices", title: "Devices", keywords: "machine terminal zkteco timmy biometric", modules: ["devices"] },
  { to: "branches", title: "Branches", keywords: "office site location", modules: ["branches"] },
  { to: "departments", title: "Departments", keywords: "team section", modules: ["departments"] },
  { to: "designations", title: "Designations", keywords: "job title position", modules: ["designations"] },
  { to: "shifts/breaks", title: "Break time", keywords: "lunch shift", modules: ["break_policies"] },
  { to: "shifts/timetable", title: "Timetable", keywords: "hours start end shift flexible", modules: ["timetables"] },
  { to: "shifts/shifts", title: "Shifts", keywords: "roster pattern", modules: ["shifts"] },
  { to: "shifts/assign", title: "Assign shift", keywords: "schedule roster import excel", modules: ["shift_assignments"] },
  { to: "shifts/calendar", title: "Shift calendar", keywords: "preview schedule", modules: ["shift_assignments"] },
  { to: "rules", title: "Rules", keywords: "weekend overtime late early grace policy", modules: ["policy_rules"] },
  { to: "holidays", title: "Holidays", keywords: "public holiday calendar", modules: ["policy_rules"] },
  { to: "alerts", title: "Alerts", keywords: "email warning late absence", modules: ["policy_rules"] },
  { to: "users", title: "Accounts", keywords: "login password user access settings", modules: ["users"] },
  { to: "audit", title: "Activity log", keywords: "audit history", modules: ["audit_logs"] },
  { to: "company", title: "Company profile", keywords: "name address logo phone email website", modules: [], companyAdminOnly: true },
  { to: "profile", title: "My profile", keywords: "change password two-step sign-in account security", modules: [] },
  { to: "display", title: "Display settings", keywords: "time format 12 24 hour", modules: [] },
];

/** Pages whose list is narrowed by the page search, so "Filter this page" is offered there. */
export const FILTERABLE_PAGES = new Set(["employees", "branches", "departments", "designations", "groups", "devices", "users", "daily", "reports"]);

/** Pages matching every word typed, title matches first. */
export function matchPages(pages: readonly SearchPage[], query: string, limit = 5): SearchPage[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const hit = (text: string) => words.every((w) => text.toLowerCase().includes(w));
  const inTitle = pages.filter((p) => hit(p.title));
  const inWords = pages.filter((p) => !inTitle.includes(p) && hit(`${p.title} ${p.keywords}`));
  return [...inTitle, ...inWords].slice(0, limit);
}
