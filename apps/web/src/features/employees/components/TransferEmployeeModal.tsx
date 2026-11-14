import React from "react";
import { FormDialog, FormSection, Select } from "@biometric/ui";
import type { EmployeeRecord } from "@biometric/shared";
import type { BranchItem, DepartmentItem, DesignationItem } from "../../organization/services/organization.service";

interface TransferEmployeeModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employee: EmployeeRecord | null;
  transferData: {
    branchId: string;
    departmentId: string;
    designationId: string;
  };
  onDataChange: (data: { branchId: string; departmentId: string; designationId: string }) => void;
  branchesList: BranchItem[];
  departmentsList: DepartmentItem[];
  designationsList: DesignationItem[];
  onSubmit: (e: React.FormEvent) => void;
  isLoading: boolean;
}

export const TransferEmployeeModal: React.FC<TransferEmployeeModalProps> = ({
  open,
  onOpenChange,
  employee,
  transferData,
  onDataChange,
  branchesList,
  departmentsList,
  designationsList,
  onSubmit,
  isLoading,
}) => (
  <FormDialog
    open={open}
    onOpenChange={onOpenChange}
    size="sm"
    title="Transfer employee"
    description={
      <>
        Transferring{" "}
        <strong>
          {employee?.firstName} {employee?.lastName}
        </strong>{" "}
        ({employee?.employeeCode}). Past attendance stays under the old branch and department.
      </>
    }
    onSubmit={onSubmit}
    submitLabel="Transfer employee"
    loadingLabel="Transferring..."
    isLoading={isLoading}
  >
    <FormSection columns={1}>
      <Select
        label="Target Branch *"
        value={transferData.branchId}
        required
        onChange={(e) => {
          const branchId = e.target.value;
          const firstDepartment = departmentsList.find((d) => d.branchId === branchId);
          onDataChange({ ...transferData, branchId, departmentId: firstDepartment?.id ?? "" });
        }}
      >
        {branchesList.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </Select>

      <Select
        label="Target Department *"
        value={transferData.departmentId}
        required
        onChange={(e) => onDataChange({ ...transferData, departmentId: e.target.value })}
      >
        {departmentsList
          .filter((d) => d.branchId === transferData.branchId)
          .map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
      </Select>

      <Select
        label="Target Designation"
        value={transferData.designationId}
        onChange={(e) => onDataChange({ ...transferData, designationId: e.target.value })}
      >
        <option value="">Keep / No Designation</option>
        {designationsList.map((des) => (
          <option key={des.id} value={des.id}>
            {des.name}
          </option>
        ))}
      </Select>

      <p className="text-[11px] text-amber-800 bg-amber-50 p-2.5 rounded-lg border border-amber-200/80 leading-relaxed">
        <strong>HOD Safety Rule:</strong> If this employee is currently a Department Head (HOD), the transfer will be refused until the HOD role is
        reassigned.
      </p>
    </FormSection>
  </FormDialog>
);
