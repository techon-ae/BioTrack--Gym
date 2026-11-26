import React from "react";
import { LEAVE_TYPE_LABEL } from "@biometric/shared";
import { useMyLeaveBalance } from "../hooks/useLeave";

/** The signed-in employee's leave left this year, above their leave requests. Hidden when nothing is tracked. */
export const MyLeaveBalance: React.FC = () => {
  const year = new Date().getFullYear();
  const { data } = useMyLeaveBalance(year);
  const balances = data?.balances.filter((b) => b.remaining !== null) ?? [];
  if (balances.length === 0) return null;
  return (
    <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {balances.map((b) => (
        <div key={b.leaveType} className="rounded-xl border border-slate-200 bg-white px-4 py-3">
          <p className="text-xs text-ink-3">{LEAVE_TYPE_LABEL[b.leaveType]} left in {year}</p>
          <p className="mt-1 text-xl font-semibold text-ink-1">
            {b.remaining}
            <span className="ml-1 text-sm font-normal text-ink-3">of {(b.entitled ?? 0) + b.adjusted}</span>
          </p>
          {b.pending > 0 && <p className="text-xs text-amber-700">{b.pending} days waiting for approval</p>}
        </div>
      ))}
    </div>
  );
};
