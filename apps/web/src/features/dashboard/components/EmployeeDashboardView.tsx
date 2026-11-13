import React from "react";
import {
  AlertTriangle,
  ArrowRight,
  Avatar,
  Button,
  CalendarCheck,
  CalendarDays,
  Card,
  Clock,
  EmptyState,
  FileText,
  Fingerprint,
  Skeleton,
  StatCard,
  Timer,
  UserX,
  cn,
} from "@biometric/ui";
import type { AuthUser, DayCheck, PunchState } from "@biometric/shared";
import { StatusBadge, minutesText } from "../../attendance/components/parts";
import { PUNCH_STATE_LABEL } from "../../requests/lib/format";
import type { PunchItem } from "../../punches/services/punches.service";
import { useEmployeeHome } from "../hooks/useEmployeeHome";
import { ClockCard } from "../../punches/components/ClockCard";

interface EmployeeDashboardViewProps {
  user: AuthUser | null;
  onNavigateTab: (tab: string) => void;
}

/** "09:02" in the branch time zone (the browser's when it is not known yet). */
const timeIn = (iso: string | null, timeZone?: string) =>
  iso ? new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone }) : "-";

const longDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

/**
 * The employee's home page: who they are, today's shift and result, this month in numbers, the
 * latest punches, and shortcuts to their own pages. Everything comes from their own records.
 */
export const EmployeeDashboardView: React.FC<EmployeeDashboardViewProps> = ({ user, onNavigateTab }) => {
  const home = useEmployeeHome(Boolean(user?.employeeId));
  const name = user?.name || user?.username || "Employee";
  const code = home.day?.employee.code ?? user?.employeeCode ?? null;

  if (!user?.employeeId) {
    return (
      <Card className="p-6">
        <EmptyState
          icon={UserX}
          title="Your login is not linked to an employee record"
          description="Ask HR to link your account, then your shifts, punches and attendance appear here."
        />
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-4">
          <Avatar name={name} size="lg" tone="blue" />
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold text-slate-900">Hello, {name}</h2>
            <p className="mt-0.5 flex flex-wrap gap-x-3 text-sm text-slate-500">
              {code && <span className="font-medium text-slate-700">{code}</span>}
              {user.branchName && <span>{user.branchName}</span>}
              <span>{longDate(home.today)}</span>
            </p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={() => onNavigateTab("daily")} className="gap-1.5 self-start sm:self-auto">
          My attendance
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </Card>

      <ClockCard />

      {home.error && (
        <p role="alert" className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <AlertTriangle className="h-4 w-4" aria-hidden="true" />
          Some of your information could not be loaded. Check your connection and refresh.
        </p>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <TodayCard day={home.day} loading={home.isLoading} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-2">
          <MonthStats month={home.month} loading={home.isLoading} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <RecentPunches
          punches={home.punches}
          loading={home.isLoading}
          timeZone={home.day?.timeZone}
          onSeeAll={() => onNavigateTab("punches")}
        />
        <Shortcuts onNavigateTab={onNavigateTab} />
      </div>
    </div>
  );
};

const TodayCard: React.FC<{ day: DayCheck | null; loading: boolean }> = ({ day, loading }) => {
  const saved = day?.stored ?? null;
  const tz = day?.timeZone;
  return (
    <Card className="p-5">
      <h3 className="text-sm font-semibold text-slate-900">Today</h3>
      {loading ? (
        <Skeleton className="mt-4 h-24 w-full" />
      ) : (
        <>
          <p className="mt-1 text-sm text-slate-500">
            {day?.shift ? (
              <>
                {day.shift.name}, {day.shift.startTime} to {day.shift.endTime}
                {day.shift.crossesMidnight ? " (ends next day)" : ""}
              </>
            ) : (
              "No shift today"
            )}
          </p>
          <dl className="mt-4 grid grid-cols-3 gap-3 text-center">
            <Figure label="First in" value={timeIn(saved?.firstInAt ?? null, tz)} />
            <Figure label="Last out" value={timeIn(saved?.lastOutAt ?? null, tz)} />
            <Figure label="Worked" value={saved ? minutesText(saved.workedMinutes, true) : "-"} />
          </dl>
          <div className="mt-4 border-t border-slate-100 pt-3 text-sm">
            {saved ? (
              <StatusBadge status={saved.status} provisional={saved.provisional} />
            ) : (
              <span className="text-slate-500">No punches yet today.</span>
            )}
          </div>
        </>
      )}
    </Card>
  );
};

const Figure: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="rounded-lg bg-slate-50 px-2 py-2.5">
    <dt className="text-xs text-slate-500">{label}</dt>
    <dd className="mt-0.5 text-base font-semibold tabular-nums text-slate-900">{value}</dd>
  </div>
);

const MonthStats: React.FC<{
  month: ReturnType<typeof useEmployeeHome>["month"];
  loading: boolean;
}> = ({ month, loading }) => {
  if (loading || !month) {
    return (
      <>
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-24 w-full" />
        ))}
      </>
    );
  }
  const s = month.summary;
  return (
    <>
      <StatCard label="Days present this month" value={(s.PRESENT ?? 0) + (s.HALF_DAY ?? 0)} hint={s.HALF_DAY ? `${s.HALF_DAY} half day` : undefined} icon={CalendarCheck} />
      <StatCard label="Late days" value={month.totals.lateDays} icon={Timer} />
      <StatCard label="Absent days" value={s.ABSENT ?? 0} hint={s.LEAVE ? `${s.LEAVE} on leave` : undefined} icon={UserX} />
      <StatCard label="Hours worked" value={minutesText(month.totals.workedMinutes)} icon={Clock} />
    </>
  );
};

