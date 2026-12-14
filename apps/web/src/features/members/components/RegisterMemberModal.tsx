import React from "react";
import { FormDialog, FormField, FormSection, Input, Select, DatePicker } from "@biometric/ui";
import type { BranchItem, DepartmentItem, DesignationItem } from "../../organization/services/organization.service";
import { useOnlyBranch } from "@/lib/useOnlyBranch";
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

interface RegisterMemberModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  memberData: MemberProfileValues & {
    memberCode: string;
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

export const RegisterMemberModal: React.FC<RegisterMemberModalProps> = ({
  open,
  onOpenChange,
  memberData,
  onDataChange,
  photo,
  onPhotoChange,
  branchesList,
  departmentsList,
  designationsList,
  onSubmit,
  isLoading,
}) => {
  const set = (patch: Partial<typeof memberData>) => onDataChange({ ...memberData, ...patch });
  useOnlyBranch(open, branchesList, memberData.branchId, (branchId) => {
    const firstDepartment = departmentsList.find((d) => d.branchId === branchId);
    set({ branchId, departmentId: firstDepartment?.id ?? "" });
  });

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Register member"
      description="Add a person to your payroll. Punches already made with their User ID on or after the join date are linked to them automatically."
      size="xl"
      onSubmit={onSubmit}
      submitLabel="Register member"
      loadingLabel="Registering..."
      isLoading={isLoading}
      footerNote={
        <>
          Punches with User ID <span className="font-mono font-bold text-slate-700">{memberData.devicePin || "..."}</span> from{" "}
          {memberData.joinDate || "the join date"} on are linked to this person.
        </>
      }
    >
      <FormSection title="Identity">
        <MemberPhotoField photo={photo} onChange={onPhotoChange} />
        {/* One number: the member code, and the ID the person is enrolled under on the device. */}
        <FormField label="User ID" htmlFor="register-user-id" required hint="The ID the person is enrolled under on the device.">
          <Input
            id="register-user-id"
            value={memberData.devicePin}
            maxLength={20}
            onChange={(e) => {
              const userId = e.target.value.trim();
              set({ devicePin: userId, memberCode: userId });
            }}
          />
        </FormField>
      </FormSection>

      <FormSection title="Personal">
        <FormField label="First Name" htmlFor="register-first-name" required>
          <Input
            id="register-first-name"
            value={memberData.firstName}
            onChange={(e) => set({ firstName: e.target.value })}
            placeholder="e.g. Liam"
            required
          />
        </FormField>
        <FormField label="Last Name" htmlFor="register-last-name">
          <Input id="register-last-name" value={memberData.lastName} onChange={(e) => set({ lastName: e.target.value })} placeholder="e.g. Vance" />
        </FormField>
        <GenderField values={memberData} onChange={set} />
        <BirthdayField values={memberData} onChange={set} />
        <PassportField values={memberData} onChange={set} />
      </FormSection>

      <FormSection title="Contact">
        <FormField label="Work Email" htmlFor="register-email">
          <Input
            id="register-email"
            type="email"
            value={memberData.email}
            onChange={(e) => set({ email: e.target.value })}
            placeholder="liam.vance@mphasis.com"
          />
        </FormField>
        <FormField label="Phone" htmlFor="register-phone">
          <Input id="register-phone" value={memberData.phone} onChange={(e) => set({ phone: e.target.value })} placeholder="+91 98765 00000" />
        </FormField>
        <MobileField values={memberData} onChange={set} />
      </FormSection>

      <FormSection title="Work">
        <Select
          label="Branch *"
          value={memberData.branchId}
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
          value={memberData.departmentId}
          required
          disabled={!memberData.branchId}
          onChange={(e) => set({ departmentId: e.target.value })}
        >
          <option value="">{memberData.branchId ? "Select department..." : "Pick a branch first"}</option>
          {departmentsList
            .filter((d) => d.branchId === memberData.branchId)
            .map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
        </Select>
        <Select label="Designation (Job Title)" value={memberData.designationId} onChange={(e) => set({ designationId: e.target.value })}>
          <option value="">No designation / assign later</option>
          {designationsList.map((des) => (
            <option key={des.id} value={des.id}>
              {des.name}
            </option>
          ))}
        </Select>
        <FormField label="Join Date" htmlFor="register-join-date">
          <DatePicker id="register-join-date" value={memberData.joinDate} onChange={(v) => set({ joinDate: v })} />
        </FormField>
      </FormSection>

      <FormSection title="Device" hint="Used when the person is added to a terminal">
        <CardField values={memberData} onChange={set} />
        <PrivilegeField values={memberData} onChange={set} />
      </FormSection>
    </FormDialog>
  );
};
