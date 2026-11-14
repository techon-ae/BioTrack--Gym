import React from "react";
import { FormDialog, FormField, FormSection, Input } from "@biometric/ui";
import type { BranchItem, DepartmentItem } from "../services/organization.service";

interface CreateDesignationModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  desigData: {
    name: string;
    departmentIds: string[];
    branchIds: string[];
  };
  onDataChange: (data: {
    name: string;
    departmentIds: string[];
    branchIds: string[];
  }) => void;
  branchesList: BranchItem[];
  departmentsList: DepartmentItem[];
  onSubmit: (e: React.FormEvent) => void;
  isLoading: boolean;
}

/** A box of checkboxes for picking several of a short list. */
const CheckList: React.FC<{
  items: { id: string; label: React.ReactNode }[];
  selected: string[];
  onChange: (selected: string[]) => void;
  maxHeight: string;
}> = ({ items, selected, onChange, maxHeight }) => (
  <div className={`space-y-1.5 p-2 bg-slate-50 border border-slate-200 rounded-lg overflow-y-auto ${maxHeight}`}>
    {items.map((item) => (
      <label key={item.id} className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
        <input
          type="checkbox"
          checked={selected.includes(item.id)}
          onChange={(e) => onChange(e.target.checked ? [...selected, item.id] : selected.filter((id) => id !== item.id))}
          className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
        />
        <span>{item.label}</span>
      </label>
    ))}
  </div>
);

export const CreateDesignationModal: React.FC<CreateDesignationModalProps> = ({
  open,
  onOpenChange,
  desigData,
  onDataChange,
  branchesList,
  departmentsList,
  onSubmit,
  isLoading,
}) => (
  <FormDialog
    open={open}
    onOpenChange={onOpenChange}
    size="md"
    title="Add designation"
    description="A job title. Choose the branches and departments that can use it; without any, nobody can be given it."
    onSubmit={onSubmit}
    submitLabel="Add designation"
    loadingLabel="Adding..."
    isLoading={isLoading}
  >
    <FormSection columns={1}>
      <FormField label="Designation Name" htmlFor="designation-name" required>
        <Input
          id="designation-name"
          value={desigData.name}
          onChange={(e) => onDataChange({ ...desigData, name: e.target.value })}
          placeholder="e.g. Lead Network Systems Architect"
          required
        />
      </FormField>
    </FormSection>

    <FormSection title="Where it can be used" columns={1}>
      <FormField label="Usable branches (at least 1)">
        <CheckList
          items={branchesList.map((b) => ({ id: b.id, label: b.name }))}
          selected={desigData.branchIds}
          onChange={(branchIds) => onDataChange({ ...desigData, branchIds })}
          maxHeight="max-h-36"
        />
      </FormField>
      <FormField label="Usable departments (at least 1)">
        <CheckList
          items={departmentsList.map((d) => ({
            id: d.id,
            label: (
              <>
                {d.name} <span className="text-slate-400">({d.branchName})</span>
              </>
            ),
          }))}
          selected={desigData.departmentIds}
          onChange={(departmentIds) => onDataChange({ ...desigData, departmentIds })}
          maxHeight="max-h-40"
        />
      </FormField>
    </FormSection>
  </FormDialog>
);
