import React from "react";
import { FormDialog, FormField, FormSection, Input, Select } from "@biometric/ui";
import { useOnlyBranch } from "@/lib/useOnlyBranch";
import type { BranchItem } from "../services/organization.service";

interface CreateDepartmentModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  deptData: {
    name: string;
    branchId: string;
  };
  onDataChange: (data: { name: string; branchId: string }) => void;
  branchesList: BranchItem[];
  onSubmit: (e: React.FormEvent) => void;
  isLoading: boolean;
}

export const CreateDepartmentModal: React.FC<CreateDepartmentModalProps> = ({
  open,
  onOpenChange,
  deptData,
  onDataChange,
  branchesList,
  onSubmit,
  isLoading,
}) => {
  useOnlyBranch(open, branchesList, deptData.branchId, (branchId) => onDataChange({ ...deptData, branchId }));
  return (
  <FormDialog
    open={open}
    onOpenChange={onOpenChange}
    size="sm"
    title="Add department"
    description="Each branch can have one department of each name. You can choose who leads it once it has employees."
    onSubmit={onSubmit}
    submitLabel="Add department"
    loadingLabel="Adding..."
    isLoading={isLoading}
  >
    <FormSection columns={1}>
      <Select label="Branch *" value={deptData.branchId} required onChange={(e) => onDataChange({ ...deptData, branchId: e.target.value })}>
        <option value="">Select target branch...</option>
        {branchesList.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </Select>
      <FormField label="Department Name" htmlFor="department-name" required>
        <Input
          id="department-name"
          value={deptData.name}
          onChange={(e) => onDataChange({ ...deptData, name: e.target.value })}
          placeholder="e.g. Information Security & Compliance"
          required
        />
      </FormField>
    </FormSection>
  </FormDialog>
  );
};
