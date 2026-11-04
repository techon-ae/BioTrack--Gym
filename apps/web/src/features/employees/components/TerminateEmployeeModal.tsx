import React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  Input,
  Button,
} from "@biometric/ui";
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
}) => {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dark={false} className="max-w-md">
        <DialogHeader>
          <DialogTitle>Terminate Employment (Area C)</DialogTitle>
          <DialogDescription>
            Record termination for{" "}
            <strong>
              {employee?.firstName} {employee?.lastName}
            </strong>{" "}
            ({employee?.employeeCode}).
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4 pt-2">
          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              Effective End Date *
            </label>
            <Input
              type="date"
              value={endDate}
              onChange={(e) => onEndDateChange(e.target.value)}
              required
            />
          </div>

          <div className="text-[11px] text-rose-800 bg-rose-50 p-3 rounded-lg border border-rose-200 space-y-1">
            <p className="font-semibold">Termination Lifecycle Rules:</p>
            <ul className="list-disc pl-4 space-y-0.5">
              <li>End date cannot be prior to join date ({employee?.joinDate || "N/A"}).</li>
              <li>No absent days will be generated after the end date.</li>
              <li>
                Device PIN (<strong>{employee?.devicePin}</strong>) will be released and can be reused by new employees.
              </li>
            </ul>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <Button
              variant="outline"
              size="sm"
              type="button"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button variant="danger" size="sm" type="submit" disabled={isLoading}>
              {isLoading ? "Terminating..." : "Confirm Termination"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

