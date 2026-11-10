import React, { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  Input,
  Button,
} from "@biometric/ui";
import { Role, defaultAccessKind, type CustomRoleItem, type EmployeeRecord } from "@biometric/shared";
import { Shield, Key, User, Sparkles } from "lucide-react";
import { AccessField } from "./AccessField";
import type { BranchItem } from "../../organization/services/organization.service";
import type { CreateUserInput } from "../services/users.service";

interface CreateUserModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userData: CreateUserInput;
  onDataChange: (data: CreateUserInput) => void;
  /** No longer shown: a Branch Admin's branches are chosen under data access. */
  branchesList?: BranchItem[];
  employeesList: EmployeeRecord[];
  /** Roles the signed-in user may assign; omit to allow all. */
  allowedRoles?: Role[];
  /** The company's own roles; offered when their base is assignable. */
  customRoles: CustomRoleItem[];
  onSubmit: (e: React.FormEvent) => void;
  isLoading: boolean;
}

export const CreateUserModal: React.FC<CreateUserModalProps> = ({
  open,
  onOpenChange,
  userData,
  onDataChange,
  employeesList,
  allowedRoles,
  customRoles,
  onSubmit,
  isLoading,
}) => {
  const canAssign = (r: Role) => !allowedRoles || allowedRoles.includes(r);
  const isEmployeeLogin = userData.role === Role.EMPLOYEE && !userData.customRoleId;
  const [showPassword, setShowPassword] = useState(false);

  const handleGeneratePassword = () => {
    const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%";
    let gen = "Pass@";
    for (let i = 0; i < 6; i++) {
      gen += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    onDataChange({ ...userData, password: gen });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dark={false} className="max-w-md max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-slate-900">
            <Shield className="w-5 h-5 text-blue-600" />
            Add account
          </DialogTitle>
          <DialogDescription>
            The role says what the person can do; data access says whose data they can do it on.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4 pt-2">
          {/* 1. Username */}
          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              Username *
            </label>
            <Input
              value={userData.username}
              onChange={(e) =>
                onDataChange({
                  ...userData,
                  username: e.target.value.toLowerCase().replace(/[^a-z0-9_.-]/g, ""),
                })
              }
              placeholder="e.g. j_doe, branch_mgr_ad"
              required
              className="font-mono text-xs"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              Used to sign in alongside company code (<strong className="text-slate-600">mphasis-demo</strong>).
            </p>
          </div>

          {/* 2. Email */}
          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              Work Email (Optional)
            </label>
            <Input
              type="email"
              value={userData.email || ""}
              onChange={(e) => onDataChange({ ...userData, email: e.target.value })}
              placeholder="e.g. john.doe@mphasis.com"
              className="text-xs"
            />
          </div>

          {/* 3. Password */}
          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="text-xs font-semibold text-slate-700">
                Initial Password *
              </label>
              <button
                type="button"
                onClick={handleGeneratePassword}
                className="text-[11px] text-blue-600 hover:text-blue-700 font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Sparkles className="w-3 h-3 text-amber-500" />
                Generate Strong
              </button>
            </div>
            <div className="relative">
              <Input
                type={showPassword ? "text" : "password"}
                value={userData.password}
                onChange={(e) => onDataChange({ ...userData, password: e.target.value })}
                placeholder="Minimum 6 characters"
                required
                className="font-mono text-xs pr-16"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-2.5 top-2.5 text-[11px] font-semibold text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          {/* 4. Role: what the person may do */}
          <div>
            <label htmlFor="create-user-role" className="text-xs font-semibold text-slate-700 block mb-1">
              Role (what they can do) *
            </label>
            <select
              id="create-user-role"
              value={userData.customRoleId ? `custom:${userData.customRoleId}` : userData.role}
              onChange={(e) => {
                const custom = customRoles.find((r) => `custom:${r.id}` === e.target.value);
                const role = custom ? userData.role : (e.target.value as Role);
                onDataChange({
                  ...userData,
                  role,
                  customRoleId: custom?.id,
                  branchId: undefined,
                  // A new role starts from its usual reach; a custom role makes you choose.
                  access: custom ? { kind: "BRANCHES", ids: [] } : { kind: defaultAccessKind(role), ids: [] },
                });
              }}
              className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-xs rounded-lg px-3 py-2 font-medium focus:ring-1 focus:ring-blue-500 focus:outline-none"
              required
            >
              {canAssign(Role.COMPANY_ADMIN) && <option value={Role.COMPANY_ADMIN}>Company Admin (full control)</option>}
              {canAssign(Role.HR_ADMIN) && <option value={Role.HR_ADMIN}>HR Admin (people and attendance)</option>}
              {canAssign(Role.BRANCH_ADMIN) && <option value={Role.BRANCH_ADMIN}>Branch Admin (runs branches)</option>}
              {canAssign(Role.MANAGER) && <option value={Role.MANAGER}>Department Manager (approves requests)</option>}
              {canAssign(Role.EMPLOYEE) && <option value={Role.EMPLOYEE}>Employee (self-service only)</option>}
                                {customRoles.map((r) => (
                    <option key={r.id} value={`custom:${r.id}`}>
                      {r.name}
                    </option>
                  ))}
            </select>
          </div>

          {/* 5. Linked employee record (needed for an Employee login, own team and only-themselves access) */}
          {(userData.role !== Role.COMPANY_ADMIN || userData.customRoleId) && (
            <div>
              <label htmlFor="create-user-employee" className="text-xs font-semibold text-slate-700 flex items-center gap-1.5 mb-1">
                <User className="w-3.5 h-3.5 text-slate-500" />
                Linked employee record{isEmployeeLogin ? " *" : " (optional)"}
              </label>
              <select
                id="create-user-employee"
                value={userData.employeeId || ""}
                onChange={(e) => onDataChange({ ...userData, employeeId: e.target.value || undefined })}
                className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-xs rounded-lg px-3 py-2 font-medium focus:outline-none"
                required={isEmployeeLogin}
              >
                <option value="">{isEmployeeLogin ? "Select employee record..." : "Not linked"}</option>
                {employeesList.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.firstName} {emp.lastName || ""} ({emp.employeeCode})
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-slate-400 mt-1">
                Links the login to the person's punches, shifts and requests.
              </p>
            </div>
          )}

          {/* 6. Data access: whose data the person sees */}
          <AccessField
            value={userData.access ?? { kind: defaultAccessKind(userData.role), ids: [] }}
            onChange={(access) => onDataChange({ ...userData, access })}
            hasEmployee={Boolean(userData.employeeId)}
            locked={userData.role === Role.COMPANY_ADMIN && !userData.customRoleId}
          />

          {/* Footer Buttons */}
          <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={isLoading}
              className="text-xs flex items-center gap-1.5"
            >
              <Key className="w-3.5 h-3.5" />
              Add account
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

