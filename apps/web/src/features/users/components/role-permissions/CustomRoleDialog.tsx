import React, { useEffect, useState } from "react";
import { FormDialog, FormField, FormSection, Input } from "@biometric/ui";
import type { CustomRoleItem } from "@biometric/shared";
import { tr } from "@/i18n";

export interface CustomRoleFormData {
  name: string;
  description: string;
}

interface CustomRoleDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Editing an existing role (name and description only); omit to add a new one. */
  role?: CustomRoleItem | null;
  isSaving: boolean;
  onSubmit: (data: CustomRoleFormData) => void;
}

/**
 * Add a role, or rename one. A role says only what its holders can do; whose data
 * they see is chosen on each account.
 */
export const CustomRoleDialog: React.FC<CustomRoleDialogProps> = ({
  open,
  onOpenChange,
  role,
  isSaving,
  onSubmit,
}) => {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(role?.name ?? "");
    setDescription(role?.description ?? "");
    setTouched(false);
  }, [open, role]);

  const nameError = touched && !name.trim() ? tr("Give the role a name.") : undefined;

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      title={role ? tr("Rename {name}", { name: role.name }) : tr("Add a role")}
      description={
        role
          ? tr("Its permissions are changed on the page below.")
          : tr("Name the role, then tick what it can do in each module. Whose data each person sees is chosen on their account.")
      }
      onSubmit={(e) => {
        e.preventDefault();
        setTouched(true);
        if (name.trim()) onSubmit({ name: name.trim(), description: description.trim() });
      }}
      submitLabel={role ? tr("Save") : tr("Add role")}
      isLoading={isSaving}
    >
      <FormSection columns={1}>
        <FormField label={tr("Role name")} htmlFor="custom-role-name" required error={nameError}>
          <Input id="custom-role-name" value={name} maxLength={60} placeholder={tr("Shift Supervisor")} onChange={(e) => setName(e.target.value)} />
        </FormField>

        <FormField label={tr("What it is for")} htmlFor="custom-role-description" hint={tr("Optional, shown next to the role.")}>
          <Input
            id="custom-role-description"
            value={description}
            maxLength={200}
            placeholder={tr("Runs the night shift and approves its overtime")}
            onChange={(e) => setDescription(e.target.value)}
          />
        </FormField>
      </FormSection>
    </FormDialog>
  );
};
