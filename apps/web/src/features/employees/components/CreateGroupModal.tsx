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

interface CreateGroupModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groupData: {
    name: string;
    description: string;
    memberIds: string[];
  };
  onDataChange: (data: { name: string; description: string; memberIds: string[] }) => void;
  employeesList: EmployeeRecord[];
  onSubmit: (e: React.FormEvent) => void;
  isLoading: boolean;
}

export const CreateGroupModal: React.FC<CreateGroupModalProps> = ({
  open,
  onOpenChange,
  groupData,
  onDataChange,
  employeesList,
  onSubmit,
  isLoading,
}) => {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dark={false} className="max-w-md max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Employee Group (Area C)</DialogTitle>
          <DialogDescription>
            Groups are free lists of employees used in rules, schedules, roster assignments, and reporting.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4 pt-2">
          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              Group Name *
            </label>
            <Input
              value={groupData.name}
              onChange={(e) => onDataChange({ ...groupData, name: e.target.value })}
              placeholder="e.g. Weekend Support Roster"
              required
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              Description
            </label>
            <Input
              value={groupData.description}
              onChange={(e) => onDataChange({ ...groupData, description: e.target.value })}
              placeholder="Brief summary of group purpose..."
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              Select Members ({groupData.memberIds.length} Selected)
            </label>
            <div className="space-y-1.5 p-2 bg-slate-50 border border-slate-200 rounded-lg max-h-48 overflow-y-auto">
              {employeesList
                .filter((e) => e.status !== "TERMINATED")
                .map((emp) => {
                  const isChecked = groupData.memberIds.includes(emp.id);
                  return (
                    <label
                      key={emp.id}
                      className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer p-1 hover:bg-white rounded transition-colors"
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={(e) => {
                          if (e.target.checked) {
                            onDataChange({
                              ...groupData,
                              memberIds: [...groupData.memberIds, emp.id],
                            });
                          } else {
                            onDataChange({
                              ...groupData,
                              memberIds: groupData.memberIds.filter((id) => id !== emp.id),
                            });
                          }
                        }}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      <span className="font-medium text-slate-800">
                        {emp.firstName} {emp.lastName || ""}
                      </span>
                      <span className="text-[11px] text-slate-400 font-mono">
                        ({emp.employeeCode})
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
              {isLoading ? "Saving..." : "Save Group"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

