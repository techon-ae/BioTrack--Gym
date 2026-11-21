import React from "react";
import { Badge, Clock, LogOut, Mail, UserX, cn, formatInstantDateTime } from "@biometric/ui";
import type { AlertLogItem } from "@biometric/shared";

type AlertType = AlertLogItem["alertType"];

export const ALERT_TYPE: Record<
  AlertType,
  { label: string; icon: React.ComponentType<{ className?: string }>; tone: string; what: (n: number) => string }
> = {
  LATE: {
    label: "Late",
    icon: Clock,
    tone: "bg-amber-50 text-amber-600 ring-amber-100",
    what: (n) => `was late ${n} ${n === 1 ? "time" : "times"}`,
  },
  EARLY_LEAVE: {
    label: "Early leave",
    icon: LogOut,
    tone: "bg-orange-50 text-orange-600 ring-orange-100",
    what: (n) => `left early ${n} ${n === 1 ? "time" : "times"}`,
  },
  ABSENCE: {
    label: "Absence",
    icon: UserX,
    tone: "bg-rose-50 text-rose-600 ring-rose-100",
    what: (n) => `was absent ${n} ${n === 1 ? "day" : "days"}`,
  },
};

const STATUS = {
  SENT: { label: "Sent", variant: "success" },
  FAILED: { label: "Not sent", variant: "danger" },
  PENDING: { label: "Waiting", variant: "warning" },
} as const;

/** "21 Nov" or "21 Nov to 27 Nov" from YYYY-MM-DD dates. */
function period(start: string, end: string): string {
  const fmt = (d: string) =>
    new Date(`${d.slice(0, 10)}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" });
  return start === end ? fmt(start) : `${fmt(start)} to ${fmt(end)}`;
}

/** One warning: who, what and how far over the limit, when, and to whom it went. */
export const AlertCard: React.FC<{ alert: AlertLogItem }> = ({ alert }) => {
  const type = ALERT_TYPE[alert.alertType];
  const status = STATUS[alert.status];
  const Icon = type.icon;
  const over = alert.countFound - alert.limitValue;

  return (
    <li className="flex gap-4 px-5 py-4">
      <span className={cn("mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1", type.tone)}>
        <Icon className="h-5 w-5" />
      </span>

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className="text-sm text-slate-900">
            <span className="font-semibold">{alert.employeeName}</span>{" "}
            <span className="text-slate-500">({alert.employeeCode})</span> {type.what(alert.countFound)}
          </p>
          <Badge variant={status.variant}>{status.label}</Badge>
        </div>
        <p className="text-xs text-slate-500">
          {period(alert.periodStart, alert.periodEnd)} · limit {alert.limitValue}
          {over > 0 && <span className="font-medium text-rose-600"> · {over} over</span>}
        </p>
        {alert.recipientEmails.length > 0 && (
          <p className="flex items-center gap-1.5 truncate text-xs text-slate-500">
            <Mail className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{alert.recipientEmails.join(", ")}</span>
          </p>
        )}
        {alert.error && <p className="text-xs text-rose-600">{alert.error}</p>}
      </div>

      <time className="shrink-0 text-xs text-slate-400" dateTime={alert.createdAt}>
        {formatInstantDateTime(alert.createdAt)}
      </time>
    </li>
  );
};
