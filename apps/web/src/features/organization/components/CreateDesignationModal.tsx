import React from "react";
import { FormDialog, FormField, FormSection, Input, MultiDropdown } from "@biometric/ui";
import { useOnlyBranch } from "@/lib/useOnlyBranch";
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

export const CreateDesignationModal: React.FC<CreateDesignationModalProps> = ({
  open,
  onOpenChange,
  desigData,
  onDataChange,
  branchesList,
  departmentsList,
  onSubmit,
  isLoading,
}) => {
  useOnlyBranch(open, branchesList, desigData.branchIds[0] ?? "", (branchId) => onDataChange({ ...desigData, branchIds: [branchId] }));
  return (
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
      <FormField label="Usable branches" htmlFor="designation-branches" required>
        <MultiDropdown
          id="designation-branches"
          placeholder="Choose branches"
          aria-label="Branches that can use this designation"
          value={desigData.branchIds}
          onChange={(branchIds) => onDataChange({ ...desigData, branchIds })}
          options={branchesList.map((b) => ({ value: b.id, label: b.name }))}
        />
      </FormField>
      <FormField label="Usable departments" htmlFor="designation-departments" required>
        <MultiDropdown
          id="designation-departments"
          placeholder="Choose departments"
          aria-label="Departments that can use this designation"
          value={desigData.departmentIds}
          onChange={(departmentIds) => onDataChange({ ...desigData, departmentIds })}
          options={departmentsList.map((d) => ({ value: d.id, label: d.name, description: d.branchName }))}
        />
      </FormField>
    </FormSection>
  </FormDialog>
  );
};
