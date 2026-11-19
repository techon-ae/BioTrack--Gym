import React from "react";
import { Badge, ToggleGroup, ToggleGroupItem } from "@biometric/ui";
import { fullAccess, noAccess, readOnly, summarizeAccess, type ActionFlags, type PermissionModuleDef } from "@biometric/shared";
import { PermissionDropdown } from "./PermissionDropdown";

interface ModuleAccessRowProps {
  module: PermissionModuleDef;
  flags: ActionFlags;
  changed: boolean;
  locked: boolean;
  onChange: (flags: ActionFlags) => void;
}

const CHOICES = [
  { value: "No access", make: noAccess },
  { value: "View only", make: readOnly },
  { value: "Full access", make: fullAccess },
];

/** One module: its name and a three-way choice. "Fine-tune" opens the four separate rights for the rare in-between case. */
export const ModuleAccessRow: React.FC<ModuleAccessRowProps> = ({ module, flags, changed, locked, onChange }) => {
  const summary = summarizeAccess(flags);
  const custom = !CHOICES.some((c) => c.value === summary);
  return (
    <li className="flex flex-col gap-2 border-b border-line px-5 py-3 last:border-b-0 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-ink">{module.label}</span>
          {changed && <Badge variant="info">Unsaved</Badge>}
          {!module.enforced && (
            <span title="This screen follows the setting, but the server does not check it yet.">
              <Badge variant="neutral">Screen only</Badge>
            </span>
          )}
        </div>
        <p className="mt-0.5 text-xs text-ink-3">{module.description}</p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {custom && <span className="max-w-40 truncate text-xs font-medium text-primary">{summary}</span>}
        <ToggleGroup
          type="single"
          value={custom ? "" : summary}
          disabled={locked}
          aria-label={`${module.label} access`}
          onValueChange={(value) => {
            const choice = CHOICES.find((c) => c.value === value);
            if (choice) onChange(choice.make());
          }}
        >
          {CHOICES.map((c) => (
            <ToggleGroupItem
              key={c.value}
              value={c.value}
              className="px-3 py-1.5 data-[state=on]:border-primary data-[state=on]:bg-primary-soft data-[state=on]:font-semibold data-[state=on]:text-primary"
            >
              {c.value}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <PermissionDropdown module={module} flags={flags} onChange={onChange} disabled={locked} />
      </div>
    </li>
  );
};
