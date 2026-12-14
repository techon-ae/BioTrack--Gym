import React from "react";
import { FormDialog, FormField, FormSection, Input, Select, DatePicker } from "@biometric/ui";
import type { BranchItem, DepartmentItem, DesignationItem } from "../../organization/services/organization.service";
import { useOnlyBranch } from "@/lib/useOnlyBranch";
import { EmployeePhotoField } from "./EmployeePhotoField";
import {
  BirthdayField,
  CardField,
  GenderField,
  MobileField,
  PassportField,
  PrivilegeField,
  type EmployeeProfileValues,
} from "./EmployeeProfileFields";

interface RegisterEmployeeModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employeeData: EmployeeProfileValues & {
    employeeCode: string;
    devicePin: string;
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    branchId: string;
    departmentId: string;
    designationId: string;
    joinDate: string;
    status: "ACTIVE" | "INACTIVE";
  };
  onDataChange: (data: any) => void;
  /** The chosen photo (already shrunk), or null. */
  photo: Blob | null;
  onPhotoChange: (photo: Blob | null) => void;
  branchesList: BranchItem[];
  departmentsList: DepartmentItem[];
  designationsList: DesignationItem[];
  onSubmit: (e: React.FormEvent) => void;
  isLoading: boolean;
}

export const RegisterEmployeeModal: React.FC<RegisterEmployeeModalProps> = ({
  open,
  onOpenChange,
  employeeData,
  onDataChange,
  photo,
  onPhotoChange,
  branchesList,
  departmentsList,
  designationsList,
  onSubmit,
  isLoading,
}) => {
  const set = (patch: Partial<typeof employeeData>) => onDataChange({ ...employeeData, ...patch });
  useOnlyBranch(open, branchesList, employeeData.branchId, (branchId) => {
    const firstDepartment = departmentsList.find((d) => d.branchId === branchId);
    set({ branchId, departmentId: firstDepartment?.id ?? "" });
  });

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Register employee"
      description="Add a person to your payroll. Punches already made with their User ID on or after the join date are linked to them automatically."
      size="xl"
      onSubmit={onSubmit}
      submitLabel="Register employee"
      loadingLabel="Registering..."
      isLoading={isLoading}
      footerNote={
        <>
          Punches with User ID <span className="font-mono font-bold text-slate-700">{employeeData.devicePin || "..."}</span> from{" "}
          {employeeData.joinDate || "the join date"} on are linked to this person.
        </>
      }
    >
      <FormSection title="Identity">
        <EmployeePhotoField photo={photo} onChange={onPhotoChange} />
        {/* One number: the employee code, and the ID the person is enrolled under on the device. */}
        <FormField label="User ID" htmlFor="register-user-id" required hint="The ID the person is enrolled under on the device.">
          <Input
            id="register-user-id"
            value={employeeData.devicePin}
            maxLength={20}
            onChange={(e) => {
              const userId = e.target.value.trim();
              set({ devicePin: userId, employeeCode: userId });
            }}
          />
        </FormField>
      </FormSection>

      <FormSection title="Personal">
        <FormField label="First Name" htmlFor="register-first-name" required>
          <Input
            id="register-first-name"
            value={employeeData.firstName}
            onChange={(e) => set({ firstName: e.target.value })}
            placeholder="e.g. Liam"
            required
          />
        </FormField>
        <FormField label="Last Name" htmlFor="register-last-name">
          <Input id="register-last-name" value={employeeData.lastName} onChange={(e) => set({ lastName: e.target.value })} placeholder="e.g. Vance" />
        </FormField>
        <GenderField values={employeeData} onChange={set} />
        <BirthdayField values={employeeData} onChange={set} />
        <PassportField values={employeeData} onChange={set} />
      </FormSection>

      <FormSection title="Contact">
        <FormField label="Work Email" htmlFor="register-email">
          <Input
            id="register-email"
            type="email"
            value={employeeData.email}
            onChange={(e) => set({ email: e.target.value })}
            placeholder="liam.vance@mphasis.com"
          />
        </FormField>
        <FormField label="Phone" htmlFor="register-phone">
          <Input id="register-phone" value={employeeData.phone} onChange={(e) => set({ phone: e.target.value })} placeholder="+91 98765 00000" />
        </FormField>
        <MobileField values={employeeData} onChange={set} />
      </FormSection>

      <FormSection title="Work">
        <Select
          label="Branch *"
          value={employeeData.branchId}
          required
          onChange={(e) => {
            const branchId = e.target.value;
            const firstDepartment = departmentsList.find((d) => d.branchId === branchId);
            set({ branchId, departmentId: firstDepartment?.id ?? "" });
          }}
        >
          <option value="">Select branch...</option>
          {branchesList.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </Select>
        <Select
          label="Department *"
          value={employeeData.departmentId}
          required
          disabled={!employeeData.branchId}
          onChange={(e) => set({ departmentId: e.target.value })}
        >
          <option value="">{employeeData.branchId ? "Select department..." : "Pick a branch first"}</option>
          {departmentsList
            .filter((d) => d.branchId === employeeData.branchId)
            .map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
        </Select>
        <Select label="Designation (Job Title)" value={employeeData.designationId} onChange={(e) => set({ designationId: e.target.value })}>
          <option value="">No designation / assign later</option>
          {designationsList.map((des) => (
            <option key={des.id} value={des.id}>
              {des.name}
            </option>
          ))}
        </Select>
        <FormField label="Join Date" htmlFor="register-join-date">
          <DatePicker id="register-join-date" value={employeeData.joinDate} onChange={(v) => set({ joinDate: v })} />
        </FormField>
      </FormSection>

      <FormSection title="Device" hint="Used when the person is added to a terminal">
        <CardField values={employeeData} onChange={set} />
        <PrivilegeField values={employeeData} onChange={set} />
      </FormSection>
    </FormDialog>
  );
};
