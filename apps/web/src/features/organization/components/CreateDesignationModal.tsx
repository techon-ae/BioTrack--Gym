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
import type { BranchItem, DepartmentItem } from "../services/organization.service";

interface CreateDesignationModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  desigData: {
    name: string;
    departmentIds: string[];
    branchIds: string[];
  };
  onDataChange: (data: {
    name: string;
    departmentIds: string[];
    branchIds: string[];
  }) => void;
  branchesList: BranchItem[];
  departmentsList: DepartmentItem[];
  onSubmit: (e: React.FormEvent) => void;
  isLoading: boolean;
}

export const CreateDesignationModal: React.FC<CreateDesignationModalProps> = ({
  open,
  onOpenChange,
  desigData,
  onDataChange,
  branchesList,
  departmentsList,
  onSubmit,
  isLoading,
}) => {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dark={false} className="max-w-md max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Create Designation (Job Title) (Area A)</DialogTitle>
          <DialogDescription>
            Safety Rule: A designation with no links cannot be given to anyone. Select which departments and branches it may be used in.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4 pt-2">
          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              Designation Name *
            </label>
            <Input
              value={desigData.name}
              onChange={(e) => onDataChange({ ...desigData, name: e.target.value })}
              placeholder="e.g. Lead Network Systems Architect"
              required
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              Select Usable Branches (At least 1)
            </label>
            <div className="space-y-1.5 p-2 bg-slate-50 border border-slate-200 rounded-lg max-h-32 overflow-y-auto">
              {branchesList.map((b) => {
                const isChecked = desigData.branchIds.includes(b.id);
                return (
                  <label
                    key={b.id}
                    className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={(e) => {
                        if (e.target.checked) {
                          onDataChange({
                            ...desigData,
                            branchIds: [...desigData.branchIds, b.id],
                          });
                        } else {
                          onDataChange({
                            ...desigData,
                            branchIds: desigData.branchIds.filter((id) => id !== b.id),
                          });
                        }
                      }}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>{b.name}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              Select Usable Departments (At least 1)
            </label>
            <div className="space-y-1.5 p-2 bg-slate-50 border border-slate-200 rounded-lg max-h-36 overflow-y-auto">
              {departmentsList.map((d) => {
                const isChecked = desigData.departmentIds.includes(d.id);
                return (
                  <label
                    key={d.id}
                    className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={(e) => {
                        if (e.target.checked) {
                          onDataChange({
                            ...desigData,
                            departmentIds: [...desigData.departmentIds, d.id],
                          });
                        } else {
                          onDataChange({
                            ...desigData,
                            departmentIds: desigData.departmentIds.filter((id) => id !== d.id),
                          });
                        }
                      }}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>
                      {d.name} <span className="text-slate-400">({d.branchName})</span>
                    </span>
                  </label>
                );
              })}
            </div>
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
              {isLoading ? "Creating..." : "Save Designation"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

