import React from "react";
import {
  Button,
  Check,
  ChevronDown,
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
import { AccessMeter } from "./AccessMeter";
import { tr } from "@/i18n";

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

/** One dropdown per module: quick choices on top, then Read / Create / Update / Delete checkboxes. */
export const PermissionDropdown: React.FC<PermissionDropdownProps> = ({ module, flags, onChange, disabled }) => {
  const toggle = (action: CrudAction, checked: boolean) => {
    if (action === "read" && !checked) {
      onChange(noAccess());
      return;
    }
    onChange({ ...flags, [action]: checked });
  };

  const actions = module.viewOnly ? (["read"] as CrudAction[]) : ACTION_ORDER;
  const choices = module.viewOnly ? QUICK_CHOICES.filter((c) => c.make !== fullAccess) : QUICK_CHOICES;

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild disabled={disabled}>
        <Button
          variant="outline"
          size="sm"
          disabled={disabled}
          aria-label={tr("{label} access: {v}", { label: tr(module.label), v: tr(summarizeAccess(flags)) })}
          className="w-full shrink-0 justify-between gap-3 bg-white text-xs font-semibold text-slate-700 sm:w-56"
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <AccessMeter flags={flags} className="shrink-0" />
            <span className="truncate">{tr(summarizeAccess(flags))}</span>
          </span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side="bottom"
        align="end"
        sideOffset={6}
        collisionPadding={16}
        className="max-h-(--radix-dropdown-menu-content-available-height) w-72 overflow-y-auto"
      >
        <DropdownMenuLabel>{tr("Quick choice")}</DropdownMenuLabel>
        {choices.map((choice) => {
          const next = choice.make();
          const current = summarizeAccess(next) === summarizeAccess(flags);
          return (
            <DropdownMenuItem
              key={tr(choice.label)}
              className="justify-between font-medium"
              onSelect={(event) => {
                event.preventDefault();
                onChange(next);
              }}
            >
              {tr(choice.label)}
              {current && <Check className="h-4 w-4 text-blue-600" aria-label={tr("Current choice")} />}
            </DropdownMenuItem>
          );
        })}
        <DropdownMenuSeparator />
        <DropdownMenuLabel>{tr("Or pick exactly what is allowed")}</DropdownMenuLabel>
        {actions.map((action) => (
          <DropdownMenuCheckboxItem
            key={action}
            checked={flags[action]}
            onSelect={(event) => event.preventDefault()}
            onCheckedChange={(checked) => toggle(action, checked === true)}
          >
            <span className="block font-semibold text-slate-800">{tr(ACTION_TITLE[action])}</span>
            <span className="block text-[11px] text-slate-500">{tr(module.hints[action])}</span>
          </DropdownMenuCheckboxItem>
        ))}
        {!module.viewOnly && (
          <>
            <DropdownMenuSeparator />
            <p className="px-2.5 pb-1.5 pt-0.5 text-[11px] text-slate-500">
              {tr("Create, Update and Delete always include Read.")}
            </p>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
