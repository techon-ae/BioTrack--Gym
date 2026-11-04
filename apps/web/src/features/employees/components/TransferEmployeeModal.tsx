import React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  Button,
} from "@biometric/ui";
import type { EmployeeRecord } from "@biometric/shared";
import type { BranchItem, DepartmentItem, DesignationItem } from "../../organization/services/organization.service";

interface TransferEmployeeModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employee: EmployeeRecord | null;
  transferData: {
    branchId: string;
    departmentId: string;
    designationId: string;
  };
  onDataChange: (data: { branchId: string; departmentId: string; designationId: string }) => void;
  branchesList: BranchItem[];
  departmentsList: DepartmentItem[];
  designationsList: DesignationItem[];
  onSubmit: (e: React.FormEvent) => void;
  isLoading: boolean;
}

export const TransferEmployeeModal: React.FC<TransferEmployeeModalProps> = ({
  open,
  onOpenChange,
  employee,
  transferData,
  onDataChange,
  branchesList,
  departmentsList,
  designationsList,
  onSubmit,
  isLoading,
}) => {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dark={false} className="max-w-md">
        <DialogHeader>
          <DialogTitle>Transfer Employee (Area C)</DialogTitle>
          <DialogDescription>
            Transferring{" "}
            <strong>
              {employee?.firstName} {employee?.lastName}
            </strong>{" "}
            ({employee?.employeeCode}). Historical daily attendance records retain their original branch and department.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4 pt-2">
          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              Target Branch *
            </label>
            <select
              value={transferData.branchId}
              onChange={(e) => {
                const bId = e.target.value;
                const availableDepts = departmentsList.filter((d) => d.branchId === bId);
                onDataChange({
                  ...transferData,
                  branchId: bId,
                  departmentId: availableDepts[0]?.id || "",
                });
              }}
              className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-xs rounded-lg px-3 py-2 font-medium"
              required
            >
              {branchesList.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              Target Department * (Belongs to Branch)
            </label>
            <select
              value={transferData.departmentId}
              onChange={(e) => onDataChange({ ...transferData, departmentId: e.target.value })}
              className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-xs rounded-lg px-3 py-2 font-medium"
              required
            >
              {departmentsList
                .filter((d) => d.branchId === transferData.branchId)
                .map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              Target Designation
            </label>
            <select
              value={transferData.designationId}
              onChange={(e) => onDataChange({ ...transferData, designationId: e.target.value })}
              className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-xs rounded-lg px-3 py-2 font-medium"
            >
              <option value="">Keep / No Designation</option>
              {designationsList.map((des) => (
                <option key={des.id} value={des.id}>
                  {des.name}
                </option>
              ))}
            </select>
          </div>

          <p className="text-[11px] text-amber-800 bg-amber-50 p-2.5 rounded-lg border border-amber-200/80 leading-relaxed">
            <strong>HOD Safety Rule:</strong> If this employee is currently a Department Head (HOD), the transfer will be refused until the HOD role is reassigned.
          </p>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <Button
              variant="outline"
              size="sm"
              type="button"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button variant="primary" size="sm" type="submit" disabled={isLoading}>
              {isLoading ? "Processing Transfer..." : "Confirm Transfer"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

