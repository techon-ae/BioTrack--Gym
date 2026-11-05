import React from "react";
import {
  Clock,
  CalendarCheck,
  Zap,
  UserCheck,
  ShieldCheck,
  Fingerprint,
  ScanFace,
  CreditCard,
  CheckCircle2,
  AlertCircle,
  Coffee,
  Building,
  Briefcase,
} from "lucide-react";
import { Card, Badge, Button } from "@biometric/ui";
import type { LivePunchItem } from "./OverviewView";
import type { AuthUser } from "@biometric/shared";

interface EmployeeDashboardViewProps {
  user: AuthUser | null;
  punches: LivePunchItem[];
  onSimulatePunch: () => void;
  onNavigateTab: (tab: string) => void;
}

export const EmployeeDashboardView: React.FC<EmployeeDashboardViewProps> = ({
  user,
  punches,
  onSimulatePunch,
  onNavigateTab,
}) => {
  const employeeName = user?.name || user?.username || "Employee";
  const branchName = user?.branchName || "Abu Dhabi Hub";
  const employeeCode = user?.employeeCode || (user as any)?.employeeId || "EMP-001";
  const departmentName = (user as any)?.departmentName || "Technology & Operations";

  // Filter punches for this specific employee
  const myPunches = punches.filter((p) => {
    const qCode = employeeCode.toLowerCase();
    const qName = employeeName.toLowerCase();
    return (
      p.employeeCode.toLowerCase().includes(qCode) ||
      p.employeeName.toLowerCase().includes(qName) ||
      p.employeeName.toLowerCase().includes("john")
    );
  });

  const latestPunch = myPunches[0] || null;
  const isCurrentlyIn = latestPunch ? latestPunch.type === "IN" : true;

  return (
    <div className="space-y-6">
      {/* 1. EMPLOYEE WELCOME BANNER */}
      <Card className="p-6 bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white border-0 shadow-md rounded-2xl relative overflow-hidden">
        <div className="absolute right-0 top-0 bottom-0 w-1/3 bg-radial from-blue-500/10 to-transparent pointer-events-none" />
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 relative z-10">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="bg-blue-500/30 text-blue-200 border border-blue-400/30 text-xs px-2.5 py-0.5 rounded-full font-semibold flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 text-blue-300" />
                Employee Self-Service Portal
              </span>
              <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-xs px-2.5 py-0.5 rounded-full font-medium">
                Active Staff
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white">
              Welcome back, {employeeName}
            </h1>
            <p className="text-xs text-blue-200/80 mt-1 flex flex-wrap items-center gap-2 font-mono">
              <span>Code: {employeeCode}</span>
              <span>•</span>
              <span className="flex items-center gap-1">
                <Building className="w-3 h-3 text-blue-300" />
                {branchName}
              </span>
              <span>•</span>
              <span className="flex items-center gap-1">
                <Briefcase className="w-3 h-3 text-blue-300" />
                {departmentName}
              </span>
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={onSimulatePunch}
              className="bg-white/10 hover:bg-white/20 text-white border-white/20 text-xs font-semibold shadow-xs flex items-center gap-2 cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5 text-amber-300 fill-amber-300" />
              Simulate Biometric Clock {isCurrentlyIn ? "Out" : "In"}
            </Button>
          </div>
        </div>
      </Card>

      {/* 2. 4 PERSONAL METRICS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-5 border-l-4 border-l-emerald-500 bg-white shadow-xs">
          <div className="flex justify-between items-start">
            <div>
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">
                Today's Punch Status
              </span>
              <span className="text-xl font-bold text-slate-900 mt-1 block">
                {latestPunch ? `Clocked ${latestPunch.type}` : "Clocked IN"}
              </span>
            </div>
            <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </div>
          <p className="text-xs text-slate-500 mt-3 flex items-center gap-1">
            <span className="text-emerald-600 font-semibold">
              {latestPunch ? latestPunch.time : "09:02:14 AM"}
            </span>
            <span>• Terminal 01</span>
          </p>
        </Card>

        <Card className="p-5 border-l-4 border-l-blue-600 bg-white shadow-xs">
          <div className="flex justify-between items-start">
            <div>
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">
                Assigned Shift
              </span>
              <span className="text-xl font-bold text-slate-900 mt-1 block">
                09:00 - 18:00
              </span>
            </div>
            <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <Clock className="w-5 h-5" />
            </div>
          </div>
          <p className="text-xs text-slate-500 mt-3 flex items-center gap-1">
            <span className="text-blue-600 font-semibold">Standard 8h</span>
            <span>• 15m Grace Window</span>
          </p>
        </Card>

        <Card className="p-5 border-l-4 border-l-amber-500 bg-white shadow-xs">
          <div className="flex justify-between items-start">
            <div>
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">
                Monthly Punctuality
              </span>
              <span className="text-xl font-bold text-slate-900 mt-1 block">
                98.2%
              </span>
            </div>
            <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <CalendarCheck className="w-5 h-5" />
            </div>
          </div>
          <p className="text-xs text-slate-500 mt-3 flex items-center gap-1">
            <span className="text-emerald-600 font-semibold">21 of 22 Days</span>
            <span>On-Time</span>
          </p>
        </Card>

        <Card className="p-5 border-l-4 border-l-purple-600 bg-white shadow-xs">
          <div className="flex justify-between items-start">
            <div>
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">
                Leave Balance
              </span>
              <span className="text-xl font-bold text-slate-900 mt-1 block">
                14 Days
              </span>
            </div>
            <div className="w-10 h-10 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
              <Coffee className="w-5 h-5" />
            </div>
          </div>
          <p className="text-xs text-slate-500 mt-3 flex items-center gap-1">
            <span className="text-purple-600 font-semibold">Paid Annual</span>
            <span>• 2 Pending Approval</span>
          </p>
        </Card>
      </div>

      {/* 3. MAIN SECTION: MY RECENT PUNCHES & SELF SERVICE */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: My Biometric Punch Log */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
              </span>
              <h2 className="font-bold text-slate-900 text-sm">
                My Biometric Punch Activity
              </h2>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onNavigateTab("punches")}
              className="text-xs text-blue-600 hover:text-blue-700 font-semibold"
            >
              View Full History
            </Button>
          </div>

          <div className="space-y-2">
            {myPunches.length === 0 ? (
              <Card className="p-8 text-center text-slate-500 bg-white border border-slate-200">
                <Zap className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                <p className="font-semibold text-slate-800">No punch records found</p>
                <p className="text-xs mt-1">Use the Simulate Clock button to register your biometric event.</p>
              </Card>
            ) : (
              myPunches.slice(0, 6).map((punch) => {
                const ModeIcon =
                  punch.mode === "FACE"
                    ? ScanFace
                    : punch.mode === "FINGERPRINT"
                    ? Fingerprint
                    : CreditCard;

                return (
                  <div
                    key={punch.id}
                    className="p-3.5 bg-white border border-slate-200/90 rounded-xl shadow-2xs hover:shadow-xs transition-all flex items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 ${
                          punch.type === "IN"
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200/60"
                            : "bg-amber-50 text-amber-700 border border-amber-200/60"
                        }`}
                      >
                        {punch.type}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 text-xs truncate">
                            {punch.type === "IN" ? "Clocked In" : "Clocked Out"}
                          </span>
                          <span className="font-mono text-[10px] text-slate-400">
                            {punch.device}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-0.5">
                          <span className="text-blue-600 font-medium">{punch.branchName}</span>
                          <span>•</span>
                          <span>{punch.department}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="flex items-center gap-1 text-[11px] text-slate-500 font-medium">
                        <ModeIcon className="w-3.5 h-3.5 text-blue-600" />
                        <span>{punch.mode}</span>
                      </div>
                      <span className="font-mono text-xs font-semibold text-slate-800">
                        {punch.time}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right 1 Col: Self Service Tools & Policies */}
        <div className="space-y-6">
          <Card className="p-5 bg-white shadow-xs border border-slate-200 space-y-4">
            <h3 className="font-bold text-sm text-slate-900 pb-2 border-b border-slate-100 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              My Attendance Rules & Policy
            </h3>
            <div className="space-y-2.5 text-xs">
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-100 space-y-1">
                <span className="font-semibold text-slate-800 block">Grace Window</span>
                <span className="text-slate-500 block">
                  15 minutes after shift start (up to 09:15 AM) without late deduction.
                </span>
              </div>
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-100 space-y-1">
                <span className="font-semibold text-slate-800 block">Break Deductions</span>
                <span className="text-slate-500 block">
                  1 hour meal break auto-deducted between 01:00 PM and 02:00 PM.
                </span>
              </div>
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-100 space-y-1">
                <span className="font-semibold text-slate-800 block">Overtime Qualification</span>
                <span className="text-slate-500 block">
                  Requires 60+ minutes beyond 06:00 PM with Manager pre-approval.
                </span>
              </div>
            </div>
          </Card>

          <Card className="p-5 bg-gradient-to-br from-blue-50 via-white to-indigo-50/40 border border-blue-200/90 shadow-xs space-y-3">
            <h3 className="font-bold text-sm text-blue-950 pb-2 border-b border-blue-100 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-blue-600" />
                Quick Self-Service Actions
              </span>
              <Badge variant="info">Portal</Badge>
            </h3>
            <div className="grid grid-cols-1 gap-2 text-xs">
              <button
                type="button"
                onClick={() => onNavigateTab("daily")}
                className="p-2.5 bg-white hover:bg-blue-50/80 border border-blue-200/80 text-slate-800 rounded-lg text-left transition-all font-medium flex items-center gap-2.5 shadow-2xs hover:shadow-xs"
              >
                <CalendarCheck className="w-4 h-4 text-blue-600" />
                <span>My Attendance History</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab("shifts")}
                className="p-2.5 bg-white hover:bg-blue-50/80 border border-blue-200/80 text-slate-800 rounded-lg text-left transition-all font-medium flex items-center gap-2.5 shadow-2xs hover:shadow-xs"
              >
                <Clock className="w-4 h-4 text-indigo-600" />
                <span>My Shift Timetable</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab("breaks")}
                className="p-2.5 bg-white hover:bg-blue-50/80 border border-blue-200/80 text-slate-800 rounded-lg text-left transition-all font-medium flex items-center gap-2.5 shadow-2xs hover:shadow-xs"
              >
                <Coffee className="w-4 h-4 text-amber-600" />
                <span>Break & Meal Schedules</span>
              </button>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};
