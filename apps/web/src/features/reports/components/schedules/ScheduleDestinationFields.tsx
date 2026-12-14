import React from "react";
import { Input, Select, Switch } from "@biometric/ui";
import { DEFAULT_PORT } from "@biometric/shared";
import type { ScheduleForm } from "../../lib/schedule-form";
import { tr } from "@/i18n";

/** Where the file goes: email addresses, or an FTP or SFTP server. */
export const ScheduleDestinationFields: React.FC<{
  form: ScheduleForm;
  onChange: (patch: Partial<ScheduleForm>) => void;
  emailAvailable: boolean;
  /** A password is already saved for this schedule. */
  hasPassword: boolean;
}> = ({ form, onChange, emailAvailable, hasPassword }) => (
  <div className="space-y-3">
    <Select
      id="schedule-destination"
      label={tr("Send by")}
      value={form.destination}
      onChange={(e) => onChange({ destination: e.target.value as ScheduleForm["destination"], port: "" })}
    >
      <option value="EMAIL">{tr("Email")}</option>
      <option value="SFTP">{tr("SFTP server")}</option>
      <option value="FTP">{tr("FTP server")}</option>
    </Select>

    {form.destination === "EMAIL" ? (
      <>
        <Input
          id="schedule-emails"
          label={tr("Email addresses")}
          value={form.emails}
          onChange={(e) => onChange({ emails: e.target.value })}
          placeholder={tr("hr@company.com, manager@company.com")}
          helperText={tr("Separate several addresses with a comma.")}
          required
        />
        {!emailAvailable && (
          <p role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
            {tr("Email is not set up on this server (SMTP_HOST and SMTP_FROM). Sending will fail until it is.")}
          </p>
        )}
      </>
    ) : (
      <>
        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-2">
            <Input id="schedule-host" label={tr("Server")} value={form.host} onChange={(e) => onChange({ host: e.target.value })} placeholder={tr("files.company.com")} required />
          </div>
          <Input
            id="schedule-port"
            label={tr("Port")}
            type="number"
            min={1}
            max={65535}
            value={form.port}
            onChange={(e) => onChange({ port: e.target.value })}
            placeholder={String(DEFAULT_PORT[form.destination])}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input id="schedule-user" label={tr("Username")} autoComplete="off" value={form.username} onChange={(e) => onChange({ username: e.target.value })} required />
          <Input
            id="schedule-password"
            label={tr("Password")}
            type="password"
            autoComplete="new-password"
            value={form.password}
            onChange={(e) => onChange({ password: e.target.value })}
            placeholder={hasPassword ? tr("Saved. Type to replace") : ""}
            required={!hasPassword}
          />
        </div>
        <Input
          id="schedule-directory"
          label={tr("Folder (optional)")}
          value={form.directory}
          onChange={(e) => onChange({ directory: e.target.value })}
          placeholder={tr("/reports")}
          helperText={form.destination === "SFTP" ? tr("The folder must already exist.") : tr("Created if it does not exist.")}
        />
        {form.destination === "FTP" && (
          <div className="flex items-start justify-between gap-4">
            <div>
              <label htmlFor="schedule-ftps" className="text-sm font-semibold text-ink">
                {tr("Encrypted (FTPS)")}
              </label>
              <p className="text-xs text-ink-2">
                {form.ftpSecure
                  ? tr("The password and the report are encrypted on the way.")
                  : tr("Off: the password and the report travel as plain text. Prefer SFTP.")}
              </p>
            </div>
            <Switch id="schedule-ftps" checked={form.ftpSecure} onCheckedChange={(v) => onChange({ ftpSecure: v })} />
          </div>
        )}
      </>
    )}
  </div>
);
