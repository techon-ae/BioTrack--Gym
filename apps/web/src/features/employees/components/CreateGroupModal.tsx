import React from "react";
import { FormDialog, FormField, FormSection, Input, MultiDropdown } from "@biometric/ui";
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

        <FormField label={`Members (${groupData.memberIds.length} selected)`} htmlFor="group-members">
          <MultiDropdown
            id="group-members"
            placeholder="Choose people"
            aria-label="Members of this group"
            value={groupData.memberIds}
            onChange={(memberIds) => onDataChange({ ...groupData, memberIds })}
            options={employeesList
              .filter((e) => e.status !== "TERMINATED")
              .map((emp) => ({
                value: emp.id,
                label: `${emp.firstName} ${emp.lastName || ""}`.trim(),
                description: emp.employeeCode,
              }))}
          />
        </FormField>
      </FormSection>
    </FormDialog>
  );
};
