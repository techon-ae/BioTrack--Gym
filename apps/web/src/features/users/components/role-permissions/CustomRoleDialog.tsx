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
  RadioGroup,
  RadioGroupIndicator,
  RadioGroupItem,
} from "@biometric/ui";
import { CUSTOM_ROLE_BASES, ROLE_REACH, type CustomRoleBase, type CustomRoleItem } from "@biometric/shared";

interface CustomRoleDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Editing an existing role (name and description only); omit to add a new one. */
  role?: CustomRoleItem | null;
  isSaving: boolean;
  onSubmit: (data: { name: string; description: string; baseRole: CustomRoleBase }) => void;
}

/** Add a role, or rename one. The reach is chosen once, when the role is added. */
export const CustomRoleDialog: React.FC<CustomRoleDialogProps> = ({ open, onOpenChange, role, isSaving, onSubmit }) => {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [baseRole, setBaseRole] = useState<CustomRoleBase>("MANAGER");
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(role?.name ?? "");
    setDescription(role?.description ?? "");
    setBaseRole((role?.baseRole as CustomRoleBase) ?? "MANAGER");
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
              ? "The role's reach stays the same. Its permissions are changed on the page below."
              : "Name the role and choose whose data it can see. It starts with the permissions of that reach; adjust them after adding."}
          </DialogDescription>
        </DialogHeader>

        <form
          className="mt-4 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            setTouched(true);
            if (name.trim()) onSubmit({ name: name.trim(), description: description.trim(), baseRole });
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

          {!role && (
            <div>
              <p id="custom-role-reach" className="mb-2 text-sm font-medium text-slate-700">
                Whose data can it see?
              </p>
              <RadioGroup
                aria-labelledby="custom-role-reach"
                value={baseRole}
                onValueChange={(v) => setBaseRole(v as CustomRoleBase)}
                className="grid gap-2 sm:grid-cols-2"
              >
                {CUSTOM_ROLE_BASES.map((b) => (
                  <label
                    key={b}
                    className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3 has-[[data-state=checked]]:border-blue-500 has-[[data-state=checked]]:bg-blue-50/50"
                  >
                    <RadioGroupItem
                      value={b}
                      aria-label={ROLE_REACH[b].label}
                      className="mt-0.5 h-4 w-4 shrink-0 border border-slate-300 bg-white data-[state=checked]:border-blue-600"
                    >
                      <RadioGroupIndicator className="block h-2 w-2 rounded-full bg-blue-600" />
                    </RadioGroupItem>
                    <span>
                      <span className="block text-sm font-medium text-slate-900">{ROLE_REACH[b].label}</span>
                      <span className="block text-xs text-slate-500">{ROLE_REACH[b].hint}</span>
                    </span>
                  </label>
                ))}
              </RadioGroup>
              <p className="mt-2 text-xs text-slate-500">This cannot be changed later. Add another role if you need a different reach.</p>
            </div>
          )}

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
