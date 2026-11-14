import React from "react";
import { FormDialog, FormField, FormSection, Input } from "@biometric/ui";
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
  /** Editing an existing group rather than adding one. */
  isEdit: boolean;
}

export const CreateGroupModal: React.FC<CreateGroupModalProps> = ({
  open,
  onOpenChange,
  groupData,
  onDataChange,
  employeesList,
  onSubmit,
  isLoading,
  isEdit,
}) => {
  const toggle = (id: string, checked: boolean) =>
    onDataChange({
      ...groupData,
      memberIds: checked ? [...groupData.memberIds, id] : groupData.memberIds.filter((m) => m !== id),
    });

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title={isEdit ? "Edit group" : "Add group"}
      description="A named list of people from any department. Use it to give a shift or rule to everyone in it at once."
      onSubmit={onSubmit}
      submitLabel={isEdit ? "Save changes" : "Add group"}
      loadingLabel="Saving..."
      isLoading={isLoading}
    >
      <FormSection columns={1}>
        <FormField label="Group Name" htmlFor="group-name" required>
          <Input
            id="group-name"
            value={groupData.name}
            onChange={(e) => onDataChange({ ...groupData, name: e.target.value })}
            placeholder="e.g. Weekend Support Roster"
            required
          />
        </FormField>

        <FormField label="Description" htmlFor="group-description">
          <Input
            id="group-description"
            value={groupData.description}
            onChange={(e) => onDataChange({ ...groupData, description: e.target.value })}
            placeholder="Brief summary of group purpose..."
          />
        </FormField>

        <FormField label={`Members (${groupData.memberIds.length} selected)`}>
          <div className="space-y-1.5 p-2 bg-slate-50 border border-slate-200 rounded-lg max-h-56 overflow-y-auto">
            {employeesList
              .filter((e) => e.status !== "TERMINATED")
              .map((emp) => (
                <label
                  key={emp.id}
                  className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer p-1 hover:bg-white rounded transition-colors"
                >
                  <input
                    type="checkbox"
                    checked={groupData.memberIds.includes(emp.id)}
                    onChange={(e) => toggle(emp.id, e.target.checked)}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span className="font-medium text-slate-800">
                    {emp.firstName} {emp.lastName || ""}
                  </span>
                  <span className="text-[11px] text-slate-400 font-mono">({emp.employeeCode})</span>
                </label>
              ))}
          </div>
        </FormField>
      </FormSection>
    </FormDialog>
  );
};
