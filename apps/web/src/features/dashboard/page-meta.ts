import {
  CalendarDays,
  CalendarX2,
  Bell,
  BarChart3,
  Binary,
  Building2,
  CalendarCheck,
  Clock,
  Cpu,
  FolderKanban,
  History,
  LayoutDashboard,
  Settings,
  ShieldCheck,
  Sliders,
  Tag,
  Timer,
  Users,
  Users2,
  UserCog,
  Wallet,
  Zap,
  FileText,
  Workflow,
  type LucideIcon,
} from "lucide-react";

export interface PageMeta {
  /** Group the page sits in (the middle crumb of the breadcrumb). */
  section: string;
  /** Icon of the page-header tile. */
  icon: LucideIcon;
}

/** Where each page lives and which icon it wears. The sidebar uses the same sections. */
export const PAGE_META: Record<string, PageMeta> = {
  dashboard: { section: "Overview", icon: LayoutDashboard },
  workbench: { section: "Attendance", icon: Workflow },
  punches: { section: "Overview", icon: Zap },
  branches: { section: "Organization", icon: Building2 },
  departments: { section: "Organization", icon: Users2 },
  designations: { section: "Organization", icon: Tag },
  employees: { section: "Workforce", icon: Users },
  groups: { section: "Workforce", icon: FolderKanban },
  pins: { section: "Workforce", icon: Binary },
  devices: { section: "Devices", icon: Cpu },
  shifts: { section: "Schedules and rules", icon: Clock },
  daily: { section: "Attendance", icon: CalendarCheck },
  "my-attendance": { section: "Attendance", icon: CalendarCheck },
  leave: { section: "Approvals", icon: CalendarX2 },
  holidays: { section: "Schedules and rules", icon: CalendarDays },
  rules: { section: "Schedules and rules", icon: Sliders },
  alerts: { section: "Schedules and rules", icon: Bell },
  reports: { section: "Reports", icon: BarChart3 },
  payroll: { section: "Payroll", icon: Wallet },
  "my-payslips": { section: "Payroll", icon: Wallet },
  requests: { section: "Approvals", icon: FileText },
  "manual-logs": { section: "Approvals", icon: FileText },
  overtime: { section: "Approvals", icon: Timer },
  training: { section: "Approvals", icon: FileText },
  "shift-change": { section: "Approvals", icon: Clock },
  "my-requests": { section: "Approvals", icon: Timer },
  settings: { section: "Settings", icon: Settings },
  users: { section: "Settings", icon: UserCog },
  permissions: { section: "Settings", icon: ShieldCheck },
  audit: { section: "Settings", icon: History },
  display: { section: "Settings", icon: Clock },
  company: { section: "Settings", icon: Building2 },
  profile: { section: "Account", icon: UserCog },
};

export const FALLBACK_META: PageMeta = { section: "Overview", icon: LayoutDashboard };
