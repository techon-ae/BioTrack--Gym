import React, { useEffect, useState } from "react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
} from "@biometric/ui";
import type { CustomRoleItem } from "@biometric/shared";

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

  const nameError = touched && !name.trim() ? "Give the role a name." : undefined;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{role ? `Rename ${role.name}` : "Add a role"}</DialogTitle>
          <DialogDescription>
            {role
              ? "Its permissions are changed on the page below."
              : "Name the role, then tick what it can do in each module. Whose data each person sees is chosen on their account."}
          </DialogDescription>
        </DialogHeader>

        <form
          className="mt-4 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            setTouched(true);
            if (name.trim()) onSubmit({ name: name.trim(), description: description.trim() });
          }}
        >
          <FormField label="Role name" htmlFor="custom-role-name" required error={nameError}>
            <Input
              id="custom-role-name"
              value={name}
              maxLength={60}
              placeholder="Shift Supervisor"
              onChange={(e) => setName(e.target.value)}
            />
          </FormField>

          <FormField label="What it is for" htmlFor="custom-role-description" hint="Optional, shown next to the role.">
            <Input
              id="custom-role-description"
              value={description}
              maxLength={200}
              placeholder="Runs the night shift and approves its overtime"
              onChange={(e) => setDescription(e.target.value)}
            />
          </FormField>

          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" isLoading={isSaving}>
              {role ? "Save" : "Add role"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
