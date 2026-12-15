import React, { useEffect, useState } from "react";
import { Badge, FormDialog, FormField, FormSection, Input, Select, DatePicker, Tabs, TabsContent, TabsList, TabsTrigger } from "@biometric/ui";
import { MemberMemberships } from "./MemberMemberships";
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
  ReferenceField,
  PrivilegeField,
  type MemberProfileValues,
} from "./MemberProfileFields";
import { useMemberRules } from "../hooks/useMemberRules";
import { tr } from "@/i18n";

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
  const rules = useMemberRules(open);
  const set = (patch: Partial<EditMemberValues>) => onValuesChange({ ...values, ...patch });
  const existingUrl = member?.photoUpdatedAt
    ? `${API_BASE_URL}/members/${member.id}/photo?v=${new Date(member.photoUpdatedAt).getTime()}`
    : null;
  const status = member ? STATUS_BADGE[member.status] : null;

  const [tab, setTab] = useState("profile");
  useEffect(() => {
    if (open) setTab("profile");
  }, [open]);

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={member ? `${member.firstName} ${member.lastName ?? ""}`.trim() : tr("Edit member")}
      badge={status && <Badge variant={status.variant}>{tr(status.label)}</Badge>}
      description={
        <>
          {tr("{branchName} · {departmentName}. Use Transfer to change branch or department.", { branchName: member?.branchName, departmentName: member?.departmentName })}
        </>
      }
      size="xl"
      onSubmit={onSubmit}
      submitLabel={tr("Save changes")}
      loadingLabel={tr("Saving...")}
      isLoading={isLoading}
      footerNote={tr("Changes apply in the app. People already on a device keep what the device has.")}
    >
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="profile">{tr("Profile")}</TabsTrigger>
          <TabsTrigger value="subscription">{tr("Subscription")}</TabsTrigger>
          <TabsTrigger value="device">{tr("Device settings")}</TabsTrigger>
        </TabsList>
        <TabsContent value="profile" className="space-y-5">
      <FormSection title={tr("Identity")} hint={tr("Fixed: set when the person was registered")}>
        <MemberPhotoField
          photo={photo}
          onChange={onPhotoChange}
          existingUrl={existingUrl}
          removeExisting={removePhoto}
          onRemoveExisting={onRemovePhoto}
        />
        <div className="space-y-3">
          <FormField label={tr("Member number")} htmlFor="edit-member-code" hint={tr("Set when the member was registered. It cannot be changed.")}>
            <Input id="edit-member-code" value={member?.memberCode ?? ""} disabled readOnly className="font-mono bg-slate-50" />
          </FormField>
          {member && member.devicePin !== member.memberCode && (
            <FormField label={tr("User ID")} htmlFor="edit-user-id" hint={tr("The ID on the device. Change it from the member's menu.")}>
              <Input id="edit-user-id" value={member.devicePin} disabled readOnly className="font-mono bg-slate-50" />
            </FormField>
          )}
        </div>
      </FormSection>

      <FormSection title={tr("Personal")}>
        <FormField label={tr("First Name")} htmlFor="edit-first-name" required>
          <Input id="edit-first-name" value={values.firstName} onChange={(e) => set({ firstName: e.target.value })} required />
        </FormField>
        <FormField label={tr("Last Name")} htmlFor="edit-last-name">
          <Input id="edit-last-name" value={values.lastName} onChange={(e) => set({ lastName: e.target.value })} />
        </FormField>
        <GenderField values={values} onChange={set} />
        <BirthdayField values={values} onChange={set} />
        <PassportField values={values} onChange={set} />
      </FormSection>

      <FormSection title={tr("Contact")}>
        <FormField label={tr("Work Email")} htmlFor="edit-email">
          <Input id="edit-email" type="email" value={values.email} onChange={(e) => set({ email: e.target.value })} placeholder={tr("name@company.com")} />
        </FormField>
        <FormField label={tr("Phone")} htmlFor="edit-phone">
          <Input id="edit-phone" value={values.phone} onChange={(e) => set({ phone: e.target.value })} />
        </FormField>
        <MobileField values={values} onChange={set} required={rules.requireMobile} />
        <ReferenceField values={values} onChange={set} required={rules.requireReferenceNo} />
      </FormSection>

      <FormSection title={tr("Work")}>
        <Select label={tr("Designation (Job Title)")} value={values.designationId} onChange={(e) => set({ designationId: e.target.value })}>
          <option value="">{tr("No designation")}</option>
          {designationsList.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </Select>
        <FormField label={tr("Join Date")} htmlFor="edit-join-date">
          <DatePicker id="edit-join-date" value={values.joinDate} onChange={(v) => set({ joinDate: v })} />
        </FormField>
      </FormSection>

        </TabsContent>
        <TabsContent value="subscription">
          {member && <MemberMemberships memberId={member.id} memberLabel={`${member.firstName} ${member.lastName ?? ""} (${member.memberCode})`} />}
        </TabsContent>
        <TabsContent value="device">
          <FormSection title={tr("Device")} hint={tr("Active members are sent to the branch's devices automatically; making someone inactive or ending them takes them off.")}>
            <CardField values={values} onChange={set} />
            <PrivilegeField values={values} onChange={set} />
          </FormSection>
        </TabsContent>
      </Tabs>
    </FormDialog>
  );
};
