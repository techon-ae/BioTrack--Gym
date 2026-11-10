import React, { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Select,
} from "@biometric/ui";
import { ROLE_REACH, Role, type CustomRoleBase, type CustomRoleItem } from "@biometric/shared";
import { organizationApi } from "../../organization/services/organization.service";
import { employeesApi } from "../../employees/services/employees.service";
import type { ChangeRoleInput, UserAccountItem } from "../services/users.service";

const BUILT_IN: { role: Role; label: string }[] = [
  { role: Role.COMPANY_ADMIN, label: "Company Admin (full control)" },
  { role: Role.HR_ADMIN, label: "HR Admin (whole company)" },
  { role: Role.BRANCH_ADMIN, label: "Branch Admin (one branch)" },
  { role: Role.MANAGER, label: "Department Manager (own department)" },
  { role: Role.EMPLOYEE, label: "Employee (only themselves)" },
];

interface ChangeRoleDialogProps {
  user: UserAccountItem | null;
  customRoles: CustomRoleItem[];
  isSaving: boolean;
  onClose: () => void;
  onSubmit: (data: ChangeRoleInput) => void;
}

/** Give an existing account another role. Asks for a branch or employee when the new reach needs one. */
export const ChangeRoleDialog: React.FC<ChangeRoleDialogProps> = ({ user, customRoles, isSaving, onClose, onSubmit }) => {
  const [choice, setChoice] = useState<string>("");
  const [branchId, setBranchId] = useState("");
  const [employeeId, setEmployeeId] = useState("");

  useEffect(() => {
    if (!user) return;
    setChoice(user.customRoleId ? `custom:${user.customRoleId}` : user.role);
    setBranchId(user.branchId ?? "");
    setEmployeeId(user.employeeId ?? "");
  }, [user]);

  const custom = customRoles.find((r) => `custom:${r.id}` === choice);
  const base = custom ? custom.baseRole : (choice as Role);
  const needsBranch = base === Role.BRANCH_ADMIN;
  const needsEmployee = base === Role.EMPLOYEE;
  const wantsEmployee = needsEmployee || base === Role.MANAGER;

  const branches = useQuery({ queryKey: ["organization", "branches"], queryFn: organizationApi.getBranches, enabled: Boolean(user) && needsBranch });
  const employees = useQuery({ queryKey: ["employees", "options"], queryFn: employeesApi.getEmployeeOptions, enabled: Boolean(user) && wantsEmployee });

  const missing = (needsBranch && !branchId) || (needsEmployee && !employeeId);

  return (
    <Dialog open={user !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Change role of {user?.username}</DialogTitle>
          <DialogDescription>The new rights apply from the account's next request; no new sign-in needed.</DialogDescription>
        </DialogHeader>

        <form
          className="mt-4 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (missing) return;
            onSubmit({
              role: base,
              customRoleId: custom?.id,
              branchId: needsBranch ? branchId : undefined,
              employeeId: wantsEmployee && employeeId ? employeeId : undefined,
            });
          }}
        >
          <FormField label="Role" htmlFor="change-role" required>
            <Select id="change-role" value={choice} onChange={(e) => setChoice(e.target.value)}>
              {BUILT_IN.map((b) => (
                <option key={b.role} value={b.role}>
                  {b.label}
                </option>
              ))}
              {customRoles.length > 0 && (
                <optgroup label="Your company's roles">
                  {customRoles.map((r) => (
                    <option key={r.id} value={`custom:${r.id}`}>
                      {r.name} ({ROLE_REACH[r.baseRole as CustomRoleBase].label.toLowerCase()})
                    </option>
                  ))}
                </optgroup>
              )}
            </Select>
          </FormField>

          {needsBranch && (
            <FormField label="Branch" htmlFor="change-role-branch" required hint="This role only sees this branch.">
              <Select id="change-role-branch" value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                <option value="">Choose a branch</option>
                {(branches.data ?? []).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </Select>
            </FormField>
          )}

          {wantsEmployee && (
            <FormField
              label="Employee record"
              htmlFor="change-role-employee"
              required={needsEmployee}
              hint={needsEmployee ? "This role sees only this person's records." : "Sets the department this role looks after."}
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

          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={missing} isLoading={isSaving}>
              Change role
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
