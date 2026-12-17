import React, { useEffect, useState } from "react";
import { Badge, FormDialog, FormField, FormSection, Input, DatePicker, Tabs, TabsContent, TabsList, TabsTrigger } from "@biometric/ui";
import { MemberMemberships } from "./MemberMemberships";
import { MembershipDialog, type MembershipDialogMode } from "@/features/memberships/components/MembershipDialog";
import type { MemberRecord } from "@biometric/shared";
import { API_BASE_URL } from "@/lib/api-client";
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
import { ContactExtraFields, FitnessSection, IdentityFields, SourceField } from "./MemberFitnessFields";
import { useMemberRules } from "../hooks/useMemberRules";
import { tr } from "@/i18n";

export interface EditMemberValues extends MemberProfileValues {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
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
  onSubmit,
  isLoading,
}) => {
  const rules = useMemberRules(open);
  const set = (patch: Partial<EditMemberValues>) => onValuesChange({ ...values, ...patch });
  const existingUrl = member?.photoUpdatedAt
    ? `${API_BASE_URL}/members/${member.id}/photo?v=${new Date(member.photoUpdatedAt).getTime()}`
    : null;
  const status = member ? STATUS_BADGE[member.status] : null;

  // Selling hides this form and brings it back, on the same tab, when the sale form closes.
  const [sale, setSale] = useState<{ mode: MembershipDialogMode; today: string } | null>(null);
  const [tab, setTab] = useState("profile");
  useEffect(() => {
    if (open) setTab("profile");
    else setSale(null);
  }, [open]);

  return (
    <>
    <FormDialog
      open={open && !sale}
      onOpenChange={onOpenChange}
      title={member ? `${member.firstName} ${member.lastName ?? ""}`.trim() : tr("Edit member")}
      badge={status && <Badge variant={status.variant}>{tr(status.label)}</Badge>}
      description={
        <>
          {tr("{branchName}. Use Transfer to change the branch.", { branchName: member?.branchName })}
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
      <FormSection title={tr("Personal")}>
        <div className="flex gap-5 sm:col-span-2">
          <MemberPhotoField
            photo={photo}
            onChange={onPhotoChange}
            existingUrl={existingUrl}
            removeExisting={removePhoto}
            onRemoveExisting={onRemovePhoto}
          />
          <div className="grid flex-1 content-start gap-4 sm:grid-cols-2">
        <FormField label={tr("First Name")} htmlFor="edit-first-name" required>
          <Input id="edit-first-name" value={values.firstName} onChange={(e) => set({ firstName: e.target.value })} required />
        </FormField>
        <FormField label={tr("Last Name")} htmlFor="edit-last-name">
          <Input id="edit-last-name" value={values.lastName} onChange={(e) => set({ lastName: e.target.value })} />
        </FormField>
          </div>
        </div>
        <GenderField values={values} onChange={set} />
        <BirthdayField values={values} onChange={set} />
        <PassportField values={values} onChange={set} />
        <IdentityFields values={values} onChange={set} />
      </FormSection>

      <FormSection title={tr("Contact")}>
        <MobileField values={values} onChange={set} required={rules.requireMobile} />
        <FormField label={tr("Email")} htmlFor="edit-email">
          <Input id="edit-email" type="email" value={values.email} onChange={(e) => set({ email: e.target.value })} placeholder="name@example.com" />
        </FormField>
        <FormField label={tr("Other phone")} htmlFor="edit-phone">
          <Input id="edit-phone" value={values.phone} onChange={(e) => set({ phone: e.target.value })} />
        </FormField>
        <ContactExtraFields values={values} onChange={set} />
      </FormSection>

      <FitnessSection values={values} onChange={set} />

      <FormSection title={tr("Membership details")}>
        <FormField label={tr("Member number")} htmlFor="edit-member-code" hint={tr("Set when the member was registered. It cannot be changed.")}>
          <Input id="edit-member-code" value={member?.memberCode ?? ""} disabled readOnly className="font-mono bg-slate-50" />
        </FormField>
        {member && member.devicePin !== member.memberCode && (
          <FormField label={tr("User ID")} htmlFor="edit-user-id" hint={tr("The ID on the device. Change it from the member's menu.")}>
            <Input id="edit-user-id" value={member.devicePin} disabled readOnly className="font-mono bg-slate-50" />
          </FormField>
        )}
        <FormField label={tr("Join Date")} htmlFor="edit-join-date">
          <DatePicker id="edit-join-date" value={values.joinDate} onChange={(v) => set({ joinDate: v })} />
        </FormField>
        <ReferenceField values={values} onChange={set} required={rules.requireReferenceNo} />
        <SourceField values={values} onChange={set} />
      </FormSection>

        </TabsContent>
        <TabsContent value="subscription">
          {member && <MemberMemberships
            memberId={member.id}
            memberLabel={`${member.firstName} ${member.lastName ?? ""} (${member.memberCode})`}
            onSell={(today) => setSale({ today, mode: { kind: "new", member: { id: member.id, label: `${member.firstName} ${member.lastName ?? ""} (${member.memberCode})` } } })}
          />}
        </TabsContent>
        <TabsContent value="device">
          <FormSection title={tr("Device")} hint={tr("Active members are sent to the branch's devices automatically; making someone inactive or ending them takes them off.")}>
            <CardField values={values} onChange={set} />
            <PrivilegeField values={values} onChange={set} />
          </FormSection>
        </TabsContent>
      </Tabs>
    </FormDialog>
    {open && <MembershipDialog mode={sale?.mode ?? null} today={sale?.today ?? ""} onClose={() => setSale(null)} />}
    </>
  );
};
