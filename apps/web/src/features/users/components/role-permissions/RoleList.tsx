import React, { useMemo, useState } from "react";
import { Lock, Plus, Search, Select, cn } from "@biometric/ui";
import type { RoleKey } from "../../hooks/useRolePermissions";
import { tr } from "@/i18n";

export interface RoleTab {
  key: RoleKey;
  label: string;
  locked: boolean;
  /** Company-made role (listed under "Your roles"). */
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

const SEARCH_FROM = 7;
/** Company roles shown before "Show more". */
const CUSTOM_PAGE = 5;

/**
 * Every role in one list: the built-in ones, then the company's own. Stays readable with
 * dozens of roles (search, grouped, scrolls on its own). On a phone it becomes a dropdown.
 */
export const RoleList: React.FC<RoleListProps> = ({ tabs, selected, onSelect, onAdd }) => {
  const [query, setQuery] = useState("");
  const [customShown, setCustomShown] = useState(CUSTOM_PAGE);
  const q = query.trim().toLowerCase();
  const shown = useMemo(
    () => (q ? tabs.filter((t) => [t.label, tr(t.label)].some((text) => text.toLowerCase().includes(q))) : tabs),
    [tabs, q]
  );
  const groups = [
    { title: tr("Built-in roles"), items: shown.filter((t) => !t.custom) },
    { title: tr("Your roles"), items: shown.filter((t) => t.custom) },
  ].filter((g) => g.items.length > 0 || (g.title === tr("Your roles") && !q));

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
          <button
            type="button"
            onClick={onAdd}
            className="shrink-0 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-medium text-blue-700"
          >
            {tr("Add role")}
          </button>
        )}
      </div>

      {/* Desktop: a list that stays beside the permissions */}
      <nav
        aria-label={tr("Roles")}
        className="hidden max-h-[calc(100vh-9rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white lg:sticky lg:top-4 lg:flex"
      >
        <div className="space-y-2 border-b border-slate-100 p-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">{tr("Roles")}</h3>
            <span className="flex items-center gap-2">
              <span className="text-xs text-slate-500">{tabs.length}</span>
              {onAdd && (
                <button
                  type="button"
                  onClick={onAdd}
                  className="flex items-center gap-1 rounded-md bg-blue-600 px-2 py-1 text-xs font-medium text-white hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {tr("Add role")}
                </button>
              )}
            </span>
          </div>
          {tabs.length >= SEARCH_FROM && (
            <div className="relative">
              <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={tr("Find a role")}
                aria-label={tr("Find a role")}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 ps-8 pe-2 text-sm placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
          )}
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-2">
          {groups.map((g) => (
            <div key={g.title}>
              <p className="px-2 pb-1 text-xs font-medium text-slate-500">{g.title}</p>
              {g.items.length === 0 ? (
                <p className="px-2 py-2 text-xs text-slate-400">{tr("None yet. Use Add role above.")}</p>
              ) : (
                <ul className="space-y-0.5">
                  {(g.title === tr("Your roles") && !q ? g.items.slice(0, customShown) : g.items).map((t) => {
                    const on = t.key === selected;
                    return (
                      <li key={t.key}>
                        <button
                          type="button"
                          aria-current={on ? "true" : undefined}
                          onClick={() => onSelect(t.key)}
                          className={cn(
                            "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
                            on ? "bg-blue-50 text-blue-900" : "text-slate-700 hover:bg-slate-50"
                          )}
                        >
                          <span className={cn("h-6 w-1 shrink-0 rounded-full", on ? "bg-blue-600" : "bg-transparent")} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium">{tr(t.label)}</span>
                            {t.note && <span className="block truncate text-xs text-slate-500">{t.note}</span>}
                          </span>
                          {t.locked && <Lock className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-label={tr("Locked")} />}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
              {g.title === tr("Your roles") && !q && g.items.length > CUSTOM_PAGE && (
                <div className="flex items-center justify-between px-2.5 pt-1.5">
                  {customShown < g.items.length ? (
                    <button
                      type="button"
                      onClick={() => setCustomShown((n) => n + CUSTOM_PAGE)}
                      className="text-xs font-semibold text-blue-600 hover:text-blue-700"
                    >
                      {tr("Show more ({v})", { v: g.items.length - customShown })}
                    </button>
                  ) : (
                    <span />
                  )}
                  {customShown > CUSTOM_PAGE && (
                    <button type="button" onClick={() => setCustomShown(CUSTOM_PAGE)} className="text-xs font-medium text-slate-500 hover:text-slate-700">
                      {tr("Show less")}
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
          {q && shown.length === 0 && <p className="px-2 py-3 text-sm text-slate-500">{tr("No role matches.")}</p>}
        </div>

      </nav>
    </>
  );
};
