import React from "react";
import {
  UserCheck,
  CalendarCheck,
  TrendingUp,
  Cpu,
  Building,
  Building2,
  Users2,
  Tag,
  Zap,
  ScanFace,
  Fingerprint,
  CreditCard,
  ArrowUpRight,
} from "lucide-react";
import { Card, Badge, Button } from "@biometric/ui";

export interface LivePunchItem {
  id: string;
  employeeName: string;
  employeeCode: string;
  department: string;
  branchName: string;
  device: string;
  mode: "FINGERPRINT" | "FACE" | "CARD";
  type: "IN" | "OUT";
  time: string;
}

interface OverviewViewProps {
  stats: {
    totalEmployees: number;
    present: number;
    presentRate: string;
    late: number;
    terminals: string;
    branchLabel: string;
  };
  punches: LivePunchItem[];
  onOpenCreateBranch: () => void;
  onOpenCreateDept: () => void;
  onOpenCreateDesig: () => void;
  onViewAllPunches: () => void;
  canManageStructure?: boolean;
  canManageDevices?: boolean;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  stats,
  punches,
  onOpenCreateBranch,
  onOpenCreateDept,
  onOpenCreateDesig,
  onViewAllPunches,
  canManageStructure = true,
  canManageDevices = true,
}) => {
  return (
    <div className="space-y-6">
      {/* 4 Hero Stats Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-5 border-l-4 border-l-blue-600 bg-white shadow-xs">
          <div className="flex justify-between items-start">
            <div>
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">
                Registered Workforce
              </span>
              <span className="text-3xl font-bold text-slate-900 mt-1 block">
                {stats.totalEmployees}
              </span>
            </div>
            <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <UserCheck className="w-5 h-5" />
            </div>
          </div>
          <p className="text-xs text-slate-500 mt-3 flex items-center gap-1">
            <span className="text-emerald-600 font-semibold">100% Active</span> • {stats.branchLabel}
          </p>
        </Card>

        <Card className="p-5 border-l-4 border-l-emerald-500 bg-white shadow-xs">
          <div className="flex justify-between items-start">
            <div>
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">
                Present Today
              </span>
              <span className="text-3xl font-bold text-slate-900 mt-1 block">{stats.present}</span>
            </div>
            <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CalendarCheck className="w-5 h-5" />
            </div>
          </div>
          <p className="text-xs text-slate-500 mt-3 flex items-center gap-1">
            <span className="text-emerald-600 font-semibold">{stats.presentRate}</span> attendance rate
          </p>
        </Card>

        <Card className="p-5 border-l-4 border-l-amber-500 bg-white shadow-xs">
          <div className="flex justify-between items-start">
            <div>
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">
                Biometric Punctuality
              </span>
              <span className="text-3xl font-bold text-slate-900 mt-1 block">94.8%</span>
            </div>
            <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <TrendingUp className="w-5 h-5" />
            </div>
          </div>
          <p className="text-xs text-slate-500 mt-3 flex items-center gap-1">
            <span className="text-amber-600 font-semibold">{stats.late} Flagged Late</span> • Shift Grace
          </p>
        </Card>

        <Card className="p-5 border-l-4 border-l-indigo-600 bg-white shadow-xs">
          <div className="flex justify-between items-start">
            <div>
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">
                Active Terminals
              </span>
              <span className="text-3xl font-bold text-slate-900 mt-1 block">{stats.terminals}</span>
            </div>
            <div className="w-10 h-10 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Cpu className="w-5 h-5" />
            </div>
          </div>
          <p className="text-xs text-slate-500 mt-3 flex items-center gap-1">
            <span className="text-emerald-600 font-semibold">Port 4370 Live</span> • TCP/IP Socket
          </p>
        </Card>
      </div>

      {/* Main Grid: Stream Feed + Side Monitors */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Stream Feed */}
        <div className={`${(canManageDevices || canManageStructure) ? "lg:col-span-2" : "lg:col-span-3"} space-y-4`}>
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
              </span>
              <h2 className="font-bold text-slate-900 text-sm">
                Live Biometric Attendance Stream ({stats.branchLabel})
              </h2>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={onViewAllPunches}
              className="text-xs text-blue-600 hover:text-blue-700 font-semibold flex items-center gap-1"
            >
              Open Full Punch Table <ArrowUpRight className="w-3.5 h-3.5" />
            </Button>
          </div>

          <div className="space-y-2">
            {punches.slice(0, 5).map((punch) => {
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
                          {punch.employeeName}
                        </span>
                        <span className="font-mono text-[10px] text-slate-400">
                          {punch.employeeCode}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-0.5">
                        <span className="truncate">{punch.department}</span>
                        <span>•</span>
                        <span className="text-blue-600 font-medium">{punch.branchName}</span>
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
            })}
          </div>
        </div>

        {/* Right 1 Col: Terminal Monitor + Area A Actions */}
        {(canManageDevices || canManageStructure) && (
          <div className="space-y-6">
            {canManageDevices && (
              <Card className="p-5 bg-white shadow-xs border border-slate-200 space-y-4">
                <div className="flex justify-between items-center pb-2 border-b border-slate-100">
                  <h3 className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
                    <Cpu className="w-4 h-4 text-blue-600" />
                    Biometric Terminals (Port 4370)
                  </h3>
                  <Badge variant="success">All Connected</Badge>
                </div>

                <div className="space-y-2 text-xs">
                  <div className="p-3 bg-slate-50/80 rounded-lg border border-slate-100 flex justify-between items-center">
                    <div>
                      <p className="font-semibold text-slate-800">Abu Dhabi Hub - Terminal 01</p>
                      <p className="text-[11px] text-slate-400 font-mono">SN: BIO-9924 • 10.20.1.50</p>
                    </div>
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded">
                      ONLINE
                    </span>
                  </div>
                  <div className="p-3 bg-slate-50/80 rounded-lg border border-slate-100 flex justify-between items-center">
                    <div>
                      <p className="font-semibold text-slate-800">Abu Dhabi Hub - Face Terminal</p>
                      <p className="text-[11px] text-slate-400 font-mono">SN: BIO-9925 • 10.20.1.51</p>
                    </div>
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded">
                      ONLINE
                    </span>
                  </div>
                </div>
              </Card>
            )}

            {canManageStructure && (
              <Card className="p-5 bg-gradient-to-br from-blue-50/80 via-white to-sky-50/40 border border-blue-200/90 shadow-xs space-y-3">
                <h3 className="font-bold text-sm text-blue-950 pb-2 border-b border-blue-100 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-blue-600" />
                    Area A: Organization Actions
                  </span>
                  <Badge variant="info">Setup</Badge>
                </h3>
                <div className="grid grid-cols-1 gap-2 text-xs">
                  <button
                    onClick={onOpenCreateBranch}
                    className="p-2.5 bg-white hover:bg-blue-50/80 border border-blue-200/80 text-slate-800 rounded-lg text-left transition-all font-medium flex items-center gap-2.5 shadow-2xs hover:shadow-xs hover:border-blue-300"
                  >
                    <Building className="w-4 h-4 text-blue-600" />
                    <span>Create Branch & Branch Admin</span>
                  </button>
                  <button
                    onClick={onOpenCreateDept}
                    className="p-2.5 bg-white hover:bg-blue-50/80 border border-blue-200/80 text-slate-800 rounded-lg text-left transition-all font-medium flex items-center gap-2.5 shadow-2xs hover:shadow-xs hover:border-blue-300"
                  >
                    <Users2 className="w-4 h-4 text-indigo-600" />
                    <span>Create Department</span>
                  </button>
                  <button
                    onClick={onOpenCreateDesig}
                    className="p-2.5 bg-white hover:bg-blue-50/80 border border-blue-200/80 text-slate-800 rounded-lg text-left transition-all font-medium flex items-center gap-2.5 shadow-2xs hover:shadow-xs hover:border-blue-300"
                  >
                    <Tag className="w-4 h-4 text-amber-600" />
                    <span>Create Designation (Job Title)</span>
                  </button>
                </div>
              </Card>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

