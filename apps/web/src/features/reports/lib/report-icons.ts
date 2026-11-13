import type React from "react";
import {
  AlarmClock,
  ArrowLeftRight,
  Building2,
  CalendarCheck,
  CalendarDays,
  CalendarRange,
  ClipboardList,
  Fingerprint,
  Grid3x3,
  Hourglass,
  Link2,
  LogIn,
  LogOut,
  PieChart,
  Plane,
  Receipt,
  Timer,
  User,
  UserX,
  Users,
} from "@biometric/ui";
import type { ReportGroup, ReportKind } from "@biometric/shared";

export type ReportIcon = React.ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }>;

/** One icon and one tint per group, so the five groups are told apart at a glance. */
export const GROUP_STYLE: Record<ReportGroup, { icon: ReportIcon; tint: string }> = {
  transactional: { icon: Fingerprint, tint: "bg-violet-50 text-violet-600" },
  daily: { icon: CalendarCheck, tint: "bg-blue-50 text-blue-600" },
  weekly: { icon: CalendarDays, tint: "bg-emerald-50 text-emerald-600" },
  monthly: { icon: CalendarRange, tint: "bg-amber-50 text-amber-600" },
  summary: { icon: PieChart, tint: "bg-rose-50 text-rose-600" },
};

/** An icon for every report, picked for what it shows. */
export const REPORT_ICON: Record<ReportKind, ReportIcon> = {
  transaction: Receipt,
  time_card: ClipboardList,
  first_last: ArrowLeftRight,
  first_in_last_out: LogIn,
  daily_time_card: ClipboardList,
  daily_worked_hours: Timer,
  daily_overtime: Hourglass,
  daily_leave: Plane,
  daily_late_in: AlarmClock,
  daily_early_out: LogOut,
  daily_absent: UserX,
  daily_paired_punch: Link2,
  weekly_worked_hours: Timer,
  weekly_overtime: Hourglass,
  monthly_status: Grid3x3,
  monthly_check_in_out: ArrowLeftRight,
  monthly_worked_hours: Timer,
  monthly_overtime: Hourglass,
  monthly_absences: UserX,
  summary_employee: User,
  summary_department: Building2,
  summary_group: Users,
  summary_leave_balance: Plane,
};
