import React, { useEffect, useState } from "react";
import { FormDialog, FormField, FormSection, Input, Select, DatePicker, Tabs, TabsContent, TabsList, TabsTrigger } from "@biometric/ui";
import { useAuth } from "@/features/auth/context/AuthContext";
import { usePermissions } from "@/features/auth/hooks/usePermissions";
import { SaleFields, type FirstSale } from "./SaleFields";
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
  ReferenceField,
  type MemberProfileValues,
} from "./MemberProfileFields";
import { useMemberRules } from "../hooks/useMemberRules";
import { tr } from "@/i18n";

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
  sale: FirstSale;
  onSaleChange: (sale: FirstSale) => void;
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
  sale,
  onSaleChange,
  branchesList,
  departmentsList,
  designationsList,
  onSubmit,
  isLoading,
}) => {
  const rules = useMemberRules(open);
  const set = (patch: Partial<typeof memberData>) => onDataChange({ ...memberData, ...patch });
  useOnlyBranch(open, branchesList, memberData.branchId, (branchId) => {
    const firstDepartment = departmentsList.find((d) => d.branchId === branchId);
    set({ branchId, departmentId: firstDepartment?.id ?? "" });
  });

  const { user } = useAuth();
  const canSell = usePermissions(user, "members").can("memberships", "create");
  const [tab, setTab] = useState("profile");
  useEffect(() => {
    if (open) setTab("profile");
  }, [open]);

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={tr("Register member")}
      description={tr("Add a person to your payroll. Punches already made with their User ID on or after the join date are linked to them automatically.")}
      size="xl"
      onSubmit={onSubmit}
      submitLabel={tr("Register member")}
      loadingLabel={tr("Registering...")}
      isLoading={isLoading}
      footerNote={
        <>
          {tr("Punches with User ID") + " "}<span className="font-mono font-bold text-slate-700">{memberData.devicePin || "..."}</span>{" " + tr("from {v} on are linked to this person.", { v: memberData.joinDate || tr("the join date") })}
        </>
      }
    >
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="profile">{tr("Profile")}</TabsTrigger>
          {canSell && <TabsTrigger value="subscription">{tr("Subscription")}</TabsTrigger>}
          <TabsTrigger value="device">{tr("Device settings")}</TabsTrigger>
        </TabsList>
        <TabsContent value="profile" className="space-y-5">
      <FormSection title={tr("Identity")}>
        <MemberPhotoField photo={photo} onChange={onPhotoChange} />
        {/* Without automatic numbering one number does both jobs: the member code and the ID on the device. */}
        {rules.autoMemberCode && (
          <FormField label={tr("Member number")} htmlFor="register-member-code" hint={tr("Given automatically when the member is saved.")}>
            <Input id="register-member-code" value="" disabled readOnly placeholder={`${rules.memberCodePrefix}00001`} className="font-mono bg-slate-50" />
          </FormField>
        )}
        <FormField label={tr("User ID")} htmlFor="register-user-id" required hint={tr("The ID the person is enrolled under on the device.")}>
          <Input
            id="register-user-id"
            value={memberData.devicePin}
            maxLength={20}
            onChange={(e) => {
              const userId = e.target.value.trim();
              set(rules.autoMemberCode ? { devicePin: userId } : { devicePin: userId, memberCode: userId });
            }}
          />
        </FormField>
      </FormSection>

      <FormSection title={tr("Personal")}>
        <FormField label={tr("First Name")} htmlFor="register-first-name" required>
          <Input
            id="register-first-name"
            value={memberData.firstName}
            onChange={(e) => set({ firstName: e.target.value })}
            placeholder={tr("e.g. Liam")}
            required
          />
        </FormField>
        <FormField label={tr("Last Name")} htmlFor="register-last-name">
          <Input id="register-last-name" value={memberData.lastName} onChange={(e) => set({ lastName: e.target.value })} placeholder={tr("e.g. Vance")} />
        </FormField>
        <GenderField values={memberData} onChange={set} />
        <BirthdayField values={memberData} onChange={set} />
        <PassportField values={memberData} onChange={set} />
      </FormSection>

      <FormSection title={tr("Contact")}>
        <FormField label={tr("Work Email")} htmlFor="register-email">
          <Input
            id="register-email"
            type="email"
            value={memberData.email}
            onChange={(e) => set({ email: e.target.value })}
            placeholder={tr("liam.vance@mphasis.com")}
          />
        </FormField>
        <FormField label={tr("Phone")} htmlFor="register-phone">
          <Input id="register-phone" value={memberData.phone} onChange={(e) => set({ phone: e.target.value })} placeholder="+91 98765 00000" />
        </FormField>
        <MobileField values={memberData} onChange={set} required={rules.requireMobile} />
        <ReferenceField values={memberData} onChange={set} required={rules.requireReferenceNo} />
      </FormSection>

      <FormSection title={tr("Work")}>
        <Select
          label={tr("Branch *")}
          value={memberData.branchId}
          required
          onChange={(e) => {
            const branchId = e.target.value;
            const firstDepartment = departmentsList.find((d) => d.branchId === branchId);
            set({ branchId, departmentId: firstDepartment?.id ?? "" });
          }}
        >
          <option value="">{tr("Select branch...")}</option>
          {branchesList.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </Select>
        <Select
          label={tr("Department *")}
          value={memberData.departmentId}
          required
          disabled={!memberData.branchId}
          onChange={(e) => set({ departmentId: e.target.value })}
        >
          <option value="">{memberData.branchId ? tr("Select department...") : tr("Pick a branch first")}</option>
          {departmentsList
            .filter((d) => d.branchId === memberData.branchId)
            .map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
        </Select>
        <Select label={tr("Designation (Job Title)")} value={memberData.designationId} onChange={(e) => set({ designationId: e.target.value })}>
          <option value="">{tr("No designation / assign later")}</option>
          {designationsList.map((des) => (
            <option key={des.id} value={des.id}>
              {des.name}
            </option>
          ))}
        </Select>
        <FormField label={tr("Join Date")} htmlFor="register-join-date">
          <DatePicker id="register-join-date" value={memberData.joinDate} onChange={(v) => set({ joinDate: v })} />
        </FormField>
      </FormSection>

        </TabsContent>
        {canSell && (
          <TabsContent value="subscription">
            <SaleFields sale={sale} onChange={onSaleChange} branchId={memberData.branchId} />
          </TabsContent>
        )}
        <TabsContent value="device">
          <FormSection title={tr("Device")} hint={tr("Active members are sent to the branch's devices automatically; making someone inactive or ending them takes them off.")}>
            <CardField values={memberData} onChange={set} auto={rules.autoCardNo} />
            <PrivilegeField values={memberData} onChange={set} />
          </FormSection>
        </TabsContent>
      </Tabs>
    </FormDialog>
  );
};
