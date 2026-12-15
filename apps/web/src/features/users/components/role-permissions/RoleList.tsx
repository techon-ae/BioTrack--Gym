import React, { useMemo, useState } from "react";
import { Plus, Search, Select, cn } from "@biometric/ui";
import type { RoleKey } from "../../hooks/useRolePermissions";
import { tr } from "@/i18n";

export interface RoleTab {
  key: RoleKey;
  label: string;
  locked: boolean;
  /** Company-made role. Built-in (system) roles carry a "sys" tag instead. */
  custom: boolean;
  /** Small second line, e.g. "3 accounts". */
  note?: string;
}

interface RoleListProps {
  tabs: RoleTab[];
  selected: RoleKey;
  onSelect: (key: RoleKey) => void;
  onAdd?: () => void;
}

/** Search appears once the list is long enough to need it. */
const SEARCH_FROM = 8;

/**
 * Every role in one list: the system roles first (tagged "sys"), then the company's own, with a
 * dashed Add role button at the end. Scrolls on its own; on a phone it becomes a dropdown.
 */
export const RoleList: React.FC<RoleListProps> = ({ tabs, selected, onSelect, onAdd }) => {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = useMemo(
    () => (q ? tabs.filter((t) => [t.label, tr(t.label)].some((text) => text.toLowerCase().includes(q))) : tabs),
    [tabs, q]
  );

  return (
    <>
      {/* Phone: a plain dropdown */}
      <div className="flex items-center gap-2 lg:hidden">
        <Select aria-label={tr("Role")} value={selected} onChange={(e) => onSelect(e.target.value as RoleKey)} className="flex-1">
          {tabs.map((t) => (
            <option key={t.key} value={t.key}>
              {tr(t.label)}
            </option>
          ))}
        </Select>
        {onAdd && (
          <button type="button" onClick={onAdd} className="shrink-0 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-medium text-blue-700">
            {tr("Add role")}
          </button>
        )}
      </div>

      {/* Desktop: a list that stays beside the permissions */}
      <nav
        aria-label={tr("Roles")}
        className="hidden max-h-[calc(100vh-9rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 lg:sticky lg:top-4 lg:flex"
      >
        <div className="space-y-2 px-4 pb-2 pt-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">{tr("Roles")}</h3>
          {tabs.length >= SEARCH_FROM && (
            <div className="relative">
              <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={tr("Find a role")}
                aria-label={tr("Find a role")}
                className="w-full rounded-lg border border-slate-200 bg-white py-1.5 ps-8 pe-2 text-sm placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
          )}
        </div>

        <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto px-2 py-1">
          {shown.map((t) => {
            const on = t.key === selected;
            return (
              <li key={t.key}>
                <button
                  type="button"
                  aria-current={on ? "true" : undefined}
                  onClick={() => onSelect(t.key)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-xl px-3 py-3 text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
                    on ? "bg-white shadow-sm ring-1 ring-blue-200" : "hover:bg-white/70"
                  )}
                >
                  <span className="min-w-0 flex-1">
                    <span className={cn("block truncate text-[15px] font-semibold", on ? "text-blue-700" : "text-slate-900")}>{tr(t.label)}</span>
                    {t.note && <span className="block truncate text-xs text-slate-500">{t.note}</span>}
                  </span>
                  {!t.custom && (
                    <span
                      title={t.locked ? tr("System role, cannot be changed") : tr("System role")}
                      className="shrink-0 rounded-md bg-slate-200/80 px-2 py-0.5 text-xs font-medium text-slate-500"
                    >
                      {tr("sys")}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
          {q && shown.length === 0 && <li className="px-3 py-3 text-sm text-slate-500">{tr("No role matches.")}</li>}
        </ul>

        {onAdd && (
          <div className="p-3">
            <button
              type="button"
              onClick={onAdd}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 py-2.5 text-sm font-medium text-blue-600 transition-colors hover:border-blue-400 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <Plus className="h-4 w-4" />
              {tr("Add role")}
            </button>
          </div>
        )}
      </nav>
    </>
  );
};
