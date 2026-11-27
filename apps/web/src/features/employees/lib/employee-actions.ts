import { ArrowRightLeft, Pencil, RefreshCw, Trash2, UserX } from "lucide-react";
import type { RowMenuItem } from "@biometric/ui";
import type { EmployeeRecord } from "@biometric/shared";

export interface EmployeeActionHandlers {
  onOpenEdit: (emp: EmployeeRecord) => void;
  /** Asks to delete someone who never worked (the server refuses anyone with history). */
  onRequestDelete: (emp: EmployeeRecord) => void;
  onOpenTransfer: (emp: EmployeeRecord) => void;
  onOpenTerminate: (emp: EmployeeRecord) => void;
  onReactivate: (emp: EmployeeRecord) => void;
}

export const EDIT_EMPLOYEE_LABEL = "Edit details";

/** What can be done to one employee, for the table row and for the side view. */
export function employeeActions(
  emp: EmployeeRecord,
  handlers: EmployeeActionHandlers,
  canUpdate: boolean,
  canDelete: boolean
): RowMenuItem[] {
  const items: RowMenuItem[] = [];
  if (canUpdate) {
    items.push(
      { label: EDIT_EMPLOYEE_LABEL, icon: Pencil, onSelect: () => handlers.onOpenEdit(emp) },
      { label: "Transfer", icon: ArrowRightLeft, onSelect: () => handlers.onOpenTransfer(emp) },
      emp.status !== "TERMINATED"
        ? { label: "End employment", icon: UserX, tone: "danger", separated: true, onSelect: () => handlers.onOpenTerminate(emp) }
        : { label: "Reactivate", icon: RefreshCw, separated: true, onSelect: () => handlers.onReactivate(emp) }
    );
  }
  if (canDelete) {
    items.push({ label: "Delete employee", icon: Trash2, tone: "danger", separated: canUpdate, onSelect: () => handlers.onRequestDelete(emp) });
  }
  return items;
}
