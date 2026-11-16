import React, { useRef, useState } from "react";
import { Check, Search, X } from "lucide-react";
import { useEmployeeSearch, type PersonOption, type PersonSource } from "../hooks/useAssignments";
import type { EmployeeOption } from "../services/shifts.service";
import { Input, Popover, PopoverAnchor, PopoverContent } from "@biometric/ui";

interface SearchBoxProps {
  onPick: (employee: EmployeeOption) => void;
  /** Employees to hide from the results (already chosen). */
  excludeIds?: string[];
  placeholder: string;
  /** Where to search; the shift assignment people list by default. */
  source?: PersonSource;
}

/** Search input with a server-side result list (max 20). Works for any company size. */
const EmployeeSearchBox: React.FC<SearchBoxProps> = ({ onPick, excludeIds = [], placeholder, source }) => {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const { data, isFetching } = useEmployeeSearch(open ? text : "", source);
  const options = (data ?? []).filter((o) => !excludeIds.includes(o.id));

  return (
    <div>
      <Input
        type="text"
        value={text}
        placeholder={placeholder}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onChange={(e) => setText(e.target.value)}
      />
      {open && (
        <ul className="mt-1 max-h-48 overflow-y-auto rounded-lg border border-slate-200 bg-white text-xs shadow-xs">
          {options.map((o: PersonOption) => (
            <li key={o.id}>
              <button
                type="button"
                disabled={Boolean(o.unavailable)}
                // mouse down fires before the input blurs, so the pick is not lost
                onMouseDown={(e) => {
                  e.preventDefault();
                  if (o.unavailable) return;
                  onPick({ id: o.id, name: o.name });
                  setText("");
                }}
                className="w-full text-left px-3 py-2 hover:bg-blue-50 disabled:cursor-not-allowed disabled:hover:bg-transparent"
              >
                <span className={o.unavailable ? "font-medium text-slate-400" : "font-medium text-slate-800"}>{o.name}</span>
                {(o.unavailable ?? o.hint) && (
                  <span className={o.unavailable ? "block text-amber-700" : "block text-slate-500"}>
                    {o.unavailable ?? o.hint}
                  </span>
                )}
              </button>
            </li>
          ))}
          {options.length === 0 && (
            <li className="px-3 py-2 text-slate-400">{isFetching ? "Searching..." : "No matches."}</li>
          )}
        </ul>
      )}
    </div>
  );
};

const Chip: React.FC<{ label: string; onRemove?: () => void }> = ({ label, onRemove }) => (
  <span className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-800">
    <span className="truncate max-w-56">{label}</span>
    {onRemove && (
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${label}`}
        className="shrink-0 text-blue-600 hover:text-blue-900"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    )}
  </span>
);

interface SingleProps {
  value: EmployeeOption | null;
  onChange: (employee: EmployeeOption | null) => void;
  placeholder?: string;
}

/** Pick one employee. */
export const EmployeePicker: React.FC<SingleProps> = ({
  value,
  onChange,
  placeholder = "Search by name or code...",
}) =>
  value ? (
    <div className="flex">
      <Chip label={value.name} onRemove={() => onChange(null)} />
    </div>
  ) : (
    <EmployeeSearchBox onPick={onChange} placeholder={placeholder} />
  );

interface MultiProps {
  value: EmployeeOption[];
  onChange: (employees: EmployeeOption[]) => void;
  source?: PersonSource;
  disabled?: boolean;
}

/** How many people the list asks for at once. */
const LIST_LIMIT = 300;

/**
 * Pick several employees. The list opens under the search box with a checkbox per person, "Select all
 * shown" and "Clear"; what is chosen shows above as removable tags with a count. Searching narrows the
 * list on the server, so it works for any company size.
 */
export const EmployeeMultiPicker: React.FC<MultiProps> = ({ value, onChange, source, disabled }) => {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const { data, isFetching } = useEmployeeSearch(open ? text : "", source, LIST_LIMIT);
  const options = data ?? [];
  const chosen = new Set(value.map((v) => v.id));
  const pickable = options.filter((o) => !o.unavailable);
  const unpicked = pickable.filter((o) => !chosen.has(o.id));

  const toggle = (o: PersonOption) => {
    if (o.unavailable) return;
    onChange(chosen.has(o.id) ? value.filter((v) => v.id !== o.id) : [...value, { id: o.id, name: o.name }]);
  };

  return (
    <div className="space-y-2.5">
      {value.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-2.5">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700">{value.length} chosen</span>
            {!disabled && (
              <button type="button" onClick={() => onChange([])} className="font-medium text-slate-500 hover:text-slate-800">
                Clear all
              </button>
            )}
          </div>
          <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">
            {value.map((e) => (
              <Chip key={e.id} label={e.name} onRemove={disabled ? undefined : () => onChange(value.filter((v) => v.id !== e.id))} />
            ))}
          </div>
        </div>
      )}

      {!disabled && (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverAnchor asChild>
            <div ref={wrapRef} className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <Input
                type="text"
                value={text}
                placeholder="Search by name or code..."
                className="pl-9"
                onFocus={() => setOpen(true)}
                onClick={() => setOpen(true)}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setOpen(false);
                }}
              />
            </div>
          </PopoverAnchor>
          <PopoverContent
            align="start"
            className="w-[var(--radix-popover-trigger-width)] min-w-72 overflow-hidden rounded-2xl p-0"
            onOpenAutoFocus={(e) => e.preventDefault()}
            onInteractOutside={(e) => {
              if (wrapRef.current?.contains(e.target as Node)) e.preventDefault();
            }}
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-3 py-2 text-xs">
              <span className="text-slate-500">
                {isFetching && options.length === 0 ? "Searching..." : `${options.length}${options.length >= LIST_LIMIT ? "+" : ""} found`}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={unpicked.length === 0}
                  onClick={() => onChange([...value, ...unpicked.map((o) => ({ id: o.id, name: o.name }))])}
                  className="rounded-lg px-2 py-1 font-medium text-blue-700 hover:bg-blue-50 disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:bg-transparent"
                >
                  Select all shown
                </button>
                {value.length > 0 && (
                  <button type="button" onClick={() => onChange([])} className="rounded-lg px-2 py-1 font-medium text-slate-500 hover:bg-slate-100">
                    Clear
                  </button>
                )}
              </div>
            </div>
            <div className="max-h-64 overflow-y-auto p-1.5" role="listbox" aria-multiselectable="true">
              {options.map((o) => {
                const on = chosen.has(o.id);
                return (
                  <button
                    key={o.id}
                    type="button"
                    role="option"
                    aria-selected={on}
                    disabled={Boolean(o.unavailable)}
                    onClick={() => toggle(o)}
                    className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent"
                  >
                    <span
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${on ? "border-primary bg-primary text-white" : "border-slate-300"}`}
                      aria-hidden="true"
                    >
                      {on && <Check className="h-3 w-3" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-slate-800">{o.name}</span>
                      {(o.unavailable ?? o.hint) && (
                        <span className={`block text-xs ${o.unavailable ? "text-amber-700" : "text-slate-500"}`}>{o.unavailable ?? o.hint}</span>
                      )}
                    </span>
                  </button>
                );
              })}
              {options.length === 0 && <p className="px-3 py-4 text-center text-xs text-slate-400">{isFetching ? "Searching..." : "No matches."}</p>}
            </div>
            {options.length >= LIST_LIMIT && (
              <p className="border-t border-slate-100 px-3 py-2 text-[11px] text-slate-500">Showing the first {LIST_LIMIT}. Type to narrow the list.</p>
            )}
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
};
