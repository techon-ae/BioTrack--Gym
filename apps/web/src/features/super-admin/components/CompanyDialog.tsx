import React, { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { DatePicker, FormDialog, FormField, Input, Select, Switch, toast } from "@biometric/ui";
import { PASSWORD_HINT } from "@biometric/shared";
import { errorMessage } from "@/lib/error-message";
import { localToday } from "@/lib/local-date";
import { superAdminApi, type CompanyItem, type CompanySettings } from "../services/super-admin.service";

const TIME_ZONES = ["Asia/Dubai", "Asia/Riyadh", "Asia/Qatar", "Asia/Kolkata", "Europe/London", "America/New_York", "UTC"];

const EMPTY = {
  name: "",
  defaultTimezone: "Asia/Dubai",
  maxBranches: "",
  maxEmployees: "",
  maxDevices: "",
  price: "",
  currency: "AED",
  validUntil: "",
  assistantEnabled: false,
  mobileAppEnabled: false,
  adminEmail: "",
  adminPassword: "",
};

const toForm = (c: CompanyItem): typeof EMPTY => ({
  ...EMPTY,
  name: c.name,
  defaultTimezone: c.timezone,
  maxBranches: c.maxBranches?.toString() ?? "",
  maxEmployees: c.maxEmployees?.toString() ?? "",
  maxDevices: c.maxDevices?.toString() ?? "",
  price: c.price?.toString() ?? "",
  currency: c.currency,
  validUntil: c.validUntil ?? "",
  assistantEnabled: c.assistantEnabled,
  mobileAppEnabled: c.mobileAppEnabled,
});

const numberOrNone = (text: string) => (text.trim() === "" ? null : Number(text));

/** Add a company, or change one: its name, limits, price, how long it may use BioTrack, the phone app and the AI assistant. */
export const CompanyDialog: React.FC<{
  /** null: closed; "new": add a company; a company: edit it. */
  company: CompanyItem | "new" | null;
  onClose: () => void;
  onSaved: () => void;
}> = ({ company, onClose, onSaved }) => {
  const editing = company && company !== "new" ? company : null;
  const [form, setForm] = useState(EMPTY);
  const change = (patch: Partial<typeof EMPTY>) => setForm((f) => ({ ...f, ...patch }));

  useEffect(() => {
    if (company) setForm(company === "new" ? EMPTY : toForm(company));
  }, [company]);

  const save = useMutation({
    mutationFn: async () => {
      const settings: CompanySettings = {
        name: form.name.trim(),
        defaultTimezone: form.defaultTimezone,
        maxBranches: numberOrNone(form.maxBranches),
        maxEmployees: numberOrNone(form.maxEmployees),
        maxDevices: numberOrNone(form.maxDevices),
        price: numberOrNone(form.price),
        currency: form.currency.trim().toUpperCase() || "AED",
        validUntil: form.validUntil || null,
        assistantEnabled: form.assistantEnabled,
        mobileAppEnabled: form.mobileAppEnabled,
      };
      if (editing) return (await superAdminApi.updateCompany(editing.id, settings)).message;
      await superAdminApi.createCompany({ ...settings, firstAdminEmail: form.adminEmail.trim(), firstAdminPassword: form.adminPassword });
      return `Company created. Its administrator signs in with ${form.adminEmail.trim()}.`;
    },
    onSuccess: (message) => {
      toast.success(message);
      onSaved();
      onClose();
    },
    onError: (err) => toast.error(errorMessage(err, "Could not save the company.")),
  });

  // A company's own time zone stays pickable even when it is not in the short list.
  const zones = TIME_ZONES.includes(form.defaultTimezone) ? TIME_ZONES : [form.defaultTimezone, ...TIME_ZONES];
  const limit = (key: "maxBranches" | "maxEmployees" | "maxDevices", label: string) => (
    <Input id={`company-${key}`} label={label} type="number" min={1} step={1} placeholder="No limit" value={form[key]} onChange={(e) => change({ [key]: e.target.value })} />
  );

  return (
    <FormDialog
      open={company !== null}
      onOpenChange={(open) => !open && onClose()}
      size="md"
      title={editing ? `Edit ${editing.name}` : "Add company"}
      description={editing ? "Changes apply as soon as you save." : "Creates the company with its default rules and first administrator."}
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
      submitLabel={editing ? "Save" : "Add company"}
      loadingLabel="Saving..."
      isLoading={save.isPending}
    >
      <div className="space-y-4">
        <Input id="company-name" label="Company name" value={form.name} maxLength={200} onChange={(e) => change({ name: e.target.value })} placeholder="e.g. Acme Trading" required />
        <Select id="company-timezone" label="Time zone" value={form.defaultTimezone} onChange={(e) => change({ defaultTimezone: e.target.value })}>
          {zones.map((zone) => (
            <option key={zone} value={zone}>
              {zone}
            </option>
          ))}
        </Select>

        <div>
          <p className="mb-2 text-sm font-semibold text-ink">Limits</p>
          <div className="grid grid-cols-3 gap-3">
            {limit("maxBranches", "Branches")}
            {limit("maxEmployees", "Employees")}
            {limit("maxDevices", "Devices")}
          </div>
          <p className="mt-1.5 text-xs text-ink-3">Leave a box empty for no limit.</p>
        </div>

        <div>
          <p className="mb-2 text-sm font-semibold text-ink">Payment and validity</p>
          <div className="grid grid-cols-3 gap-3">
            <Input id="company-price" label="Price (optional)" type="number" min={0} step="0.01" value={form.price} onChange={(e) => change({ price: e.target.value })} />
            <Input id="company-currency" label="Currency" maxLength={3} value={form.currency} onChange={(e) => change({ currency: e.target.value.toUpperCase() })} />
            <FormField label="Valid until" htmlFor="company-valid-until">
              <DatePicker id="company-valid-until" value={form.validUntil} min={localToday()} clearable placeholder="No end date" onChange={(validUntil) => change({ validUntil })} />
            </FormField>
          </div>
          <p className="mt-1.5 text-xs text-ink-3">The company is suspended the day after this date. Empty: it never ends.</p>
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-line pt-4">
          <label htmlFor="company-mobile-app" className="text-sm font-semibold text-ink">
            Phone app
            <span className="block text-xs font-normal text-ink-3">
              Staff can sign in on the phone app and, where the company's rules allow, punch from it with their location. Off: the company sees no app features.
            </span>
          </label>
          <Switch id="company-mobile-app" checked={form.mobileAppEnabled} onCheckedChange={(mobileAppEnabled) => change({ mobileAppEnabled })} />
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-line pt-4">
          <label htmlFor="company-assistant" className="text-sm font-semibold text-ink">
            AI assistant
            <span className="block text-xs font-normal text-ink-3">
              Questions and the data needed to answer them, such as employee names and attendance, are sent to an outside AI service. Switch it on only if the company agrees.
            </span>
          </label>
          <Switch id="company-assistant" checked={form.assistantEnabled} onCheckedChange={(assistantEnabled) => change({ assistantEnabled })} />
        </div>

        {!editing && (
          <div className="space-y-3 border-t border-line pt-4">
            <p className="text-sm font-semibold text-ink">First administrator</p>
            <Input id="company-admin-email" label="Email" type="email" value={form.adminEmail} onChange={(e) => change({ adminEmail: e.target.value })} placeholder="admin@company.com" required />
            <Input id="company-admin-password" label="Starter password" type="text" autoComplete="off" value={form.adminPassword} onChange={(e) => change({ adminPassword: e.target.value })} helperText={PASSWORD_HINT} required />
          </div>
        )}
      </div>
    </FormDialog>
  );
};
