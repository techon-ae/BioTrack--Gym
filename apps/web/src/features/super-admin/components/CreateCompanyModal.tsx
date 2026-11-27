import React, { useState } from "react";
import { superAdminApi, type CreateCompanyInput } from "../services/super-admin.service";
import { FormDialog, FormSection, Input, Select } from "@biometric/ui";

interface CreateCompanyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const CreateCompanyModal: React.FC<CreateCompanyModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const [name, setName] = useState("");
  const [defaultTimezone, setDefaultTimezone] = useState("Asia/Dubai");
  const [maxBranches, setMaxBranches] = useState<number | "">("");
  const [maxEmployees, setMaxEmployees] = useState<number | "">("");
  const [maxDevices, setMaxDevices] = useState<number | "">("");
  const [firstAdminEmail, setFirstAdminEmail] = useState("");
  const [firstAdminPassword, setFirstAdminPassword] = useState("Admin@123");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const payload: CreateCompanyInput = {
        name,
        defaultTimezone,
        maxBranches: maxBranches === "" ? undefined : Number(maxBranches),
        maxEmployees: maxEmployees === "" ? undefined : Number(maxEmployees),
        maxDevices: maxDevices === "" ? undefined : Number(maxDevices),
        firstAdminEmail,
        firstAdminPassword,
      };

      await superAdminApi.createCompany(payload);
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed to create company");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <FormDialog
      open={isOpen}
      onOpenChange={(open) => !open && onClose()}
      size="md"
      title="Provision New Client Company"
      description="Creates the company with its default rules and first administrator, who signs in with the email below."
      onSubmit={handleSubmit}
      submitLabel="Provision Company"
      isLoading={isSubmitting}
    >
      <FormSection columns={1}>
        {error && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-lg">
            {error}
          </div>
        )}

      <Input
        label="Company Display Name"
        placeholder="e.g. Acme Global Solutions"
        value={name}
        onChange={(e) => setName(e.target.value)}
        required
      />


      <div>
        <div>
          <Select
            label="Default Timezone"
            value={defaultTimezone}
            onChange={(e) => setDefaultTimezone(e.target.value)}
          >
            <option value="Asia/Kolkata">Asia/Kolkata (IST +5:30)</option>
            <option value="UTC">UTC (GMT +0:00)</option>
            <option value="America/New_York">America/New York (EST)</option>
            <option value="Europe/London">Europe/London (BST)</option>
            <option value="Asia/Dubai">Asia/Dubai (GST +4:00)</option>
          </Select>
        </div>

      </div>

      <div className="grid grid-cols-3 gap-3">
        <Input
          label="Max Branches"
          type="number"
          placeholder="e.g. 5"
          value={maxBranches}
          onChange={(e) => setMaxBranches(e.target.value === "" ? "" : Number(e.target.value))}
        />
        <Input
          label="Max Employees"
          type="number"
          placeholder="e.g. 250"
          value={maxEmployees}
          onChange={(e) => setMaxEmployees(e.target.value === "" ? "" : Number(e.target.value))}
        />
        <Input
          label="Max Devices"
          type="number"
          placeholder="e.g. 10"
          value={maxDevices}
          onChange={(e) => setMaxDevices(e.target.value === "" ? "" : Number(e.target.value))}
        />
      </div>

      <div className="pt-2 border-t border-line">
        <h4 className="mb-3 text-sm font-semibold text-ink">
          Initial Company Administrator Credentials
        </h4>
        <div className="space-y-3">
          <Input
            label="Admin Email"
            type="email"
            placeholder="admin@company.com"
            value={firstAdminEmail}
            onChange={(e) => setFirstAdminEmail(e.target.value)}
            required
          />
          <Input
            label="Starter Password"
            type="text"
            placeholder="Admin@123"
            value={firstAdminPassword}
            onChange={(e) => setFirstAdminPassword(e.target.value)}
            required
          />
        </div>
      </div>

      </FormSection>
    </FormDialog>
  );
};
