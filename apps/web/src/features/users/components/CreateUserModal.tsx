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
import { ROLE_REACH, Role, type CustomRoleBase, type CustomRoleItem, type EmployeeRecord } from "@biometric/shared";
import { Shield, Key, Building, User, Sparkles } from "lucide-react";
import type { BranchItem } from "../../organization/services/organization.service";
import type { CreateUserInput } from "../services/users.service";

interface CreateUserModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userData: CreateUserInput;
  onDataChange: (data: CreateUserInput) => void;
  branchesList: BranchItem[];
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
  branchesList,
  employeesList,
  allowedRoles,
  customRoles,
  onSubmit,
  isLoading,
}) => {
  const canAssign = (r: Role) => !allowedRoles || allowedRoles.includes(r);
  const assignableCustom = customRoles.filter((r) => canAssign(r.baseRole));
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
            Provision Portal User (Area B)
          </DialogTitle>
          <DialogDescription>
            Creates login credentials tied to a specific role. Branch Admins are locked to their assigned branch, while Employees link directly to their biometric record.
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

          {/* 4. Role Selection */}
          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              Assigned Role (Access Level) *
            </label>
            <select
              value={userData.customRoleId ? `custom:${userData.customRoleId}` : userData.role}
              onChange={(e) => {
                // A custom role is stored as its base role plus the custom role's id.
                const custom = customRoles.find((r) => `custom:${r.id}` === e.target.value);
                const newRole = custom ? custom.baseRole : (e.target.value as Role);
                onDataChange({
                  ...userData,
                  role: newRole,
                  customRoleId: custom?.id,
                  branchId: newRole === Role.BRANCH_ADMIN ? userData.branchId : undefined,
                  employeeId:
                    newRole === Role.EMPLOYEE || newRole === Role.MANAGER ? userData.employeeId : undefined,
                });
              }}
              className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-xs rounded-lg px-3 py-2 font-medium focus:ring-1 focus:ring-blue-500 focus:outline-none"
              required
            >
              {canAssign(Role.COMPANY_ADMIN) && (
                <option value={Role.COMPANY_ADMIN}>
                  Company Administrator (Full Company Master Access)
                </option>
              )}
              {canAssign(Role.HR_ADMIN) && (
                <option value={Role.HR_ADMIN}>
                  HR Administrator (Workforce, Groups, Rosters)
                </option>
              )}
              {canAssign(Role.BRANCH_ADMIN) && (
                <option value={Role.BRANCH_ADMIN}>
                  Branch Administrator (Strictly Scoped to One Branch)
                </option>
              )}
              {canAssign(Role.MANAGER) && (
                <option value={Role.MANAGER}>
                  Department Manager (Approves Requests & Rosters)
                </option>
              )}
              {canAssign(Role.EMPLOYEE) && (
                <option value={Role.EMPLOYEE}>
                  Employee Self-Service (Own Punches & Schedules)
                </option>
              )}
              {assignableCustom.length > 0 && (
                <optgroup label="Your company's roles">
                  {assignableCustom.map((r) => (
                    <option key={r.id} value={`custom:${r.id}`}>
                      {r.name} (sees: {ROLE_REACH[r.baseRole as CustomRoleBase].label.toLowerCase()})
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>

          {/* Conditional 1: BRANCH_ADMIN -> Select Branch */}
          {userData.role === Role.BRANCH_ADMIN && (
            <div className="p-3 bg-blue-50/60 border border-blue-200 rounded-xl space-y-1.5 animate-in fade-in-0 duration-150">
              <label className="text-xs font-bold text-blue-900 flex items-center gap-1.5">
                <Building className="w-3.5 h-3.5 text-blue-600" />
                Assign Target Branch *
              </label>
              <p className="text-[11px] text-blue-700/80">
                This administrator will only ever see records and hardware from this chosen branch.
              </p>
              <select
                value={userData.branchId || ""}
                onChange={(e) => onDataChange({ ...userData, branchId: e.target.value })}
                className="w-full bg-white border border-blue-200 text-slate-800 text-xs rounded-lg px-3 py-2 font-medium focus:outline-none"
                required
              >
                <option value="">Select Branch to Manage...</option>
                {branchesList.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.timezone})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Conditional 2: EMPLOYEE (required) or MANAGER (optional) -> Link to Employee Record */}
          {userData.role === Role.MANAGER && (
            <div className="p-3 bg-amber-50/60 border border-amber-200 rounded-xl space-y-1.5">
              <label className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-amber-600" />
                Link Employee Record (sets their department)
              </label>
              <p className="text-[11px] text-amber-800/80">
                Department roles see the requests of their own employee record's department. Without a link they see none.
              </p>
              <select
                value={userData.employeeId || ""}
                onChange={(e) => onDataChange({ ...userData, employeeId: e.target.value || undefined })}
                className="w-full bg-white border border-amber-200 text-slate-800 text-xs rounded-lg px-3 py-2 font-medium focus:outline-none"
              >
                <option value="">Not linked</option>
                {employeesList.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.firstName} {emp.lastName || ""} ({emp.employeeCode})
                  </option>
                ))}
              </select>
            </div>
          )}

          {userData.role === Role.EMPLOYEE && (
            <div className="p-3 bg-emerald-50/60 border border-emerald-200 rounded-xl space-y-1.5 animate-in fade-in-0 duration-150">
              <label className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-emerald-600" />
                Link Biometric Employee Record *
              </label>
              <p className="text-[11px] text-emerald-700/80">
                Punches and daily calculation results will link directly to this user's personal portal.
              </p>
              <select
                value={userData.employeeId || ""}
                onChange={(e) => onDataChange({ ...userData, employeeId: e.target.value })}
                className="w-full bg-white border border-emerald-200 text-slate-800 text-xs rounded-lg px-3 py-2 font-medium focus:outline-none"
                required
              >
                <option value="">Select Employee Record...</option>
                {employeesList.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.firstName} {emp.lastName || ""} ({emp.employeeCode} • PIN: {emp.devicePin})
                  </option>
                ))}
              </select>
            </div>
          )}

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
              Provision Account
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

