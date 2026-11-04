import React, { useState } from "react";
import { superAdminApi, type CreateCompanyInput } from "../services/super-admin.service";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  Button,
  Input,
} from "@biometric/ui";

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
  const [slug, setSlug] = useState("");
  const [defaultTimezone, setDefaultTimezone] = useState("Asia/Kolkata");
  const [planCode, setPlanCode] = useState("PRO");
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
        slug: slug.toLowerCase().trim(),
        defaultTimezone,
        planCode,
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
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent dark className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-white text-lg font-bold">
            Provision New Client Company
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-400">
            Generates Corporate ID, default rules, and starter Company Admin credentials.
          </DialogDescription>
        </DialogHeader>

        {error && (
          <div className="p-3 bg-rose-950/60 border border-rose-800/80 text-rose-300 text-xs rounded-lg">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <Input
            dark
            label="Company Display Name"
            placeholder="e.g. Mphasis Global Solutions"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />

          <Input
            dark
            label="Corporate ID / Slug (Unique identifier for login)"
            placeholder="e.g. mphasis, acme, techcorp"
            value={slug}
            onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
            required
            className="font-mono"
          />

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                Default Timezone
              </label>
              <select
                value={defaultTimezone}
                onChange={(e) => setDefaultTimezone(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="Asia/Kolkata">Asia/Kolkata (IST +5:30)</option>
                <option value="UTC">UTC (GMT +0:00)</option>
                <option value="America/New_York">America/New York (EST)</option>
                <option value="Europe/London">Europe/London (BST)</option>
                <option value="Asia/Dubai">Asia/Dubai (GST +4:00)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                Subscription Plan
              </label>
              <select
                value={planCode}
                onChange={(e) => setPlanCode(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="PRO">PRO Plan</option>
                <option value="ENTERPRISE">ENTERPRISE Plan</option>
                <option value="STARTER">STARTER Plan</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <Input
              dark
              label="Max Branches"
              type="number"
              placeholder="e.g. 5"
              value={maxBranches}
              onChange={(e) => setMaxBranches(e.target.value === "" ? "" : Number(e.target.value))}
            />
            <Input
              dark
              label="Max Employees"
              type="number"
              placeholder="e.g. 250"
              value={maxEmployees}
              onChange={(e) => setMaxEmployees(e.target.value === "" ? "" : Number(e.target.value))}
            />
            <Input
              dark
              label="Max Devices"
              type="number"
              placeholder="e.g. 10"
              value={maxDevices}
              onChange={(e) => setMaxDevices(e.target.value === "" ? "" : Number(e.target.value))}
            />
          </div>

          <div className="pt-2 border-t border-slate-800">
            <h4 className="text-xs font-bold uppercase tracking-wider text-blue-400 mb-3">
              Initial Company Administrator Credentials
            </h4>
            <div className="space-y-3">
              <Input
                dark
                label="Admin Email"
                type="email"
                placeholder="admin@company.com"
                value={firstAdminEmail}
                onChange={(e) => setFirstAdminEmail(e.target.value)}
                required
              />
              <Input
                dark
                label="Starter Password"
                type="text"
                placeholder="Admin@123"
                value={firstAdminPassword}
                onChange={(e) => setFirstAdminPassword(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="flex gap-3 pt-4 border-t border-slate-800 justify-end">
            <Button
              type="button"
              variant="dark"
              onClick={onClose}
              disabled={isSubmitting}
              className="text-slate-300"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              isLoading={isSubmitting}
              className="bg-blue-600 hover:bg-blue-500 font-semibold"
            >
              Provision Company
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};
