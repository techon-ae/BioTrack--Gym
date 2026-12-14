import React from "react";
import { Badge, FormDialog, FormField, FormSection, Input, Select, DatePicker } from "@biometric/ui";
import type { MemberRecord } from "@biometric/shared";
import { API_BASE_URL } from "@/lib/api-client";
import type { DesignationItem } from "../../organization/services/organization.service";
import { MemberPhotoField } from "./MemberPhotoField";
import {
  BirthdayField,
  CardField,
  GenderField,
  MobileField,
  PassportField,
  PrivilegeField,
  type MemberProfileValues,
} from "./MemberProfileFields";

export interface EditMemberValues extends MemberProfileValues {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  designationId: string;
  joinDate: string;
}

interface EditMemberModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  member: MemberRecord | null;
  values: EditMemberValues;
  onValuesChange: (values: EditMemberValues) => void;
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

/** Changes a member's details and photo. User ID, branch/department and employment status have their own actions. */
export const EditMemberModal: React.FC<EditMemberModalProps> = ({
  open,
  onOpenChange,
  member,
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
  const set = (patch: Partial<EditMemberValues>) => onValuesChange({ ...values, ...patch });
  const existingUrl = member?.photoUpdatedAt
    ? `${API_BASE_URL}/members/${member.id}/photo?v=${new Date(member.photoUpdatedAt).getTime()}`
    : null;
  const status = member ? STATUS_BADGE[member.status] : null;

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={member ? `${member.firstName} ${member.lastName ?? ""}`.trim() : "Edit member"}
      badge={status && <Badge variant={status.variant}>{status.label}</Badge>}
      description={
        <>
          {member?.branchName} · {member?.departmentName}. Use Transfer to change branch or department.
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
        <MemberPhotoField
          photo={photo}
          onChange={onPhotoChange}
          existingUrl={existingUrl}
          removeExisting={removePhoto}
          onRemoveExisting={onRemovePhoto}
        />
        <div className="space-y-3">
          <FormField label="User ID" htmlFor="edit-member-code" hint="Set when the member was registered. It cannot be changed.">
            <Input id="edit-member-code" value={member?.memberCode ?? ""} disabled readOnly className="font-mono bg-slate-50" />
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
          <DatePicker id="edit-join-date" value={values.joinDate} onChange={(v) => set({ joinDate: v })} />
        </FormField>
      </FormSection>

      <FormSection title="Device" hint="Used when the person is added to a terminal">
        <CardField values={values} onChange={set} />
        <PrivilegeField values={values} onChange={set} />
      </FormSection>
    </FormDialog>
  );
};
