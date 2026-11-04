import React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  Input,
  Button,
} from "@biometric/ui";
import type { BranchItem, DepartmentItem, DesignationItem } from "../../organization/services/organization.service";

interface RegisterEmployeeModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employeeData: {
    employeeCode: string;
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
  branchesList: BranchItem[];
  departmentsList: DepartmentItem[];
  designationsList: DesignationItem[];
  onSubmit: (e: React.FormEvent) => void;
  isLoading: boolean;
}

export const RegisterEmployeeModal: React.FC<RegisterEmployeeModalProps> = ({
  open,
  onOpenChange,
  employeeData,
  onDataChange,
  branchesList,
  departmentsList,
  designationsList,
  onSubmit,
  isLoading,
}) => {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dark={false} className="max-w-lg max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Register Employee (Area C)</DialogTitle>
          <DialogDescription>
            Employee is the centre of punches, shifts, requests, and daily results. Max employees plan limit checked under lock. Orphan punches are automatically linked on/after join date.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4 pt-2">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Employee Code *
              </label>
              <Input
                value={employeeData.employeeCode}
                onChange={(e) => onDataChange({ ...employeeData, employeeCode: e.target.value })}
                placeholder="e.g. EMP-1050"
                required
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Device PIN * (Hardware ID)
              </label>
              <Input
                value={employeeData.devicePin}
                onChange={(e) => onDataChange({ ...employeeData, devicePin: e.target.value })}
                placeholder="e.g. 1050"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                First Name *
              </label>
              <Input
                value={employeeData.firstName}
                onChange={(e) => onDataChange({ ...employeeData, firstName: e.target.value })}
                placeholder="e.g. Liam"
                required
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Last Name
              </label>
              <Input
                value={employeeData.lastName}
                onChange={(e) => onDataChange({ ...employeeData, lastName: e.target.value })}
                placeholder="e.g. Vance"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">Work Email</label>
              <Input
                type="email"
                value={employeeData.email}
                onChange={(e) => onDataChange({ ...employeeData, email: e.target.value })}
                placeholder="liam.vance@mphasis.com"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">Phone</label>
              <Input
                value={employeeData.phone}
                onChange={(e) => onDataChange({ ...employeeData, phone: e.target.value })}
                placeholder="+91 98765 00000"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">Branch *</label>
              <select
                value={employeeData.branchId}
                onChange={(e) => {
                  const branchId = e.target.value;
                  const availableDepts = departmentsList.filter((d) => d.branchId === branchId);
                  onDataChange({
                    ...employeeData,
                    branchId,
                    departmentId: availableDepts[0]?.id || "",
                  });
                }}
                className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-xs rounded-lg px-3 py-2 font-medium"
                required
              >
                <option value="">Select Branch...</option>
                {branchesList.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Department * (Belongs to Branch)
              </label>
              <select
                value={employeeData.departmentId}
                onChange={(e) => onDataChange({ ...employeeData, departmentId: e.target.value })}
                className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-xs rounded-lg px-3 py-2 font-medium"
                required
                disabled={!employeeData.branchId}
              >
                <option value="">
                  {employeeData.branchId ? "Select Department..." : "Pick Branch First"}
                </option>
                {departmentsList
                  .filter((d) => d.branchId === employeeData.branchId)
                  .map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Designation (Job Title)
              </label>
              <select
                value={employeeData.designationId}
                onChange={(e) => onDataChange({ ...employeeData, designationId: e.target.value })}
                className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-xs rounded-lg px-3 py-2 font-medium"
              >
                <option value="">No designation / Assign later</option>
                {designationsList.map((des) => (
                  <option key={des.id} value={des.id}>
                    {des.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">Join Date</label>
              <Input
                type="date"
                value={employeeData.joinDate}
                onChange={(e) => onDataChange({ ...employeeData, joinDate: e.target.value })}
              />
            </div>
          </div>

          <p className="text-[11px] text-blue-700 bg-blue-50 p-2.5 rounded-lg border border-blue-200/80 leading-relaxed">
            <strong>Biometric Auto-Linking:</strong> Any punch logs received with PIN{" "}
            <span className="font-mono font-bold">{employeeData.devicePin || "..."}</span> on or after{" "}
            {employeeData.joinDate || "join date"} will be automatically mapped to this employee profile.
          </p>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <Button
              variant="outline"
              size="sm"
              type="button"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button variant="primary" size="sm" type="submit" disabled={isLoading}>
              {isLoading ? "Registering..." : "Register Employee"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

