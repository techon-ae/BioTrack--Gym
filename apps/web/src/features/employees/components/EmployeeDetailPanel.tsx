import React from "react";
import { Pencil, X } from "lucide-react";
import { Avatar, Button, Card, RowMenu, Skeleton, StatusBadge } from "@biometric/ui";
import type { EmployeeRecord } from "@biometric/shared";
import { errorMessage } from "@/lib/error-message";
import { useEmployeeDetail } from "../hooks/useEmployeeDetail";
import { EDIT_EMPLOYEE_LABEL, employeeActions, type EmployeeActionHandlers } from "../lib/employee-actions";
import { EMPLOYEE_STATUS_LABEL, employeeName, employeePhotoUrl } from "../lib/employee-display";
import { EmployeeDetails } from "./EmployeeDetails";

interface EmployeeDetailPanelProps {
  employeeId: string;
  /** The same employee from the list page, when they are on it. */
  listed?: EmployeeRecord;
  onClose: () => void;
  actions: EmployeeActionHandlers;
  canUpdate: boolean;
  canDelete: boolean;
}

/** The open employee: who they are and what can be done. */
export const EmployeeDetailPanel: React.FC<EmployeeDetailPanelProps> = (props) => {
  const { employeeId, listed, onClose, actions, canUpdate, canDelete } = props;
  const { employee, error } = useEmployeeDetail(employeeId, listed, onClose);

  if (!employee) {
    return error ? (
      <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
        {errorMessage(error, "Could not load this employee. Check your connection and try again.")}
      </p>
    ) : (
      <Skeleton className="h-24 w-full rounded-3xl" />
    );
  }
  const name = employeeName(employee);
  const photo = employeePhotoUrl(employee);
  // Editing has its own button, so the menu holds the rest.
  const menu = employeeActions(employee, actions, canUpdate, canDelete).filter((item) => item.label !== EDIT_EMPLOYEE_LABEL);

  return (
    <div className="min-w-0 space-y-4">
      <Card className="flex flex-wrap items-center gap-4 border border-slate-200 bg-white p-4">
        {photo ? (
          <img src={photo} alt="" className="h-14 w-14 shrink-0 rounded-full object-cover" />
        ) : (
          <Avatar name={name} size="lg" className="h-14 w-14" />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-lg font-semibold text-ink">{name}</h2>
            <StatusBadge status={employee.status} label={EMPLOYEE_STATUS_LABEL[employee.status]} />
          </div>
          <p className="truncate text-sm text-ink-2">
            {[`ID ${employee.employeeCode}`, employee.designationName, employee.departmentName, employee.branchName]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canUpdate && (
            <Button variant="outline" size="sm" onClick={() => actions.onOpenEdit(employee)} className="gap-1.5">
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              Edit
            </Button>
          )}
          <RowMenu items={menu} label={`Actions for ${name}`} />
          <Button variant="ghost" size="sm" onClick={onClose} aria-label="Close and show the full table" title="Back to the table">
            <X className="h-4 w-4" />
          </Button>
        </div>
      </Card>

      <EmployeeDetails employee={employee} />
    </div>
  );
};
