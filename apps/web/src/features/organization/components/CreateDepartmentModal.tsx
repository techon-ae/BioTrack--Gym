import React from "react";
import { FormDialog, FormField, FormSection, Input, Select } from "@biometric/ui";
import { useOnlyBranch } from "@/lib/useOnlyBranch";
import type { BranchItem } from "../services/organization.service";
import { tr } from "@/i18n";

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
    title={tr("Add department")}
    description={tr("Each branch can have one department of each name. You can choose who leads it once it has members.")}
    onSubmit={onSubmit}
    submitLabel={tr("Add department")}
    loadingLabel={tr("Adding...")}
    isLoading={isLoading}
  >
    <FormSection columns={1}>
      <Select label={tr("Branch *")} value={deptData.branchId} required onChange={(e) => onDataChange({ ...deptData, branchId: e.target.value })}>
        <option value="">{tr("Select target branch...")}</option>
        {branchesList.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </Select>
      <FormField label={tr("Department Name")} htmlFor="department-name" required>
        <Input
          id="department-name"
          value={deptData.name}
          onChange={(e) => onDataChange({ ...deptData, name: e.target.value })}
          placeholder={tr("e.g. Information Security & Compliance")}
          required
        />
      </FormField>
    </FormSection>
  </FormDialog>
  );
};
