import React from "react";
import {
  Layers,
  ArrowLeft,
  Settings,
  Database,
  ExternalLink,
} from "lucide-react";
import {
  Card,
  Button,
  Badge,
} from "@biometric/ui";

interface UpcomingModulePlaceholderProps {
  tabId: string;
  onNavigateHome: () => void;
  onNavigateSettings: () => void;
}

const MODULE_INFO: Record<
  string,
  { title: string; area: string; desc: string; schemaTable: string; details: string[] }
> = {
  pins: {
    title: "Biometric Hardware PINs & Credentials",
    area: "AREA C",
    desc: "Direct synchronization and encryption of numeric biometric PINs, smart card RFID tags, and terminal keypad codes.",
    schemaTable: "employees (biometric_pin, card_number)",
    details: [
      "Numeric PINs synchronized to Port 4370 terminal readers",
      "Duress PIN detection and security alarm routing",
      "Per-branch RFID smartcard allocation and card blacklist enforcement",
    ],
  },
  messages: {
    title: "Terminal Broadcast Notifications",
    area: "AREA D",
    desc: "Push broadcast announcements and individual attendance alert messages directly to biometric LCD terminal screens.",
    schemaTable: "terminal_messages (message, target_device_id)",
    details: [
      "Targeted individual messages shown upon employee clock-in",
      "Public branch-wide announcements displayed on terminal idle screens",
      "Delivery tracking and acknowledgment timestamps",
    ],
  },
  shifts: {
    title: "Shifts & Working Timetables",
    area: "AREA E",
    desc: "Define day, night, rotational, and flexible work shifts with configurable check-in windows and grace intervals.",
    schemaTable: "shifts, shift_assignments (start_time, end_time)",
    details: [
      "Configurable day, evening, and split-shift patterns",
      "Automatic shift matching based on first clock-in time",
      "Integration with Employee Groups for roster allocation",
    ],
  },
  daily: {
    title: "Daily Attendance Muster Rolls",
    area: "AREA E",
    desc: "Consolidated daily attendance ledger showing present, late, absent, half-day, and leave tallies across all branches.",
    schemaTable: "daily_attendance (status, duration, late_mins)",
    details: [
      "Live calculated work duration and overtime hours per employee",
      "Automated penalty deduction for late arrivals and unexcused leaves",
      "One-click monthly payroll export to CSV and Excel",
    ],
  },
  breaks: {
    title: "Break Times & Meal Intervals",
    area: "AREA E",
    desc: "Track lunch, tea, and operational breaks with automatic excess break deduction from total payable hours.",
    schemaTable: "break_times, break_logs (break_start, break_end)",
    details: [
      "Designated paid vs unpaid break thresholds",
      "Real-time break duration monitoring via BREAK_OUT / BREAK_IN punches",
      "Automated alerts for extended or unauthorized break intervals",
    ],
  },
  leaves: {
    title: "Employee Leave Requests & Balances",
    area: "AREA F",
    desc: "Two-tier workflow for sick leave, annual vacations, casual leaves, and maternity entitlements with manager sign-off.",
    schemaTable: "requests, leave_balances (request_type = 'LEAVE')",
    details: [
      "Hierarchical workflow: Department Manager approval -> HR Admin final sign-off",
      "Annual entitlement accrual and automatic balance deduction",
      "Document upload support for medical certificates and travel tickets",
    ],
  },
  overtime: {
    title: "Overtime Claims & Manual Punch Adjustments",
    area: "AREA F",
    desc: "Approval workflow for extra hours worked, missing punch corrections, and outdoor duty regularizations.",
    schemaTable: "requests (request_type in ['OVERTIME', 'MANUAL_LOG'])",
    details: [
      "Manager verification against terminal reader punch logs",
      "Standard, weekend, and public holiday multiplier rates",
      "Audited missing punch correction workflow with cause notes",
    ],
  },
};

export const UpcomingModulePlaceholder: React.FC<UpcomingModulePlaceholderProps> = ({
  tabId,
  onNavigateHome,
  onNavigateSettings,
}) => {
  const info = MODULE_INFO[tabId] || {
    title: "Enterprise Biometric Module",
    area: "SYSTEM SPEC",
    desc: "This operational module is provisioned in the backend database architecture and will be exposed in this console.",
    schemaTable: "Database Spec v3 Schema",
    details: [
      "Fully modeled in PostgreSQL relational schema",
      "Scoped to tenant organization and branch boundary",
      "Configurable via Role Permissions (RBAC) matrix",
    ],
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto py-6">
      <Card className="p-8 bg-white border border-slate-200/90 rounded-2xl shadow-sm text-center">
        <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto mb-4 border border-blue-100 shadow-2xs">
          <Layers className="w-7 h-7 text-blue-600" />
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-bold border border-blue-200/70 mb-3">
          <span>{info.area}</span>
          <span>•</span>
          <span>Database Spec v3 Connected</span>
        </div>

        <h2 className="text-2xl font-bold text-slate-900 tracking-tight mb-2">{info.title}</h2>
        <p className="text-sm text-slate-600 max-w-xl mx-auto leading-relaxed mb-6">
          {info.desc}
        </p>

        <div className="p-4 bg-slate-50 border border-slate-200/80 rounded-xl max-w-lg mx-auto text-left mb-6 space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-700 pb-2 border-b border-slate-200">
            <span className="flex items-center gap-1.5 text-blue-700">
              <Database className="w-3.5 h-3.5" />
              Relational Schema Mapping:
            </span>
            <code className="bg-slate-200/80 text-slate-800 px-1.5 py-0.5 rounded text-[10px] font-mono">
              {info.schemaTable}
            </code>
          </div>
          <ul className="text-xs text-slate-600 space-y-1 pt-1">
            {info.details.map((d, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-1.5 shrink-0" />
                <span>{d}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex items-center justify-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={onNavigateHome}
            className="text-xs gap-1.5 text-slate-700"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Dashboard Hub
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={onNavigateSettings}
            className="text-xs gap-1.5 shadow-xs"
          >
            <Settings className="w-3.5 h-3.5" />
            Manage in Settings Hub
          </Button>
        </div>
      </Card>
    </div>
  );
};