const RecentPunches: React.FC<{
  punches: PunchItem[];
  loading: boolean;
  timeZone?: string;
  onSeeAll: () => void;
}> = ({ punches, loading, timeZone, onSeeAll }) => (
  <Card className="overflow-hidden p-0 lg:col-span-2">
    <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
      <h3 className="text-sm font-semibold text-slate-900">My latest punches</h3>
      <Button variant="ghost" size="sm" onClick={onSeeAll} className="gap-1 text-blue-700">
        See all
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Button>
    </div>
    {loading ? (
      <div className="space-y-2 p-5">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </div>
    ) : punches.length === 0 ? (
      <EmptyState icon={Fingerprint} title="No punches yet" description="Your punches appear here a moment after you use a machine." />
    ) : (
      <ul className="divide-y divide-slate-100">
        {punches.map((p) => {
          const revoked = p.source === "MANUAL" && p.requestStatus !== "APPROVED";
          return (
            <li key={p.id} className="flex items-center justify-between gap-4 px-5 py-3">
              <div className="min-w-0">
                <p className={cn("text-sm font-medium text-slate-800", revoked && "line-through text-slate-400")}>
                  {/* Many machines do not say in or out: call it a punch rather than "Unknown". */}
                  {p.state === "UNKNOWN" ? "Punch" : (PUNCH_STATE_LABEL[p.state as PunchState] ?? "Punch")}
                </p>
                <p className="truncate text-xs text-slate-500">
                  {p.source === "MANUAL"
                    ? revoked
                      ? "Manual log, not approved"
                      : "Manual log"
                    : p.source === "WEB"
                      ? "From the app"
                      : (p.deviceName ?? "Machine")}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-sm font-semibold tabular-nums text-slate-900">{timeIn(p.punchedAt, timeZone)}</p>
                <p className="text-xs text-slate-500">
                  {new Date(p.punchedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone })}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    )}
  </Card>
);

const SHORTCUTS = [
  { tab: "daily", label: "My attendance", hint: "Every day with its times and status", icon: CalendarCheck },
  { tab: "shifts", label: "My shifts", hint: "Which shift you work on each day", icon: CalendarDays },
  { tab: "punches", label: "My punches", hint: "Every scan on the machines", icon: Fingerprint },
  { tab: "my-requests", label: "My requests", hint: "Leave, missed punches, overtime", icon: FileText },
] as const;

const Shortcuts: React.FC<{ onNavigateTab: (tab: string) => void }> = ({ onNavigateTab }) => (
  <Card className="p-2">
    <h3 className="px-3 pb-1 pt-2.5 text-sm font-semibold text-slate-900">Go to</h3>
    <ul>
      {SHORTCUTS.map(({ tab, label, hint, icon: Icon }) => (
        <li key={tab}>
          <button
            type="button"
            onClick={() => onNavigateTab(tab)}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
              <Icon className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-medium text-slate-800">{label}</span>
              <span className="block truncate text-xs text-slate-500">{hint}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  </Card>
);
