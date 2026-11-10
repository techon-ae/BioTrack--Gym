import React from "react";
import { Lock, Plus } from "@biometric/ui";
import type { RoleKey } from "../../hooks/useRolePermissions";

export interface RoleTab {
  key: RoleKey;
  label: string;
  locked: boolean;
  /** Company-made role (shown after the built-in ones). */
  custom: boolean;
}

/** The row of roles to edit, built-in first, then the company's own, then "Add role". */
export const RoleTabs: React.FC<{
  tabs: RoleTab[];
  selected: RoleKey;
  onSelect: (key: RoleKey) => void;
  onAdd?: () => void;
}> = ({ tabs, selected, onSelect, onAdd }) => (
  <div
    role="tablist"
    aria-label="Roles"
    className="flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
  >
    {tabs.map((t, i) => {
      const isSelected = t.key === selected;
      const firstCustom = t.custom && !tabs[i - 1]?.custom;
      return (
        <React.Fragment key={t.key}>
          {firstCustom && <span className="mx-1 h-5 w-px shrink-0 bg-slate-300" aria-hidden="true" />}
          <button
            type="button"
            role="tab"
            aria-selected={isSelected}
            onClick={() => onSelect(t.key)}
            className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
              isSelected ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-200/70 hover:text-slate-900"
            }`}
          >
            {t.label}
            {t.locked && <Lock className={`h-3 w-3 ${isSelected ? "text-blue-100" : "text-slate-400"}`} aria-label="Locked" />}
          </button>
        </React.Fragment>
      );
    })}
    {onAdd && (
      <button
        type="button"
        onClick={onAdd}
        className="ml-1 flex shrink-0 items-center gap-1 rounded-lg border border-dashed border-slate-300 px-3 py-1.5 text-sm font-medium text-blue-700 hover:border-blue-400 hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
      >
        <Plus className="h-3.5 w-3.5" />
        Add role
      </button>
    )}
  </div>
);
