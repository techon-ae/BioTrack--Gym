import { useNow } from "@/lib/useNow";
import React from "react";
import {
  Users,
  UserCheck,
  Activity,
  Cpu,
  ScanFace,
  Fingerprint,
  CreditCard,
  KeyRound,
  ArrowRight,
  ArrowDownLeft,
  ArrowUpRight,
  Inbox,
  Clock,
  Plane,
  CalendarDays,
  BarChart3,
  FileText,
  CalendarCheck,
} from "lucide-react";
import { Button, StatCard, EmptyState, Avatar } from "@biometric/ui";
import type { DeviceItem } from "../../devices/services/devices.service";
import { getConnectionStatus } from "../../devices/components/DevicesView";
import type { CanFn } from "../../auth/lib/permissions";
import { useDashboardOverview } from "../hooks/useDashboardOverview";
import { DepartmentBars, KpiTile, StatusDonut, TrendChart } from "./DashboardCharts";

export interface LivePunchItem {
  id: string;
  employeeName: string;
  employeeCode: string;
  department: string;
  branchName: string;
  device: string;
  mode: "FINGERPRINT" | "FACE" | "CARD" | "PASSWORD" | "OTHER";
  /** IN / OUT when the terminal says which; PUNCH when it does not (many terminals never do). */
  type: "IN" | "OUT" | "PUNCH";
  time: string;
}

interface OverviewViewProps {
  stats: {
    totalEmployees: number;
    /** Different people who have punched today (not the same as present: they may have left early). */
    present: number;
    /** Today's results by the attendance rules; null when the person may not read attendance. */
    attendance: {
      present: number;
      halfDay: number;
      incomplete: number;
      absent: number;
      leave: number;
      lateDays: number;
    } | null;
    punchCount: number;
    branchLabel: string;
  };
  userName?: string;
  devices: DeviceItem[];
  punches: LivePunchItem[];
  onViewAllPunches: () => void;
  onViewDevices: () => void;
  canViewDevices?: boolean;
  /** Shows the "View all" link to the punch log. */
  canViewPunches?: boolean;
  /** The header branch, to narrow the charts. */
  branchId?: string | null;
  can?: CanFn;
  /** Opens a page by its tab id (quick access). */
  onNavigate?: (tab: string) => void;
}


const MODE_META = {
  FACE: { icon: ScanFace, label: "Face" },
  FINGERPRINT: { icon: Fingerprint, label: "Fingerprint" },
  CARD: { icon: CreditCard, label: "Card" },
  PASSWORD: { icon: KeyRound, label: "Password" },
  OTHER: { icon: Fingerprint, label: "Other" },
} as const;

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

const Card: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({ className = "", ...rest }) => (
  <div className={`rounded-3xl ${className}`} {...rest} />
);

