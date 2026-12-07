import React, { useMemo, useState } from "react";
import { Combobox } from "@biometric/ui";
import { usePayrollEmployeeOptions } from "../hooks/usePayroll";

interface EmployeePickerProps {
  id: string;
  value: string;
  selectedLabel?: string;
  disabled?: boolean;
  onChange: (employeeId: string) => void;
}

const SHOWN = 30;

/** One person in the viewer's data access, searched by name, code or department. */
export const EmployeePicker: React.FC<EmployeePickerProps> = ({ id, value, selectedLabel, disabled, onChange }) => {
  const people = usePayrollEmployeeOptions(true);
  const [search, setSearch] = useState("");
  const matches = useMemo(() => {
    const text = search.trim().toLowerCase();
    return (people.data ?? []).filter((p) => !text || `${p.name} ${p.code} ${p.departmentName ?? ""}`.toLowerCase().includes(text));
  }, [people.data, search]);
  const chosen = people.data?.find((p) => p.id === value);
  return (
    <Combobox
      id={id}
      options={matches.slice(0, SHOWN).map((p) => ({ value: p.id, label: p.name, description: p.departmentName ? `${p.code}, ${p.departmentName}` : p.code }))}
      value={value}
      selectedLabel={chosen ? chosen.name : selectedLabel}
      onChange={(v) => onChange(v)}
      onSearchChange={setSearch}
      isLoading={people.isLoading}
      placeholder="Choose an employee"
      emptyText="Nobody found."
      footer={matches.length > SHOWN ? `Showing the first ${SHOWN}. Type to narrow the search.` : undefined}
      disabled={disabled}
    />
  );
};
