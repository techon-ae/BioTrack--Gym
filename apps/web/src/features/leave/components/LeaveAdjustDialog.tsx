import React, { useEffect, useState } from "react";
import { FormDialog, FormField, Input, Select, Skeleton } from "@biometric/ui";
import { leaveTypeLabel, validateAdjustment, type LeaveBalanceRow, type LeaveType } from "@biometric/shared";
import { useLeaveAdjustments, useLeaveMutations, useLeaveTypes } from "../hooks/useLeave";

const signed = (days: number) => (days > 0 ? `+${days}` : String(days));

/** Add or take away days for one person and year, with the earlier adjustments listed. */
export const LeaveAdjustDialog: React.FC<{ row: LeaveBalanceRow | null; year: number; onClose: () => void }> = ({ row, year, onClose }) => {
  const { adjust } = useLeaveMutations();
  const types = useLeaveTypes();
  const history = useLeaveAdjustments(row?.employeeId ?? null, year);
  const [leaveType, setLeaveType] = useState<LeaveType>("ANNUAL");
  const [days, setDays] = useState("");
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (row) {
      setLeaveType(row.balances[0]?.leaveType ?? "ANNUAL");
      setDays("");
      setReason("");
    }
  }, [row]);

  const value = Number(days);
  const daysError = days.trim() ? validateAdjustment(value) : null;
  const ready = days.trim() !== "" && !daysError && reason.trim() !== "";

  return (
    <FormDialog
      open={row !== null}
      onOpenChange={(open) => !open && onClose()}
      size="sm"
      title={row ? `Adjust leave: ${row.employeeName}` : "Adjust leave"}
      description={`Days added or taken away for ${year}, for example days carried over. Adjustments are kept, never edited: correct one with another.`}
      onSubmit={(e) => {
        e.preventDefault();
        if (row && ready) adjust.mutate({ employeeId: row.employeeId, leaveType, year, days: value, reason: reason.trim() }, { onSuccess: onClose });
      }}
      submitLabel="Add adjustment"
      isLoading={adjust.isPending}
      submitDisabled={!ready}
    >
      <div className="mt-4 space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Leave type" htmlFor="adjust-type" required>
            <Select id="adjust-type" value={leaveType} onChange={(e) => setLeaveType(e.target.value as LeaveType)}>
              {types.active.map((t) => (
                <option key={t} value={t}>
                  {leaveTypeLabel(t)}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Days" htmlFor="adjust-days" required error={daysError ?? undefined} hint="Negative takes days away.">
            <Input id="adjust-days" type="number" step={0.5} value={days} placeholder="e.g. 2 or -1.5" onChange={(e) => setDays(e.target.value)} />
          </FormField>
        </div>
        <FormField label="Reason" htmlFor="adjust-reason" required>
          <Input id="adjust-reason" value={reason} maxLength={500} placeholder="Carried over from last year" onChange={(e) => setReason(e.target.value)} />
        </FormField>
        <div>
          <p className="mb-2 text-xs font-medium text-ink-3">Earlier adjustments in {year}</p>
          {history.isLoading ? (
            <Skeleton className="h-12 w-full rounded-xl" />
          ) : (history.data ?? []).length === 0 ? (
            <p className="text-sm text-ink-3">None.</p>
          ) : (
            <ul className="space-y-1.5 text-sm">
              {history.data!.map((a) => (
                <li key={a.id} className="flex justify-between gap-3 rounded-lg bg-slate-50 px-3 py-1.5">
                  <span>
                    <span className="font-medium">{signed(a.days)}</span> {leaveTypeLabel(a.leaveType)}: {a.reason}
                  </span>
                  <span className="shrink-0 text-ink-3">{a.byName ?? "-"}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </FormDialog>
  );
};
