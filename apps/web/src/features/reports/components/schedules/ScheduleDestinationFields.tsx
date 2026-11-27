import React from "react";
import { Input, Select, Switch } from "@biometric/ui";
import { DEFAULT_PORT } from "@biometric/shared";
import type { ScheduleForm } from "../../lib/schedule-form";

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
      label="Send by"
      value={form.destination}
      onChange={(e) => onChange({ destination: e.target.value as ScheduleForm["destination"], port: "" })}
    >
      <option value="EMAIL">Email</option>
      <option value="SFTP">SFTP server</option>
      <option value="FTP">FTP server</option>
    </Select>

    {form.destination === "EMAIL" ? (
      <>
        <Input
          id="schedule-emails"
          label="Email addresses"
          value={form.emails}
          onChange={(e) => onChange({ emails: e.target.value })}
          placeholder="hr@company.com, manager@company.com"
          helperText="Separate several addresses with a comma."
          required
        />
        {!emailAvailable && (
          <p role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
            Email is not set up on this server (SMTP_HOST and SMTP_FROM). Sending will fail until it is.
          </p>
        )}
      </>
    ) : (
      <>
        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-2">
            <Input id="schedule-host" label="Server" value={form.host} onChange={(e) => onChange({ host: e.target.value })} placeholder="files.company.com" required />
          </div>
          <Input
            id="schedule-port"
            label="Port"
            type="number"
            min={1}
            max={65535}
            value={form.port}
            onChange={(e) => onChange({ port: e.target.value })}
            placeholder={String(DEFAULT_PORT[form.destination])}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input id="schedule-user" label="Username" autoComplete="off" value={form.username} onChange={(e) => onChange({ username: e.target.value })} required />
          <Input
            id="schedule-password"
            label="Password"
            type="password"
            autoComplete="new-password"
            value={form.password}
            onChange={(e) => onChange({ password: e.target.value })}
            placeholder={hasPassword ? "Saved. Type to replace" : ""}
            required={!hasPassword}
          />
        </div>
        <Input
          id="schedule-directory"
          label="Folder (optional)"
          value={form.directory}
          onChange={(e) => onChange({ directory: e.target.value })}
          placeholder="/reports"
          helperText={form.destination === "SFTP" ? "The folder must already exist." : "Created if it does not exist."}
        />
        {form.destination === "FTP" && (
          <div className="flex items-start justify-between gap-4">
            <div>
              <label htmlFor="schedule-ftps" className="text-sm font-semibold text-ink">
                Encrypted (FTPS)
              </label>
              <p className="text-xs text-ink-2">
                {form.ftpSecure
                  ? "The password and the report are encrypted on the way."
                  : "Off: the password and the report travel as plain text. Prefer SFTP."}
              </p>
            </div>
            <Switch id="schedule-ftps" checked={form.ftpSecure} onCheckedChange={(v) => onChange({ ftpSecure: v })} />
          </div>
        )}
      </>
    )}
  </div>
);
