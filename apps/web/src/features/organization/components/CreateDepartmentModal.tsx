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
import type { BranchItem } from "../services/organization.service";

interface CreateDepartmentModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  deptData: {
    name: string;
    branchId: string;
  };
  onDataChange: (data: { name: string; branchId: string }) => void;
  branchesList: BranchItem[];
  onSubmit: (e: React.FormEvent) => void;
  isLoading: boolean;
}

export const CreateDepartmentModal: React.FC<CreateDepartmentModalProps> = ({
  open,
  onOpenChange,
  deptData,
  onDataChange,
  branchesList,
  onSubmit,
  isLoading,
}) => {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dark={false} className="max-w-md">
        <DialogHeader>
          <DialogTitle>Create Department (Area A)</DialogTitle>
          <DialogDescription>
            Departments are unique per branch. HOD is left empty initially until employees are created.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4 pt-2">
          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              Select Branch *
            </label>
            <select
              value={deptData.branchId}
              onChange={(e) => onDataChange({ ...deptData, branchId: e.target.value })}
              className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-xs rounded-lg px-3 py-2 font-medium"
              required
            >
              <option value="">Select Target Branch...</option>
              {branchesList.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              Department Name *
            </label>
            <Input
              value={deptData.name}
              onChange={(e) => onDataChange({ ...deptData, name: e.target.value })}
              placeholder="e.g. Information Security & Compliance"
              required
            />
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
            <Button variant="primary" size="sm" type="submit" disabled={isLoading}>
              {isLoading ? "Saving..." : "Create Department"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

