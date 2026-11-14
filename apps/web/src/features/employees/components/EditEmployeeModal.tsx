import React from "react";
import { Badge, FormDialog, FormField, FormSection, Input, Select } from "@biometric/ui";
import type { EmployeeRecord } from "@biometric/shared";
import { API_BASE_URL } from "@/lib/api-client";
import type { DesignationItem } from "../../organization/services/organization.service";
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

export interface EditEmployeeValues extends EmployeeProfileValues {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  designationId: string;
  joinDate: string;
}

interface EditEmployeeModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employee: EmployeeRecord | null;
  values: EditEmployeeValues;
  onValuesChange: (values: EditEmployeeValues) => void;
  photo: Blob | null;
  onPhotoChange: (photo: Blob | null) => void;
  removePhoto: boolean;
  onRemovePhoto: (remove: boolean) => void;
  designationsList: DesignationItem[];
  onSubmit: (e: React.FormEvent) => void;
  isLoading: boolean;
}

const STATUS_BADGE = {
  ACTIVE: { variant: "success", label: "Active" },
  INACTIVE: { variant: "warning", label: "Inactive" },
  TERMINATED: { variant: "danger", label: "Ended" },
} as const;

/** Changes an employee's details and photo. User ID, branch/department and employment status have their own actions. */
export const EditEmployeeModal: React.FC<EditEmployeeModalProps> = ({
  open,
  onOpenChange,
  employee,
  values,
  onValuesChange,
  photo,
  onPhotoChange,
  removePhoto,
  onRemovePhoto,
  designationsList,
  onSubmit,
  isLoading,
}) => {
  const set = (patch: Partial<EditEmployeeValues>) => onValuesChange({ ...values, ...patch });
  const existingUrl = employee?.photoUpdatedAt
    ? `${API_BASE_URL}/employees/${employee.id}/photo?v=${new Date(employee.photoUpdatedAt).getTime()}`
    : null;
  const status = employee ? STATUS_BADGE[employee.status] : null;

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={employee ? `${employee.firstName} ${employee.lastName ?? ""}`.trim() : "Edit employee"}
      badge={status && <Badge variant={status.variant}>{status.label}</Badge>}
      description={
        <>
          {employee?.branchName} · {employee?.departmentName}. Use Transfer to change branch or department, and the
          Biometric PINs page to change the User ID.
        </>
      }
      size="xl"
      onSubmit={onSubmit}
      submitLabel="Save changes"
      loadingLabel="Saving..."
      isLoading={isLoading}
      footerNote="Changes apply in the app. People already on a device keep what the device has."
    >
      <FormSection title="Identity" hint="Fixed: set when the person was registered">
        <EmployeePhotoField
          photo={photo}
          onChange={onPhotoChange}
          existingUrl={existingUrl}
          removeExisting={removePhoto}
          onRemoveExisting={onRemovePhoto}
        />
        <div className="space-y-3">
          <FormField label="Employee ID" htmlFor="edit-employee-code">
            <Input id="edit-employee-code" value={employee?.employeeCode ?? ""} disabled readOnly className="font-mono bg-slate-50" />
          </FormField>
          <FormField label="User ID (on the device)" htmlFor="edit-user-id">
            <Input id="edit-user-id" value={employee?.devicePin ?? ""} disabled readOnly className="font-mono bg-slate-50" />
          </FormField>
        </div>
      </FormSection>

      <FormSection title="Personal">
        <FormField label="First Name" htmlFor="edit-first-name" required>
          <Input id="edit-first-name" value={values.firstName} onChange={(e) => set({ firstName: e.target.value })} required />
        </FormField>
        <FormField label="Last Name" htmlFor="edit-last-name">
          <Input id="edit-last-name" value={values.lastName} onChange={(e) => set({ lastName: e.target.value })} />
        </FormField>
        <GenderField values={values} onChange={set} />
        <BirthdayField values={values} onChange={set} />
        <PassportField values={values} onChange={set} />
      </FormSection>

      <FormSection title="Contact">
        <FormField label="Work Email" htmlFor="edit-email">
          <Input id="edit-email" type="email" value={values.email} onChange={(e) => set({ email: e.target.value })} placeholder="name@company.com" />
        </FormField>
        <FormField label="Phone" htmlFor="edit-phone">
          <Input id="edit-phone" value={values.phone} onChange={(e) => set({ phone: e.target.value })} />
        </FormField>
        <MobileField values={values} onChange={set} />
      </FormSection>

      <FormSection title="Work">
        <Select label="Designation (Job Title)" value={values.designationId} onChange={(e) => set({ designationId: e.target.value })}>
          <option value="">No designation</option>
          {designationsList.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </Select>
        <FormField label="Join Date" htmlFor="edit-join-date">
          <Input id="edit-join-date" type="date" value={values.joinDate} onChange={(e) => set({ joinDate: e.target.value })} />
        </FormField>
      </FormSection>

      <FormSection title="Device" hint="Used when the person is added to a terminal">
        <CardField values={values} onChange={set} />
        <PrivilegeField values={values} onChange={set} />
      </FormSection>
    </FormDialog>
  );
};
