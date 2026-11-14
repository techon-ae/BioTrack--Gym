import React from "react";
import { ConfirmDialog } from "@biometric/ui";
import type { EmployeeRecord } from "@biometric/shared";

interface DeleteEmployeeModalProps {
  employee: EmployeeRecord | null;
  onClose: () => void;
  onConfirm: () => void;
  isLoading: boolean;
}

/** Deleting is for people who never worked (a wrong entry). Anyone with history is ended instead; the server says so. */
export const DeleteEmployeeModal: React.FC<DeleteEmployeeModalProps> = ({ employee, onClose, onConfirm, isLoading }) => (
  <ConfirmDialog
    open={employee !== null}
    onOpenChange={(open) => !open && onClose()}
    title="Delete employee"
    description={
      <>
        Permanently delete{" "}
        <strong className="text-slate-800">
          {employee?.firstName} {employee?.lastName}
        </strong>{" "}
        ({employee?.employeeCode}). They are also removed from the branch's devices, with their fingerprints and face. Their earlier punches stay in
        the log as unmatched. This cannot be undone. Anyone with attendance history cannot be deleted; use End employment for them.
      </>
    }
    confirmLabel="Delete employee"
    isLoading={isLoading}
    onConfirm={onConfirm}
  />
);
