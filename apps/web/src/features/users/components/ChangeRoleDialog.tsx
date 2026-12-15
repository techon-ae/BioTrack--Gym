import React, { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FormDialog, FormField, FormSection, Select } from "@biometric/ui";
import {
  ACCESS_KINDS_WITH_ITEMS,
  Role,
  defaultAccessKind,
  type AccessScopeInput,
  type CustomRoleItem,
  isPortalRole,
} from "@biometric/shared";
import { membersApi } from "../../members/services/members.service";
import type { ChangeRoleInput, UserAccountItem } from "../services/users.service";
import { AccessField } from "./AccessField";
import { accountName } from "../lib/account-name";
import { tr } from "@/i18n";

const BUILT_IN: { role: Role; label: string }[] = [
  { role: Role.COMPANY_ADMIN, label: "Administrator (full control)" },
  { role: Role.TRAINER, label: "Trainer (coaches members)" },
  { role: Role.MONITOR, label: "Monitor (watches the floor)" },
  { role: Role.EMPLOYEE, label: "Employee (self-service only)" },
  { role: Role.CUSTOMER, label: "Customer (self-service only)" },
  { role: Role.HR_ADMIN, label: "HR Admin (people and attendance)" },
  { role: Role.BRANCH_ADMIN, label: "Branch Admin (runs branches)" },
  { role: Role.MANAGER, label: "Department Manager (approves requests)" },
];

interface ChangeRoleDialogProps {
  user: UserAccountItem | null;
  customRoles: CustomRoleItem[];
  isSaving: boolean;
  onClose: () => void;
  onSubmit: (data: ChangeRoleInput) => void;
}

/** Give an existing account another role and/or other data access. */
export const ChangeRoleDialog: React.FC<ChangeRoleDialogProps> = ({ user, customRoles, isSaving, onClose, onSubmit }) => {
  const [choice, setChoice] = useState<string>("");
  const [memberId, setMemberId] = useState("");
  const [access, setAccess] = useState<AccessScopeInput>({ kind: "SELF", ids: [] });

  useEffect(() => {
    if (!user) return;
    setChoice(user.customRoleId ? `custom:${user.customRoleId}` : user.role);
    setMemberId(user.memberId ?? "");
    setAccess({ kind: user.access.kind, ids: user.access.items.map((i) => i.id) });
  }, [user]);

  const custom = customRoles.find((r) => `custom:${r.id}` === choice);
  const role = custom ? Role.EMPLOYEE : (choice as Role);
  const isCompanyAdmin = !custom && role === Role.COMPANY_ADMIN;
  const needsMember = (!custom && isPortalRole(role)) || access.kind === "SELF" || access.kind === "OWN_TEAM";

  const members = useQuery({
    queryKey: ["members", "options"],
    queryFn: membersApi.getMemberOptions,
    enabled: Boolean(user) && !isCompanyAdmin,
  });

  const missing =
    (needsMember && !memberId) ||
    (!isCompanyAdmin && ACCESS_KINDS_WITH_ITEMS.includes(access.kind) && !(access.ids ?? []).length);

  return (
    <FormDialog
      open={user !== null}
      onOpenChange={(open) => !open && onClose()}
      size="md"
      title={tr("Role and access of {v}", { v: accountName(user) })}
      description={tr("Changes apply from the account's next request; no new sign-in needed.")}
      onSubmit={(e) => {
        e.preventDefault();
        if (missing) return;
        onSubmit({
          role,
          customRoleId: custom?.id,
          access: isCompanyAdmin ? undefined : { kind: access.kind, ids: access.ids ?? [] },
          memberId: memberId || undefined,
        });
      }}
      submitLabel={tr("Save role and access")}
      isLoading={isSaving}
      submitDisabled={missing}
    >
      <FormSection columns={1}>
        <FormField label={tr("Role (what they can do)")} htmlFor="change-role" required>
          <Select
            id="change-role"
            value={choice}
            onChange={(e) => {
              setChoice(e.target.value);
              const next = customRoles.some((r) => `custom:${r.id}` === e.target.value)
                ? access
                : { kind: defaultAccessKind(e.target.value), ids: [] };
              setAccess(next);
            }}
          >
            {BUILT_IN.map((b) => (
              <option key={b.role} value={b.role}>
                {tr(b.label)}
              </option>
            ))}
            {customRoles.map((r) => (
              <option key={r.id} value={`custom:${r.id}`}>
                {r.name}
              </option>
            ))}
          </Select>
        </FormField>

        {!isCompanyAdmin && (
          <FormField
            label={tr("Linked member record")}
            htmlFor="change-role-member"
            required={needsMember}
            hint={tr("Needed for a Member login, own team, or only themselves.")}
          >
            <Select id="change-role-member" value={memberId} onChange={(e) => setMemberId(e.target.value)}>
              <option value="">{needsMember ? tr("Choose a member") : tr("Not linked")}</option>
              {(members.data ?? []).map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.firstName} {emp.lastName ?? ""} ({emp.memberCode})
                </option>
              ))}
            </Select>
          </FormField>
        )}

        <AccessField value={access} onChange={setAccess} hasMember={Boolean(memberId)} locked={isCompanyAdmin} />
      </FormSection>
    </FormDialog>
  );
};