export const OverviewView: React.FC<OverviewViewProps> = ({
  stats,
  userName,
  devices,
  punches,
  onViewAllPunches,
  onViewDevices,
  canViewDevices = true,
  canViewPunches = true,
  branchId = null,
  can,
  onNavigate,
}) => {
  useNow(10_000);
  const overview = useDashboardOverview(Boolean(stats.attendance), branchId);
  const onlineDevices = devices.filter(
    (d) => getConnectionStatus(d.lastSeenAt, d.liveOnline).label === "Online"
  ).length;
  const offlineDevices = devices.filter(
    (d) => getConnectionStatus(d.lastSeenAt, d.liveOnline).label === "Offline"
  ).length;
  const neverConnected = devices.length - onlineDevices - offlineDevices;

  const total = stats.totalEmployees;
  const att = stats.attendance;
  // People who have a punch today and are being counted (present, half day, or waiting for a check-out).
  const attended = att ? att.present + att.halfDay + att.incomplete : stats.present;
  const today = overview.data?.days[overview.data.days.length - 1];
  const notIn = today ? today.notIn + today.absent : Math.max(0, total - attended - (att?.leave ?? 0));
  const quickLinks = [
    { tab: "daily", label: "Daily attendance", icon: CalendarCheck, color: "text-emerald-600", module: "daily_attendance" },
    { tab: "punches", label: "Punches", icon: Fingerprint, color: "text-amber-600", module: "punches" },
    { tab: "shifts", label: "Shifts", icon: CalendarDays, color: "text-sky-600", module: "shifts" },
    { tab: "reports", label: "Reports", icon: BarChart3, color: "text-rose-600", module: "reports" },
    { tab: "devices", label: "Devices", icon: Cpu, color: "text-violet-600", module: "devices" },
    { tab: "requests", label: "Approvals", icon: FileText, color: "text-teal-600", module: "leave_requests" },
  ].filter((l) => !can || can(l.module as never, "read"));
  const presentPct = total > 0 ? Math.min(100, Math.round((stats.present / total) * 100)) : 0;
  // By the attendance rules when we have them; otherwise just who has punched.
  const segments = stats.attendance
    ? [
        { label: "Present", count: stats.attendance.present, color: "bg-emerald-500", hint: "Worked the day" },
        { label: "Half day", count: stats.attendance.halfDay, color: "bg-amber-400", hint: "Came late or left early past the half-day limit" },
        { label: "At work, no check-out", count: stats.attendance.incomplete, color: "bg-sky-400", hint: "Punched in but no check-out yet" },
        { label: "Leave", count: stats.attendance.leave, color: "bg-violet-400", hint: "Approved leave" },
        { label: "Absent", count: stats.attendance.absent, color: "bg-rose-500", hint: "Did not work the day" },
      ].filter((seg) => seg.count > 0 || seg.label === "Present")
    : [{ label: "Checked in", count: stats.present, color: "bg-emerald-500", hint: "Has punched today" }];
  // A total opens the list behind it: Daily Attendance for today, narrowed to what the card counts.
  const opens = (module: "employees" | "daily_attendance", to: string) => (can?.(module, "read") ? () => onNavigate?.(to) : undefined);
  const openDay = (query: string) => opens("daily_attendance", `daily?view=today${query}`);
  // "Present" counts three statuses; filter by one only when it is the only one with people in it.
  const presentStatuses = att
    ? ([["PRESENT", att.present], ["HALF_DAY", att.halfDay], ["INCOMPLETE", att.incomplete]] as const).filter(([, n]) => n > 0)
    : [];
  const presentQuery = presentStatuses.length === 1 ? `&status=${presentStatuses[0][0]}` : presentStatuses.length === 0 ? "&status=PRESENT" : "";

  return (
    <div className="space-y-6">
      {/* Greeting */}
      <div>
        <h2 className="text-xl font-semibold text-slate-900">
          {greeting()}
          {userName ? `, ${userName}` : ""}
        </h2>
        <p className="text-sm text-slate-500 mt-0.5">
          Here is today's attendance for <span className="font-medium text-slate-700">{stats.branchLabel}</span>.
        </p>
      </div>

      {/* Totals */}
      <div className={`grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 ${canViewDevices ? "2xl:grid-cols-5" : "2xl:grid-cols-4"}`}>
        <KpiTile label="Total employees" value={total} hint="Registered workforce" icon={Users} tone="bg-emerald-50" iconTone="text-emerald-600" onClick={opens("employees", "employees")} />
        <KpiTile
          label={stats.attendance ? "Present today" : "Checked in today"}
          value={attended}
          hint={total > 0 ? `${Math.round((attended / total) * 100)}% of total, ${notIn} not in yet` : "No employees yet"}
          icon={UserCheck}
          tone="bg-sky-100"
          iconTone="text-sky-600"
          onClick={openDay(presentQuery)}
        />
        <KpiTile label="Late arrivals" value={stats.attendance?.lateDays ?? 0} hint="Came after on-time" icon={Clock} tone="bg-rose-50" iconTone="text-rose-600" onClick={openDay("&late=1")} />
        <KpiTile label="On leave" value={stats.attendance?.leave ?? 0} hint="Approved leave today" icon={Plane} tone="bg-violet-100" iconTone="text-violet-600" onClick={openDay("&status=LEAVE")} />
        {canViewDevices && (
          <KpiTile
            label="Devices online"
            value={`${onlineDevices} of ${devices.length}`}
            hint={
              devices.length === 0
                ? "No devices registered"
                : [offlineDevices > 0 && `${offlineDevices} offline`, neverConnected > 0 && `${neverConnected} never seen`].filter(Boolean).join(", ") || "All connected"
            }
            icon={Cpu}
            tone={offlineDevices > 0 ? "bg-rose-50" : "bg-emerald-50"}
            iconTone={offlineDevices > 0 ? "text-rose-600" : "text-emerald-600"}
            onClick={onViewDevices}
          />
        )}
      </div>

      {/* Trend (half the row), quick access and today's status side by side on wide screens. */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4">
        <Card className={`border border-white bg-white p-5 shadow-card md:col-span-2 ${quickLinks.length > 0 ? "" : "xl:col-span-3"}`}>
          <h3 className="mb-3 text-sm font-semibold text-ink">Attendance overview</h3>
          {stats.attendance ? (
            overview.data ? <TrendChart days={overview.data.days} /> : <p className="py-10 text-center text-sm text-ink-2">Loading...</p>
          ) : (
            <p className="py-10 text-center text-sm text-ink-2">Attendance totals are shown to people who can read attendance.</p>
          )}
        </Card>

        {quickLinks.length > 0 && (
          <Card className="border border-white bg-white p-5 shadow-card">
            <h3 className="mb-3 text-sm font-semibold text-ink">Quick access</h3>
            <div className="grid grid-cols-2 gap-3">
              {quickLinks.map((l) => (
                <button
                  key={l.tab}
                  type="button"
                  onClick={() => onNavigate?.(l.tab)}
                  className="flex flex-col items-center gap-1.5 rounded-2xl bg-slate-50 px-3 py-3 text-xs font-medium text-ink transition-all hover:-translate-y-0.5 hover:bg-white hover:shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  <l.icon className={`h-6 w-6 ${l.color}`} />
                  {l.label}
                </button>
              ))}
            </div>
          </Card>
        )}
        <Card className="border border-white bg-white p-5 shadow-card">
          <h3 className="mb-3 text-sm font-semibold text-ink">Today's status</h3>
          <StatusDonut
            centerLabel="people"
            slices={[
              { label: "Present", value: attended, color: "#22c55e" },
              { label: "Not in yet", value: notIn, color: "#f59e0b" },
              { label: "On leave", value: stats.attendance?.leave ?? 0, color: "#8b5cf6" },
            ]}
          />
          {stats.attendance && stats.attendance.lateDays > 0 && (
            <p className="mt-3 text-center text-xs text-ink-2">{stats.attendance.lateDays} of the present people arrived late.</p>
          )}
        </Card>
      </div>

      <div>
        {/* Live activity */}
        <Card className="overflow-hidden border border-white bg-white shadow-card">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
              </span>
              <h3 className="font-semibold text-slate-900 text-sm">Live activity</h3>
            </div>
            {canViewPunches && (
              <Button
                variant="ghost"
                size="sm"
                onClick={onViewAllPunches}
                className="text-xs text-blue-600 hover:text-blue-700 flex items-center gap-1"
              >
                View all <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>

          {punches.length === 0 ? (
            <EmptyState
              icon={Fingerprint}
              title="No punches yet today"
              description="Punches appear here as soon as employees clock in on a device."
              className="py-14"
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {punches.slice(0, 6).map((punch) => {
                const mode = MODE_META[punch.mode];
                const ModeIcon = mode.icon;
                const isIn = punch.type === "IN";
                const isOut = punch.type === "OUT";
                return (
                  <li
                    key={punch.id}
                    className="px-5 py-3 flex items-center gap-3 hover:bg-slate-50/70 transition-colors"
                  >
                    <Avatar name={punch.employeeName} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {punch.employeeName}
                        <span className="ml-2 text-xs font-normal text-slate-400">
                          {punch.employeeCode}
                        </span>
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {punch.department} · {punch.branchName}
                      </p>
                    </div>
                    <span
                      className="hidden sm:flex items-center gap-1 text-xs text-slate-500 shrink-0"
                      title={mode.label}
                    >
                      <ModeIcon className="w-4 h-4 text-slate-400" />
                      {mode.label}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full shrink-0 ${
                        isIn
                          ? "bg-emerald-50 text-emerald-700"
                          : isOut
                            ? "bg-amber-50 text-amber-700"
                            : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {isIn && <ArrowDownLeft className="w-3 h-3" />}
                      {isOut && <ArrowUpRight className="w-3 h-3" />}
                      {isIn ? "In" : isOut ? "Out" : "Punch"}
                    </span>
                    <span className="text-xs text-slate-500 tabular-nums w-20 text-right shrink-0">
                      {punch.time}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

      </div>

      <Card className="border border-white bg-white p-5 shadow-card">
        <h3 className="mb-4 text-sm font-semibold text-ink">Department attendance today</h3>
        {stats.attendance ? (
          <DepartmentBars rows={overview.data?.departments ?? []} />
        ) : (
          <p className="py-6 text-center text-sm text-ink-2">Shown to people who can read attendance.</p>
        )}
      </Card>
    </div>
  );
};
