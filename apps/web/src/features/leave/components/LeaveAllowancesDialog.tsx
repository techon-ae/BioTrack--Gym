import React, { useEffect, useState } from "react";
import { FormDialog, FormField, Input, Switch } from "@biometric/ui";
import { ALWAYS_UNPAID_LEAVE_TYPE, leaveTypeLabel, validateAllowance, type LeavePolicy } from "@biometric/shared";
import { useLeaveMutations, useLeavePolicies } from "../hooks/useLeave";
import { CustomLeaveTypes } from "./CustomLeaveTypes";

/** Days per year for each leave type (empty: not limited) and whether its days are paid. */
export const LeaveAllowancesDialog: React.FC<{ open: boolean; onOpenChange: (open: boolean) => void }> = ({ open, onOpenChange }) => {
  const policies = useLeavePolicies(open);
  const { savePolicies } = useLeaveMutations();
  const [values, setValues] = useState<Record<string, string>>({});
  // Only the switches the person touched; the others show what is saved.
  const [paid, setPaid] = useState<Record<string, boolean>>({});

  // Closing forgets what was typed. While open, a type added here keeps the boxes already filled in.
  useEffect(() => {
    if (!open) {
      setValues({});
      setPaid({});
    } else if (policies.data) {
      setValues((typed) =>
        Object.fromEntries(policies.data.map((p) => [p.leaveType, typed[p.leaveType] ?? (p.daysPerYear === null ? "" : String(p.daysPerYear))]))
      );
    }
  }, [open, policies.data]);

  const items: LeavePolicy[] = (policies.data ?? []).map((p) => {
    const raw = values[p.leaveType]?.trim() ?? "";
    return { leaveType: p.leaveType, daysPerYear: raw === "" ? null : Number(raw), isPaid: paid[p.leaveType] ?? p.isPaid };
  });
  const errors = Object.fromEntries(items.map((i) => [i.leaveType, validateAllowance(i.daysPerYear)]));
  const invalid = Object.values(errors).some(Boolean);

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      title="Leave allowances"
      description="Days each person gets per calendar year, all on 1 January. Someone who joins or leaves during the year gets their share, to the half day. Leave a type empty to not limit it. Days of a type that is not paid are left out of the payable days in the payroll attendance report."
      onSubmit={(e) => {
        e.preventDefault();
        if (!invalid) savePolicies.mutate(items, { onSuccess: () => onOpenChange(false) });
      }}
      isLoading={savePolicies.isPending}
      submitDisabled={invalid || !policies.data}
    >
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {items.map((item) => (
          <FormField key={item.leaveType} label={leaveTypeLabel(item.leaveType)} htmlFor={`allow-${item.leaveType}`} error={errors[item.leaveType] ?? undefined}>
            <Input
              id={`allow-${item.leaveType}`}
              type="number"
              min={0}
              max={366}
              step={0.5}
              placeholder="No limit"
              value={values[item.leaveType] ?? ""}
              onChange={(e) => setValues((v) => ({ ...v, [item.leaveType]: e.target.value }))}
            />
            <label htmlFor={`paid-${item.leaveType}`} className="mt-1.5 flex items-center gap-2 text-xs text-slate-500">
              <Switch
                id={`paid-${item.leaveType}`}
                aria-label={`${leaveTypeLabel(item.leaveType)} is paid`}
                checked={item.isPaid}
                disabled={item.leaveType === ALWAYS_UNPAID_LEAVE_TYPE}
                onCheckedChange={(checked) => setPaid((v) => ({ ...v, [item.leaveType]: checked }))}
              />
              Paid
            </label>
          </FormField>
        ))}
      </div>
      <CustomLeaveTypes />
    </FormDialog>
  );
};
