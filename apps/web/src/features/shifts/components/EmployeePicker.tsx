import React, { useState } from "react";
import { X } from "lucide-react";
import { useEmployeeSearch } from "../hooks/useAssignments";
import type { EmployeeOption } from "../services/shifts.service";
import { selectClass } from "./shared";

interface Props {
  value: EmployeeOption | null;
  onChange: (employee: EmployeeOption | null) => void;
  placeholder?: string;
}

/** Type-ahead employee picker. Searches on the server, so it works for any company size. */
export const EmployeePicker: React.FC<Props> = ({
  value,
  onChange,
  placeholder = "Search by name or code...",
}) => {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const { data: options = [], isFetching } = useEmployeeSearch(open ? text : "");

  if (value) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-800">
        <span className="truncate">{value.name}</span>
        <button
          type="button"
          onClick={() => onChange(null)}
          aria-label="Clear employee"
          className="shrink-0 text-blue-600 hover:text-blue-900"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div>
      <input
        type="text"
        className={selectClass}
        value={text}
        placeholder={placeholder}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onChange={(e) => setText(e.target.value)}
      />
      {open && (
        <ul className="mt-1 max-h-48 overflow-y-auto rounded-lg border border-slate-200 bg-white text-xs shadow-xs">
          {options.map((o) => (
            <li key={o.id}>
              <button
                type="button"
                // mouse down fires before the input blurs, so the pick is not lost
                onMouseDown={(e) => {
                  e.preventDefault();
                  onChange(o);
                  setText("");
                  setOpen(false);
                }}
                className="w-full text-left px-3 py-2 font-medium text-slate-800 hover:bg-blue-50"
              >
                {o.name}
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
