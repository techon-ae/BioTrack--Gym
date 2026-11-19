import React from "react";
import { Badge } from "@biometric/ui";
import type { ActionFlags, PermissionModuleDef } from "@biometric/shared";
import { PermissionDropdown } from "./PermissionDropdown";

interface ModuleAccessRowProps {
  module: PermissionModuleDef;
  flags: ActionFlags;
  changed: boolean;
  locked: boolean;
  onChange: (flags: ActionFlags) => void;
}

export const ModuleAccessRow: React.FC<ModuleAccessRowProps> = ({ module, flags, changed, locked, onChange }) => (
  <li className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6 2xl:odd:border-r">
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold text-slate-900">{module.label}</span>
        {changed && <Badge variant="info">Unsaved change</Badge>}
        {!module.enforced && (
          <span title="This screen follows the setting, but the server does not check it yet.">
            <Badge variant="neutral">Screen only</Badge>
          </span>
        )}
      </div>
      <p className="mt-1 max-w-prose text-[13px] leading-relaxed text-slate-500">{module.description}</p>
    </div>
    <PermissionDropdown module={module} flags={flags} onChange={onChange} disabled={locked} />
  </li>
);
