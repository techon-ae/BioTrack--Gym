import React, { useState } from "react";
import { X } from "lucide-react";
import { useEmployeeSearch } from "../hooks/useAssignments";
import type { EmployeeOption } from "../services/shifts.service";
import { selectClass } from "./shared";

interface SearchBoxProps {
  onPick: (employee: EmployeeOption) => void;
  /** Employees to hide from the results (already chosen). */
  excludeIds?: string[];
  placeholder: string;
}

/** Search input with a server-side result list (max 20). Works for any company size. */
const EmployeeSearchBox: React.FC<SearchBoxProps> = ({ onPick, excludeIds = [], placeholder }) => {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const { data, isFetching } = useEmployeeSearch(open ? text : "");
  const options = (data ?? []).filter((o) => !excludeIds.includes(o.id));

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
                  onPick(o);
                  setText("");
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

const Chip: React.FC<{ label: string; onRemove: () => void }> = ({ label, onRemove }) => (
  <span className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-800">
    <span className="truncate max-w-56">{label}</span>
    <button
      type="button"
      onClick={onRemove}
      aria-label={`Remove ${label}`}
      className="shrink-0 text-blue-600 hover:text-blue-900"
    >
      <X className="w-3.5 h-3.5" />
    </button>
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
}

/** Pick several employees; each shows as a removable chip. */
export const EmployeeMultiPicker: React.FC<MultiProps> = ({ value, onChange }) => (
  <div className="space-y-2">
    {value.length > 0 && (
      <div className="flex flex-wrap gap-1.5">
        {value.map((e) => (
          <Chip
            key={e.id}
            label={e.name}
            onRemove={() => onChange(value.filter((v) => v.id !== e.id))}
          />
        ))}
      </div>
    )}
    <EmployeeSearchBox
      onPick={(e) => onChange([...value, e])}
      excludeIds={value.map((v) => v.id)}
      placeholder="Search by name or code to add..."
    />
  </div>
);
