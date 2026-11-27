import React, { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FormDialog, FormField, FormSection, Select } from "@biometric/ui";
import {
  ACCESS_KINDS_WITH_ITEMS,
  Role,
  defaultAccessKind,
  type AccessScopeInput,
  type CustomRoleItem,
} from "@biometric/shared";
import { employeesApi } from "../../employees/services/employees.service";
import type { ChangeRoleInput, UserAccountItem } from "../services/users.service";
import { AccessField } from "./AccessField";
import { accountName } from "../lib/account-name";

const BUILT_IN: { role: Role; label: string }[] = [
  { role: Role.COMPANY_ADMIN, label: "Company Admin (full control)" },
  { role: Role.HR_ADMIN, label: "HR Admin (people and attendance)" },
  { role: Role.BRANCH_ADMIN, label: "Branch Admin (runs branches)" },
  { role: Role.MANAGER, label: "Department Manager (approves requests)" },
  { role: Role.EMPLOYEE, label: "Employee (self-service only)" },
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
  const [employeeId, setEmployeeId] = useState("");
  const [access, setAccess] = useState<AccessScopeInput>({ kind: "SELF", ids: [] });

  useEffect(() => {
    if (!user) return;
    setChoice(user.customRoleId ? `custom:${user.customRoleId}` : user.role);
    setEmployeeId(user.employeeId ?? "");
    setAccess({ kind: user.access.kind, ids: user.access.items.map((i) => i.id) });
  }, [user]);

  const custom = customRoles.find((r) => `custom:${r.id}` === choice);
  const role = custom ? Role.EMPLOYEE : (choice as Role);
  const isCompanyAdmin = !custom && role === Role.COMPANY_ADMIN;
  const needsEmployee = (!custom && role === Role.EMPLOYEE) || access.kind === "SELF" || access.kind === "OWN_TEAM";

  const employees = useQuery({
    queryKey: ["employees", "options"],
    queryFn: employeesApi.getEmployeeOptions,
    enabled: Boolean(user) && !isCompanyAdmin,
  });

  const missing =
    (needsEmployee && !employeeId) ||
    (!isCompanyAdmin && ACCESS_KINDS_WITH_ITEMS.includes(access.kind) && !(access.ids ?? []).length);

  return (
    <FormDialog
      open={user !== null}
      onOpenChange={(open) => !open && onClose()}
      size="md"
      title={`Role and access of ${accountName(user)}`}
      description="Changes apply from the account's next request; no new sign-in needed."
      onSubmit={(e) => {
        e.preventDefault();
        if (missing) return;
        onSubmit({
          role,
          customRoleId: custom?.id,
          access: isCompanyAdmin ? undefined : { kind: access.kind, ids: access.ids ?? [] },
          employeeId: employeeId || undefined,
        });
      }}
      submitLabel="Save role and access"
      isLoading={isSaving}
      submitDisabled={missing}
    >
      <FormSection columns={1}>
        <FormField label="Role (what they can do)" htmlFor="change-role" required>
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
                {b.label}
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
            label="Linked employee record"
            htmlFor="change-role-employee"
            required={needsEmployee}
            hint="Needed for an Employee login, own team, or only themselves."
          >
            <Select id="change-role-employee" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
              <option value="">{needsEmployee ? "Choose an employee" : "Not linked"}</option>
              {(employees.data ?? []).map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.firstName} {emp.lastName ?? ""} ({emp.employeeCode})
                </option>
              ))}
            </Select>
          </FormField>
        )}

        <AccessField value={access} onChange={setAccess} hasEmployee={Boolean(employeeId)} locked={isCompanyAdmin} />
      </FormSection>
    </FormDialog>
  );
};
