import React, { useState } from "react";
import { ListSearch } from "@biometric/ui";

/** Tick list with search and "select all", for the (small) department and group lists. */
export const TargetCheckList: React.FC<{
  options: { id: string; name: string }[];
  selected: string[];
  onChange: (ids: string[]) => void;
  /** Plural of what is listed: "departments", "groups". */
  noun: string;
}> = ({ options, selected, onChange, noun }) => {
  const [query, setQuery] = useState("");
  if (options.length === 0) return <p className="text-sm text-slate-500">No {noun} to choose from.</p>;
  const allSelected = selected.length === options.length;
  const q = query.trim().toLowerCase();
  const visible = q ? options.filter((o) => o.name.toLowerCase().includes(q)) : options;
  return (
    <div className="space-y-1.5">
      <ListSearch value={query} onValueChange={setQuery} />
      <div className="overflow-hidden rounded-lg border border-slate-200">
        <label className="flex cursor-pointer items-center gap-2.5 border-b border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700">
          <input
            type="checkbox"
            className="h-4 w-4 rounded border-slate-300 accent-blue-600"
            checked={allSelected}
            onChange={() => onChange(allSelected ? [] : options.map((o) => o.id))}
          />
          All {noun}
          <span className="ml-auto text-xs font-normal text-slate-500">
            {selected.length} of {options.length} chosen
          </span>
        </label>
        <div className="max-h-48 divide-y divide-slate-100 overflow-y-auto">
          {visible.length === 0 && <p className="px-3 py-3 text-xs text-slate-500">No match for "{query}".</p>}
          {visible.map((o) => (
            <label key={o.id} className="flex cursor-pointer items-center gap-2.5 px-3 py-2 text-sm text-slate-800 hover:bg-slate-50">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-slate-300 accent-blue-600"
                checked={selected.includes(o.id)}
                onChange={() => onChange(selected.includes(o.id) ? selected.filter((id) => id !== o.id) : [...selected, o.id])}
              />
              {o.name}
            </label>
          ))}
        </div>
      </div>
    </div>
  );
};
