import React from "react";
import { FormDialog, FormField, FormSection, Input } from "@biometric/ui";
import type { EmployeeRecord } from "@biometric/shared";

interface TerminateEmployeeModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employee: EmployeeRecord | null;
  endDate: string;
  onEndDateChange: (date: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  isLoading: boolean;
}

export const TerminateEmployeeModal: React.FC<TerminateEmployeeModalProps> = ({
  open,
  onOpenChange,
  employee,
  endDate,
  onEndDateChange,
  onSubmit,
  isLoading,
}) => (
  <FormDialog
    open={open}
    onOpenChange={onOpenChange}
    size="sm"
    title="End employment"
    description={
      <>
        Record termination for{" "}
        <strong>
          {employee?.firstName} {employee?.lastName}
        </strong>{" "}
        ({employee?.employeeCode}).
      </>
    }
    onSubmit={onSubmit}
    submitLabel="End employment"
    loadingLabel="Ending..."
    submitVariant="danger"
    isLoading={isLoading}
  >
    <FormSection columns={1}>
      <FormField label="Effective End Date" htmlFor="terminate-end-date" required>
        <Input id="terminate-end-date" type="date" value={endDate} onChange={(e) => onEndDateChange(e.target.value)} required />
      </FormField>

      <div className="text-[11px] text-rose-800 bg-rose-50 p-3 rounded-lg border border-rose-200 space-y-1">
        <p className="font-semibold">Termination Lifecycle Rules:</p>
        <ul className="list-disc pl-4 space-y-0.5">
          <li>End date cannot be prior to join date ({employee?.joinDate || "N/A"}).</li>
          <li>No absent days will be generated after the end date.</li>
          <li>
            User ID (<strong>{employee?.devicePin}</strong>) will be released and can be reused by new employees.
          </li>
        </ul>
      </div>
    </FormSection>
  </FormDialog>
);
