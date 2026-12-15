import React from "react";
import { Avatar, EmptyState } from "@biometric/ui";
import { UserCheck } from "lucide-react";
import type { GymDashboard } from "@biometric/shared";
import { tr } from "@/i18n";

/** Today's latest check-ins: who, when (the branch's clock) and on which terminal. */
export const CheckInsCard: React.FC<{ data: NonNullable<GymDashboard["checkIns"]>; onOpen?: () => void }> = ({ data, onOpen }) => (
  <div className="overflow-hidden rounded-3xl border border-white bg-white shadow-card">
    <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
      <h3 className="text-sm font-semibold text-ink">
        {tr("Today's check-ins")}
        <span className="ms-2 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold tabular-nums text-emerald-700">{data.total}</span>
      </h3>
      {onOpen && data.items.length > 0 && (
        <button type="button" onClick={onOpen} className="text-xs text-blue-600 hover:underline">
          {tr("Open punches")}
        </button>
      )}
    </div>
    {data.items.length === 0 ? (
      <EmptyState icon={UserCheck} title={tr("No check-ins yet today")} description={tr("Punches from the terminals show here as they arrive.")} className="py-10" />
    ) : (
      <ul className="divide-y divide-slate-100">
        {data.items.map((c, i) => (
          <li key={`${c.memberId}-${c.time}-${i}`} className="flex items-center gap-3 px-5 py-3">
            <Avatar name={c.memberName} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-ink">
                {c.memberName}
                <span className="ms-2 text-xs font-normal text-ink-3">{c.memberCode}</span>
              </p>
              <p className="truncate text-xs text-ink-2">{c.deviceName ?? tr("Unknown device")}</p>
            </div>
            <p className="shrink-0 text-sm tabular-nums text-ink">{c.time}</p>
          </li>
        ))}
      </ul>
    )}
  </div>
);
