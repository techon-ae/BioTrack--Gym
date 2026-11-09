import React, { useMemo } from "react";
import { Combobox, FormField, MultiSelect, Select, type ComboboxOption } from "@biometric/ui";
import type { MessageOptions } from "../services/messages.service";
import {
  filterDepartments,
  filterDesignations,
  pruneSelections,
  type MessageFormState,
} from "../hooks/useMessages";

interface RecipientFieldsProps {
  form: MessageFormState;
  onChange: (form: MessageFormState) => void;
  options: MessageOptions;
}

/** Server-side employee search state owned by useMessages. */
export interface EmployeePickerProps {
  results: ComboboxOption[];
  hasMore: boolean;
  isLoading: boolean;
  onSearchChange: (text: string) => void;
}

/**
 * PRIVATE: filters (branch, department, designation) narrow the search, then pick one
 * employee by typing a name or code. Results come from the server, 20 at a time.
 */
export const PrivateRecipientFields: React.FC<
  RecipientFieldsProps & { employeePicker: EmployeePickerProps }
> = ({ form, onChange, options, employeePicker }) => {
  const departments = useMemo(
    () => filterDepartments(options.departments, form.branchFilter ? [form.branchFilter] : []),
    [options.departments, form.branchFilter]
  );
  const designations = useMemo(
    () =>
      filterDesignations(
        options.designations,
        form.branchFilter ? [form.branchFilter] : [],
        form.departmentFilter ? [form.departmentFilter] : []
      ),
    [options.designations, form.branchFilter, form.departmentFilter]
  );

  // Changing a filter clears the choices below it (branch > department > designation > employee).
  const setFilter = (patch: Partial<MessageFormState>) =>
    onChange({ ...form, ...patch, employeeId: "", employeeLabel: "" });

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <FormField label="Branch" htmlFor="msg-branch">
          <Select
            id="msg-branch"
            value={form.branchFilter}
            onChange={(e) => setFilter({
                branchFilter: e.target.value,
                departmentFilter: "",
                designationFilter: "",
              })}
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
            onChange={(e) => setFilter({ departmentFilter: e.target.value, designationFilter: "" })}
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
            {designations.map((d) => (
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
        hint="Type a name or employee code."
      >
        <Combobox
          id="msg-employee"
          options={employeePicker.results}
          value={form.employeeId}
          selectedLabel={form.employeeLabel}
          onChange={(employeeId, option) =>
            onChange({ ...form, employeeId, employeeLabel: option?.label ?? "" })
          }
          onSearchChange={employeePicker.onSearchChange}
          isLoading={employeePicker.isLoading}
          placeholder="Search employees..."
          emptyText="No employees match."
          footer={
            employeePicker.hasMore
              ? "Showing the first 20 matches. Type or filter to narrow the search."
              : undefined
          }
        />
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
  const departments = useMemo(
    () => filterDepartments(options.departments, form.branchIds),
    [options.departments, form.branchIds]
  );
  const designations = useMemo(
    () => filterDesignations(options.designations, form.branchIds, form.departmentIds),
    [options.designations, form.branchIds, form.departmentIds]
  );

  return (
    <div className="space-y-3">
      <FormField label="Branches" hint="Every device in the chosen branches shows the message.">
        <MultiSelect
          options={options.branches.map((b) => ({ value: b.id, label: b.name }))}
          value={form.branchIds}
          onChange={(branchIds) => onChange(pruneSelections({ ...form, branchIds }, options))}
          emptyText="No active branches."
        />
      </FormField>
      <FormField
        label="Departments"
        hint={form.branchIds.length ? "Only departments in the chosen branches." : undefined}
      >
        <MultiSelect
          options={departments.map((d) => ({
            value: d.id,
            label: d.name,
            description: branchNames.get(d.branchId),
          }))}
          value={form.departmentIds}
          onChange={(departmentIds) =>
            onChange(pruneSelections({ ...form, departmentIds }, options))
          }
          emptyText="No active departments."
        />
      </FormField>
      <FormField label="Designations">
        <MultiSelect
          options={designations.map((d) => ({ value: d.id, label: d.name }))}
          value={form.designationIds}
          onChange={(designationIds) => onChange({ ...form, designationIds })}
          emptyText="No active designations."
        />
      </FormField>
    </div>
  );
};
