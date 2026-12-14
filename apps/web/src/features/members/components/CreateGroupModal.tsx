import React from "react";
import { FormDialog, FormField, FormSection, Input, MultiDropdown } from "@biometric/ui";
import type { MemberRecord } from "@biometric/shared";
import { tr } from "@/i18n";

interface CreateGroupModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groupData: {
    name: string;
    description: string;
    memberIds: string[];
  };
  onDataChange: (data: { name: string; description: string; memberIds: string[] }) => void;
  membersList: MemberRecord[];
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
  membersList,
  onSubmit,
  isLoading,
  isEdit,
}) => {
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title={isEdit ? tr("Edit group") : tr("Add group")}
      description={tr("A named list of people from any department. Use it to give a shift or rule to everyone in it at once.")}
      onSubmit={onSubmit}
      submitLabel={isEdit ? tr("Save changes") : tr("Add group")}
      loadingLabel={tr("Saving...")}
      isLoading={isLoading}
    >
      <FormSection columns={1}>
        <FormField label={tr("Group Name")} htmlFor="group-name" required>
          <Input
            id="group-name"
            value={groupData.name}
            onChange={(e) => onDataChange({ ...groupData, name: e.target.value })}
            placeholder={tr("e.g. Weekend Support Roster")}
            required
          />
        </FormField>

        <FormField label={tr("Description")} htmlFor="group-description">
          <Input
            id="group-description"
            value={groupData.description}
            onChange={(e) => onDataChange({ ...groupData, description: e.target.value })}
            placeholder={tr("Brief summary of group purpose...")}
          />
        </FormField>

        <FormField label={tr("Members ({length} selected)", { length: groupData.memberIds.length })} htmlFor="group-members">
          <MultiDropdown
            id="group-members"
            placeholder={tr("Choose people")}
            aria-label={tr("Members of this group")}
            value={groupData.memberIds}
            onChange={(memberIds) => onDataChange({ ...groupData, memberIds })}
            options={membersList
              .filter((e) => e.status !== "TERMINATED")
              .map((emp) => ({
                value: emp.id,
                label: `${emp.firstName} ${emp.lastName || ""}`.trim(),
                description: emp.memberCode,
              }))}
          />
        </FormField>
      </FormSection>
    </FormDialog>
  );
};
