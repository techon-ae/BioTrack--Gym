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
  BarChart3,
} from "lucide-react";
import { Button, StatCard, EmptyState, Avatar } from "@biometric/ui";
import type { DeviceItem } from "../../devices/services/devices.service";
import { getConnectionStatus } from "../../devices/components/DevicesView";
import type { CanFn } from "../../auth/lib/permissions";
import { KpiTile, StatusDonut } from "./DashboardCharts";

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
  can,
  onNavigate,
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
  const attended = stats.present;
  const notIn = Math.max(0, total - attended);
  const quickLinks = [
    { tab: "punches", label: "Punches", icon: Fingerprint, color: "text-amber-600", module: "punches" },
    { tab: "reports", label: "Reports", icon: BarChart3, color: "text-rose-600", module: "reports" },
    { tab: "devices", label: "Devices", icon: Cpu, color: "text-violet-600", module: "devices" },
  ].filter((l) => !can || can(l.module as never, "read"));
  const opens = (module: "employees" | "punches", to: string) => (can?.(module, "read") ? () => onNavigate?.(to) : undefined);

  return (
    <div className="space-y-6">
      {/* Greeting */}
      <div>
        <h2 className="text-xl font-semibold text-slate-900">
          {greeting()}
          {userName ? `, ${userName}` : ""}
        </h2>
        <p className="text-sm text-slate-500 mt-0.5">
          Here is today's activity for <span className="font-medium text-slate-700">{stats.branchLabel}</span>.
        </p>
      </div>

      {/* Totals */}
      <div className={`grid grid-cols-1 gap-4 sm:grid-cols-2 ${canViewDevices ? "xl:grid-cols-3" : ""}`}>
        <KpiTile label="Total employees" value={total} hint="Registered workforce" icon={Users} tone="bg-emerald-50" iconTone="text-emerald-600" onClick={opens("employees", "employees")} />
        <KpiTile
          label="Checked in today"
          value={attended}
          hint={total > 0 ? `${Math.round((attended / total) * 100)}% of total, ${notIn} not in yet` : "No employees yet"}
          icon={UserCheck}
          tone="bg-sky-100"
          iconTone="text-sky-600"
          onClick={opens("punches", "punches")}
        />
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

      {/* Quick access and today's status side by side. */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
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
              { label: "Checked in", value: attended, color: "#22c55e" },
              { label: "Not in yet", value: notIn, color: "#f59e0b" },
            ]}
          />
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

    </div>
  );
};
