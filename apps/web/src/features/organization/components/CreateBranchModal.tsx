import React from "react";
import { FormDialog, FormField, FormSection, Input } from "@biometric/ui";
import { PASSWORD_HINT } from "@biometric/shared";
import { tr } from "@/i18n";

interface CreateBranchModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  branchData: {
    name: string;
    email: string;
    password: string;
  };
  onDataChange: (data: { name: string; email: string; password: string }) => void;
  onSubmit: (e: React.FormEvent) => void;
  isLoading: boolean;
}

export const CreateBranchModal: React.FC<CreateBranchModalProps> = ({ open, onOpenChange, branchData, onDataChange, onSubmit, isLoading }) => (
  <FormDialog
    open={open}
    onOpenChange={onOpenChange}
    size="sm"
    title={tr("Add branch")}
    description={tr("The branch uses your company's time zone. A Branch Admin login for it is created at the same time.")}
    onSubmit={onSubmit}
    submitLabel={tr("Add branch")}
    loadingLabel={tr("Adding...")}
    isLoading={isLoading}
  >
    <FormSection title={tr("Branch")} columns={1}>
      <FormField label={tr("Branch Name")} htmlFor="branch-name" required>
        <Input
          id="branch-name"
          value={branchData.name}
          onChange={(e) => onDataChange({ ...branchData, name: e.target.value })}
          placeholder={tr("e.g. Dubai Internet City Hub")}
          required
        />
      </FormField>
    </FormSection>

    <FormSection title={tr("Branch Admin login")} columns={1}>
      <FormField label={tr("Admin Email")} htmlFor="branch-admin-email" hint={tr("They sign in with this address.")} required>
        <Input
          id="branch-admin-email"
          type="email"
          value={branchData.email}
          onChange={(e) => onDataChange({ ...branchData, email: e.target.value })}
          placeholder={tr("e.g. dubai.admin@company.com")}
          required
        />
      </FormField>
      <FormField label={tr("Admin Password")} htmlFor="branch-admin-password" hint={tr(PASSWORD_HINT)} required>
        <Input
          id="branch-admin-password"
          type="password"
          value={branchData.password}
          onChange={(e) => onDataChange({ ...branchData, password: e.target.value })}
          placeholder={tr("Secure Branch Password")}
          required
        />
      </FormField>
    </FormSection>
  </FormDialog>
);
