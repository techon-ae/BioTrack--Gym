import React, { useMemo } from "react";
import { FormField, MultiSelect, Select } from "@biometric/ui";
import type { MessageOptions } from "../services/messages.service";
import { filterEmployees, type MessageFormState } from "../hooks/useMessages";

interface RecipientFieldsProps {
  form: MessageFormState;
  onChange: (form: MessageFormState) => void;
  options: MessageOptions;
}

/** PRIVATE: filters (branch, department, designation) narrow the list, then pick one employee. */
export const PrivateRecipientFields: React.FC<RecipientFieldsProps> = ({
  form,
  onChange,
  options,
}) => {
  const departments = useMemo(
    () =>
      form.branchFilter
        ? options.departments.filter((d) => d.branchId === form.branchFilter)
        : options.departments,
    [options.departments, form.branchFilter]
  );
  const employees = useMemo(() => filterEmployees(options.employees, form), [options.employees, form]);

  // Changing a filter clears the chosen employee, who may no longer match.
  const setFilter = (patch: Partial<MessageFormState>) =>
    onChange({ ...form, ...patch, employeeId: "" });

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <FormField label="Branch" htmlFor="msg-branch">
          <Select
            id="msg-branch"
            value={form.branchFilter}
            onChange={(e) => setFilter({ branchFilter: e.target.value, departmentFilter: "" })}
          >
            <option value="">All branches</option>
            {options.branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField label="Department" htmlFor="msg-department">
          <Select
            id="msg-department"
            value={form.departmentFilter}
            onChange={(e) => setFilter({ departmentFilter: e.target.value })}
          >
            <option value="">All departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField label="Designation" htmlFor="msg-designation">
          <Select
            id="msg-designation"
            value={form.designationFilter}
            onChange={(e) => setFilter({ designationFilter: e.target.value })}
          >
            <option value="">All designations</option>
            {options.designations.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </Select>
        </FormField>
      </div>

      <FormField
        label="Employee"
        htmlFor="msg-employee"
        required
        hint={`${employees.length} employee${employees.length === 1 ? "" : "s"} match the filters`}
      >
        <Select
          id="msg-employee"
          value={form.employeeId}
          onChange={(e) => onChange({ ...form, employeeId: e.target.value })}
        >
          <option value="">Select employee...</option>
          {employees.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name} ({e.employeeCode})
            </option>
          ))}
        </Select>
      </FormField>
    </div>
  );
};

/** PUBLIC: pick any mix of branches, departments and designations. */
export const PublicTargetFields: React.FC<RecipientFieldsProps> = ({ form, onChange, options }) => {
  const branchNames = useMemo(
    () => new Map(options.branches.map((b) => [b.id, b.name])),
    [options.branches]
  );

  return (
    <div className="space-y-3">
      <FormField label="Branches" hint="Every device in the chosen branches shows the message.">
        <MultiSelect
          options={options.branches.map((b) => ({ value: b.id, label: b.name }))}
          value={form.branchIds}
          onChange={(branchIds) => onChange({ ...form, branchIds })}
          emptyText="No active branches."
        />
      </FormField>
      <FormField label="Departments">
        <MultiSelect
          options={options.departments.map((d) => ({
            value: d.id,
            label: d.name,
            description: branchNames.get(d.branchId),
          }))}
          value={form.departmentIds}
          onChange={(departmentIds) => onChange({ ...form, departmentIds })}
          emptyText="No active departments."
        />
      </FormField>
      <FormField label="Designations">
        <MultiSelect
          options={options.designations.map((d) => ({ value: d.id, label: d.name }))}
          value={form.designationIds}
          onChange={(designationIds) => onChange({ ...form, designationIds })}
          emptyText="No active designations."
        />
      </FormField>
    </div>
  );
};
