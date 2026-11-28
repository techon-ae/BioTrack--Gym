import React from "react";
import { leaveTypeLabel } from "@biometric/shared";
import { useMyLeaveBalance } from "../hooks/useLeave";

/** What the signed-in employee can still ask for this year, above their leave requests. Hidden when nothing is tracked. */
export const MyLeaveBalance: React.FC = () => {
  const year = new Date().getFullYear();
  const { data } = useMyLeaveBalance(year);
  const balances = data?.balances.filter((b) => b.available !== null) ?? [];
  if (balances.length === 0) return null;
  return (
    <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {balances.map((b) => (
        <div key={b.leaveType} className="rounded-xl border border-slate-200 bg-white px-4 py-3">
          <p className="text-xs text-ink-3">{leaveTypeLabel(b.leaveType)} available in {year}</p>
          <p className="mt-1 text-xl font-semibold text-ink-1">
            {b.available}
            <span className="ml-1 text-sm font-normal text-ink-3">of {(b.entitled ?? 0) + b.adjusted}</span>
          </p>
          <p className="mt-0.5 text-xs text-ink-3">
            Taken {b.taken}, booked {b.booked}
          </p>
          {b.pending > 0 && <p className="text-xs text-amber-700">{b.pending} days waiting for approval</p>}
        </div>
      ))}
    </div>
  );
};
