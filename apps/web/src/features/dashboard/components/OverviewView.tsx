import { useNow } from "@/lib/useNow";
import React from "react";
import {
  Users,
  UserCheck,
  Activity,
  Cpu,
  Building2,
  Users2,
  Tag,
  ScanFace,
  Fingerprint,
  CreditCard,
  KeyRound,
  ArrowRight,
  ArrowDownLeft,
  ArrowUpRight,
  Plus,
  Inbox,
} from "lucide-react";
import { Button, StatCard, EmptyState, Avatar } from "@biometric/ui";
import type { DeviceItem } from "../../devices/services/devices.service";
import { getConnectionStatus } from "../../devices/components/DevicesView";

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
  onOpenCreateBranch: () => void;
  onOpenCreateDept: () => void;
  onOpenCreateDesig: () => void;
  onViewAllPunches: () => void;
  onViewDevices: () => void;
  canViewDevices?: boolean;
  /** Shows the "View all" link to the punch log. */
  canViewPunches?: boolean;
  canCreateBranch?: boolean;
  canCreateDept?: boolean;
  canCreateDesig?: boolean;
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
  onOpenCreateBranch,
  onOpenCreateDept,
  onOpenCreateDesig,
  onViewAllPunches,
  onViewDevices,
  canViewDevices = true,
  canViewPunches = true,
  canCreateBranch = true,
  canCreateDept = true,
  canCreateDesig = true,
}) => {
  useNow(10_000);
  const onlineDevices = devices.filter(
    (d) => getConnectionStatus(d.lastSeenAt, d.liveOnline).label === "Online"
  ).length;
  const offlineDevices = devices.filter(
    (d) => getConnectionStatus(d.lastSeenAt, d.liveOnline).label === "Offline"
  ).length;
  const neverConnected = devices.length - onlineDevices - offlineDevices;

  const total = stats.totalEmployees;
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
  const quickActions = [
    { label: "New branch", icon: Building2, onClick: onOpenCreateBranch, allowed: canCreateBranch },
    { label: "New department", icon: Users2, onClick: onOpenCreateDept, allowed: canCreateDept },
    { label: "New designation", icon: Tag, onClick: onOpenCreateDesig, allowed: canCreateDesig },
  ].filter((action) => action.allowed);
  const hasSidePanel = canViewDevices || quickActions.length > 0;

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

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Employees"
          value={stats.totalEmployees}
          hint="Registered workforce"
          icon={Users}
          featured
          tone="bg-primary-soft text-primary"
        />
        <StatCard
          label={stats.attendance ? "Present today" : "Checked in today"}
          value={stats.attendance ? stats.attendance.present : stats.present}
          hint={
            total === 0
              ? "No employees yet"
              : stats.attendance
                ? `${stats.present} punched in${stats.attendance.lateDays > 0 ? `, ${stats.attendance.lateDays} late` : ""}`
                : `${presentPct}% of workforce`
          }
          icon={UserCheck}
          tone="bg-primary-soft text-primary"
        />
        <StatCard
          label="Punches today"
          value={stats.punchCount}
          hint="Clock-ins and clock-outs"
          icon={Activity}
          tone="bg-violet-soft text-primary"
        />
        {canViewDevices ? (
          <StatCard
            label="Devices online"
            value={
              devices.length > 0 ? (
                <>
                  {onlineDevices}
                  <span className="text-lg text-slate-400 font-normal"> / {devices.length}</span>
                </>
              ) : (
                "0"
              )
            }
            hint={devices.length > 0 ? "Seen in the last 5 minutes" : "No devices registered"}
            icon={Cpu}
            tone="bg-sky-soft text-primary"
          />
        ) : (
          <StatCard
            label="Not yet in"
            value={Math.max(0, total - (stats.attendance?.present ?? stats.present))}
            hint={stats.attendance ? "Not present yet" : "No punch recorded yet"}
            icon={Inbox}
            tone="bg-sky-soft text-primary"
          />
        )}
      </div>

      {/* Attendance progress */}
      <Card className="p-5 bg-white border border-white shadow-card">
        <div className="flex items-center justify-between text-sm">
          <span className="font-medium text-ink">Attendance progress</span>
          <span className="text-ink-2 tabular-nums">
            {stats.attendance ? `${stats.attendance.present} present of ${total}` : `${stats.present} of ${total} checked in`}
          </span>
        </div>
        <div
          className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-slate-100"
          role="progressbar"
          aria-valuenow={segments[0]?.count ?? 0}
          aria-valuemin={0}
          aria-valuemax={total}
        >
          {segments.map((seg) => (
            <div key={seg.label} className={`h-full transition-all duration-500 ${seg.color}`} style={{ width: `${total > 0 ? (seg.count / total) * 100 : 0}%` }} />
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-ink-2">
          {segments.map((seg) => (
            <span key={seg.label} className="flex items-center gap-1.5" title={seg.hint}>
              <span className={`h-2 w-2 rounded-full ${seg.color}`} /> {seg.label} ({seg.count})
            </span>
          ))}
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-slate-200" /> Not yet in ({Math.max(0, total - segments.reduce((n, seg) => n + seg.count, 0))})
          </span>
        </div>
      </Card>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        {/* Live activity */}
        <Card
          className={`${
            hasSidePanel ? "xl:col-span-2" : "xl:col-span-3"
          } bg-white border border-white shadow-card  overflow-hidden`}
        >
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

        {hasSidePanel && (
          <div className="space-y-6">
            {canViewDevices && (
              <Card className="bg-white border border-white shadow-card  overflow-hidden">
                <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
                  <h3 className="font-semibold text-slate-900 text-sm">Device health</h3>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={onViewDevices}
                    className="text-xs text-blue-600 hover:text-blue-700 flex items-center gap-1"
                  >
                    Manage <ArrowRight className="w-3.5 h-3.5" />
                  </Button>
                </div>
                {devices.length === 0 ? (
                  <div className="px-5 py-8 text-center">
                    <Cpu className="w-5 h-5 text-slate-300 mx-auto" />
                    <p className="mt-2 text-sm text-slate-500">No devices registered</p>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-3 divide-x divide-slate-100 text-center py-3">
                      <div>
                        <p className="text-lg font-semibold text-emerald-600 tabular-nums">
                          {onlineDevices}
                        </p>
                        <p className="text-[11px] text-slate-400">Online</p>
                      </div>
                      <div>
                        <p className="text-lg font-semibold text-rose-600 tabular-nums">
                          {offlineDevices}
                        </p>
                        <p className="text-[11px] text-slate-400">Offline</p>
                      </div>
                      <div>
                        <p className="text-lg font-semibold text-slate-500 tabular-nums">
                          {neverConnected}
                        </p>
                        <p className="text-[11px] text-slate-400">Never seen</p>
                      </div>
                    </div>
                    <ul className="divide-y divide-slate-100 border-t border-slate-100">
                      {devices.slice(0, 4).map((d) => {
                        const s = getConnectionStatus(d.lastSeenAt, d.liveOnline);
                        return (
                          <li key={d.id} className="px-5 py-2.5 flex items-center gap-3">
                            <span className={`w-2 h-2 rounded-full shrink-0 ${s.dot}`} />
                            <div className="min-w-0 flex-1">
                              <p className="text-sm text-slate-800 truncate">{d.name}</p>
                              <p className="text-[11px] text-slate-400 truncate">{d.branchName}</p>
                            </div>
                            <span className="text-xs text-slate-500 shrink-0">{s.label}</span>
                          </li>
                        );
                      })}
                    </ul>
                  </>
                )}
              </Card>
            )}

            {quickActions.length > 0 && (
              <Card className="bg-white border border-white shadow-card  p-5">
                <h3 className="font-semibold text-slate-900 text-sm mb-3">Quick setup</h3>
                <div className="space-y-1.5">
                  {quickActions.map(({ label, icon: Icon, onClick }) => (
                    <button
                      key={label}
                      onClick={onClick}
                      className="w-full flex items-center gap-3 px-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-colors text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
                    >
                      <Icon className="w-4 h-4 text-slate-400" />
                      <span className="flex-1">{label}</span>
                      <Plus className="w-4 h-4 text-slate-300" />
                    </button>
                  ))}
                </div>
              </Card>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
