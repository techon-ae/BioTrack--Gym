import React from "react";
import { FormDialog, FormField, FormSection, Input, Select, ToggleGroup, ToggleGroupItem } from "@biometric/ui";
import type { DeviceBrand, DevicePayload } from "../services/devices.service";
import type { BranchItem } from "../../organization/services/organization.service";

interface DeviceFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "create" | "edit";
  deviceData: DevicePayload;
  onDataChange: (data: DevicePayload) => void;
  branchesList: BranchItem[];
  onSubmit: (e: React.FormEvent) => void;
  isLoading: boolean;
}

export const DeviceFormModal: React.FC<DeviceFormModalProps> = ({
  open,
  onOpenChange,
  mode,
  deviceData,
  onDataChange,
  branchesList,
  onSubmit,
  isLoading,
}) => {
  const isEdit = mode === "edit";
  const activeBranches = branchesList.filter((b) => b.isActive);
  const set = (patch: Partial<DevicePayload>) => onDataChange({ ...deviceData, ...patch });

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title={isEdit ? "Edit device" : "Add device"}
      description="The serial number is printed on the device. Give each device a name your team will recognise."
      onSubmit={onSubmit}
      submitLabel={isEdit ? "Save changes" : "Add device"}
      loadingLabel={isEdit ? "Saving..." : "Adding..."}
      isLoading={isLoading}
    >
      <FormSection title="Device">
        <div className="sm:col-span-2">
          <FormField label="Device Name" htmlFor="device-name" required>
            <Input
              id="device-name"
              value={deviceData.name}
              onChange={(e) => set({ name: e.target.value })}
              placeholder="e.g. Main Entrance Terminal"
              required
              minLength={2}
              maxLength={150}
            />
          </FormField>
        </div>
        <FormField label="Serial Number" htmlFor="device-serial" required>
          <Input
            id="device-serial"
            value={deviceData.serialNumber}
            onChange={(e) => set({ serialNumber: e.target.value })}
            placeholder="e.g. ZK-A1B2C3D4E5"
            className="font-mono"
            required
            maxLength={100}
          />
        </FormField>
        {deviceData.connectionMode === "PULL" && (
          <FormField label="Device IP" htmlFor="device-ip" required hint="The server connects to this address.">
            <Input id="device-ip" value={deviceData.ipAddress ?? ""} onChange={(e) => set({ ipAddress: e.target.value })} placeholder="192.168.1.201" className="font-mono" required />
          </FormField>
        )}
        <Select label="Branch *" value={deviceData.branchId} required onChange={(e) => set({ branchId: e.target.value })}>
          <option value="">Select branch...</option>
          {activeBranches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </Select>
      </FormSection>

      <FormSection title="Connection" columns={1}>
        {(
          <FormField label="Terminal brand" htmlFor="device-brand" hint={deviceData.brand === "TIMMY" ? "Face terminals with a web page (AI Biometric Device Management System)." : "ZKTeco terminals (fingerprint, face and card readers)."}>
            <Select
              id="device-brand"
              value={deviceData.brand}
              onChange={(e) => {
                const brand = e.target.value as DeviceBrand;
                // Each family has its own usual port; keep a port the person typed themselves.
                const usual = deviceData.port === 4370 || deviceData.port === 80;
                set({ brand, ...(usual && { port: brand === "TIMMY" ? 80 : 4370 }) });
              }}
            >
              <option value="ZKTECO">ZKTeco</option>
              <option value="TIMMY">Timmy (AI Biometric)</option>
            </Select>
          </FormField>
        )}
        {deviceData.connectionMode === "PUSH" && (
          <div className="space-y-2 rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
            <p className="font-semibold text-slate-700">
              {deviceData.brand === "TIMMY" ? "How to connect a Timmy terminal" : "How to connect a ZKTeco terminal"}
            </p>
            {deviceData.brand === "TIMMY" ? (
              <ol className="list-decimal space-y-1 pl-4">
                <li>Open the terminal's web page, then System &gt; Device setup.</li>
                <li>Turn on Server Req and Use domainNm.</li>
                <li>Set DomainNm to your server's device address (ask your administrator), SerPortNo to 80 and Heartbeat to 3.</li>
                <li>Save and restart the terminal.</li>
              </ol>
            ) : (
              <ol className="list-decimal space-y-1 pl-4">
                <li>On the terminal, open Menu &gt; Comm. &gt; Cloud Server Setting.</li>
                <li>Enter your server's device address as Server Address and 80 as Server Port. Turn on the domain name option.</li>
                <li>Save and restart the terminal.</li>
              </ol>
            )}
            <p>
              Enter the serial number above exactly as printed on the terminal. Only registered terminals are accepted. People and punches
              sync by themselves. A person is removed from the terminal only when you delete them in the app, or after their last working day.
            </p>
          </div>
        )}
        {deviceData.connectionMode === "PULL" && deviceData.brand === "TIMMY" && (
          <FormField
            label="Device web password"
            htmlFor="device-password"
            required={!isEdit}
            hint={isEdit ? "Leave empty to keep the saved password. The server only reads punches; it never deletes anything on the device." : "The admin password of the device's web page. The server only reads punches; it never deletes anything on the device."}
          >
            <Input
              id="device-password"
              type="password"
              autoComplete="new-password"
              value={deviceData.devicePassword}
              onChange={(e) => set({ devicePassword: e.target.value })}
              required={!isEdit}
              maxLength={100}
            />
          </FormField>
        )}
        {deviceData.connectionMode === "PULL" && (
          <FormField label="Device port" htmlFor="device-port" hint="The server must be able to reach this IP and port (VPN or public IP).">
            <Input
              id="device-port"
              type="number"
              min={1}
              max={65535}
              value={deviceData.port}
              onChange={(e) => set({ port: Number(e.target.value) || 4370 })}
              className="font-mono"
            />
          </FormField>
        )}
        {(
          <FormField
            label="Sync data from this device"
            hint={
              deviceData.importUsers
                ? "Everything the device holds is brought in: its people (added as employees in the Unassigned department when they are new), their punches and the punch history."
                : "Nothing is brought in from this device: no people and no punches are saved. Use this for a device you only want to send employees to."
            }
          >
            <ToggleGroup
              type="single"
              variant="segmented"
              value={deviceData.importUsers ? "yes" : "no"}
              onValueChange={(v) => v && set({ importUsers: v === "yes" })}
            >
              <ToggleGroupItem value="yes">Sync</ToggleGroupItem>
              <ToggleGroupItem value="no">Do not sync</ToggleGroupItem>
            </ToggleGroup>
          </FormField>
        )}
      </FormSection>
    </FormDialog>
  );
};
