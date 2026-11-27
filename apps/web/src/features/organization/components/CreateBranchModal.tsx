import React from "react";
import { FormDialog, FormField, FormSection, Input } from "@biometric/ui";
import { usePasswordPolicy } from "../../auth/services/password.service";

interface CreateBranchModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  branchData: {
    name: string;
    username: string;
    password: string;
  };
  onDataChange: (data: { name: string; username: string; password: string }) => void;
  onSubmit: (e: React.FormEvent) => void;
  isLoading: boolean;
}

export const CreateBranchModal: React.FC<CreateBranchModalProps> = ({ open, onOpenChange, branchData, onDataChange, onSubmit, isLoading }) => {
  const passwordPolicy = usePasswordPolicy(open);
  return (
  <FormDialog
    open={open}
    onOpenChange={onOpenChange}
    size="sm"
    title="Add branch"
    description="The branch uses your company's time zone. A Branch Admin login for it is created at the same time."
    onSubmit={onSubmit}
    submitLabel="Add branch"
    loadingLabel="Adding..."
    isLoading={isLoading}
  >
    <FormSection title="Branch" columns={1}>
      <FormField label="Branch Name" htmlFor="branch-name" required>
        <Input
          id="branch-name"
          value={branchData.name}
          onChange={(e) => onDataChange({ ...branchData, name: e.target.value })}
          placeholder="e.g. Dubai Internet City Hub"
          required
        />
      </FormField>
    </FormSection>

    <FormSection title="Branch Admin login" columns={1}>
      <FormField label="Admin Username" htmlFor="branch-admin-username" required>
        <Input
          id="branch-admin-username"
          value={branchData.username}
          onChange={(e) => onDataChange({ ...branchData, username: e.target.value })}
          placeholder="e.g. branchadmin_dubai"
          required
        />
      </FormField>
      <FormField label="Admin Password" htmlFor="branch-admin-password" hint={passwordPolicy.text} required>
        <Input
          id="branch-admin-password"
          type="password"
          value={branchData.password}
          onChange={(e) => onDataChange({ ...branchData, password: e.target.value })}
          placeholder="Secure Branch Password"
          required
        />
      </FormField>
    </FormSection>
  </FormDialog>
  );
};
