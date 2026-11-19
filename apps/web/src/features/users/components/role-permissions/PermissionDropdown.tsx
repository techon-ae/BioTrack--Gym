import React from "react";
import {
  Button,
  Check,
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@biometric/ui";
import {
  fullAccess,
  noAccess,
  readOnly,
  summarizeAccess,
  type ActionFlags,
  type CrudAction,
  type PermissionModuleDef,
} from "@biometric/shared";
import { SlidersHorizontal } from "lucide-react";

const ACTION_TITLE: Record<CrudAction, string> = {
  read: "Read",
  create: "Create",
  update: "Update",
  delete: "Delete",
};
const ACTION_ORDER: CrudAction[] = ["read", "create", "update", "delete"];
const QUICK_CHOICES = [
  { label: "No access", make: noAccess },
  { label: "View only", make: readOnly },
  { label: "Full access", make: fullAccess },
];

interface PermissionDropdownProps {
  module: PermissionModuleDef;
  flags: ActionFlags;
  onChange: (flags: ActionFlags) => void;
  disabled?: boolean;
}

/** Fine-tune menu for one module: Read / Create / Update / Delete checkboxes. */
export const PermissionDropdown: React.FC<PermissionDropdownProps> = ({ module, flags, onChange, disabled }) => {
  const toggle = (action: CrudAction, checked: boolean) => {
    if (action === "read" && !checked) {
      onChange(noAccess());
      return;
    }
    onChange({ ...flags, [action]: checked });
  };

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild disabled={disabled}>
        <Button
          variant="ghost"
          size="sm"
          disabled={disabled}
          aria-label={`${module.label}: fine-tune what is allowed (now ${summarizeAccess(flags)})`}
          title="Fine-tune"
          className="h-8 w-8 shrink-0 p-0 text-ink-3 hover:text-ink"
        >
          <SlidersHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side="bottom"
        align="end"
        sideOffset={6}
        collisionPadding={16}
        className="max-h-(--radix-dropdown-menu-content-available-height) w-72 overflow-y-auto"
      >
        <DropdownMenuLabel>Quick choice</DropdownMenuLabel>
        {QUICK_CHOICES.map((choice) => {
          const next = choice.make();
          const current = summarizeAccess(next) === summarizeAccess(flags);
          return (
            <DropdownMenuItem
              key={choice.label}
              className="justify-between font-medium"
              onSelect={(event) => {
                event.preventDefault();
                onChange(next);
              }}
            >
              {choice.label}
              {current && <Check className="h-4 w-4 text-blue-600" aria-label="Current choice" />}
            </DropdownMenuItem>
          );
        })}
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Or pick exactly what is allowed</DropdownMenuLabel>
        {ACTION_ORDER.map((action) => (
          <DropdownMenuCheckboxItem
            key={action}
            checked={flags[action]}
            onSelect={(event) => event.preventDefault()}
            onCheckedChange={(checked) => toggle(action, checked === true)}
          >
            <span className="block font-semibold text-slate-800">{ACTION_TITLE[action]}</span>
            <span className="block text-[11px] text-slate-500">{module.hints[action]}</span>
          </DropdownMenuCheckboxItem>
        ))}
        <DropdownMenuSeparator />
        <p className="px-2.5 pb-1.5 pt-0.5 text-[11px] text-slate-500">
          Create, Update and Delete always include Read.
        </p>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
