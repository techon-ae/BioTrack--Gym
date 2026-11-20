import React from "react";
import { FormDialog, FormField, FormSection, Input, Select, ToggleGroup, ToggleGroupItem } from "@biometric/ui";
import type { ConnectionMode, DeviceBrand, DevicePayload, DeviceType } from "../services/devices.service";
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

const MODE_OPTIONS: { value: ConnectionMode; label: string; hint: string }[] = [
  { value: "PUSH", label: "Device sends to server", hint: "Recommended. Works behind any router" },
  { value: "PULL", label: "Server reads the device", hint: "Needs a reachable IP and port" },
];

const TYPE_OPTIONS: { value: DeviceType; label: string; hint: string }[] = [
  { value: "REGISTRATION", label: "Registration", hint: "Enroll employee biometrics" },
  { value: "ATTENDANCE", label: "Attendance", hint: "Record clock-in / out punches" },
  { value: "BOTH", label: "Both", hint: "Enrollment and punches" },
];

interface ChoiceCardsProps<T extends string> {
  options: { value: T; label: string; hint: string }[];
  value: T;
  onChange: (value: T) => void;
}

/** A row of selectable cards for a small fixed choice (device type, how punches are collected). */
function ChoiceCards<T extends string>({ options, value, onChange }: ChoiceCardsProps<T>) {
  return (
    <div className={`grid gap-2 ${options.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
      {options.map((opt) => {
        const selected = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`text-left rounded-lg border px-2.5 py-2 transition-colors ${
              selected ? "border-blue-500 bg-blue-50 ring-1 ring-blue-500/30" : "border-slate-200 bg-white hover:bg-slate-50"
            }`}
          >
            <span className={`block text-xs font-bold ${selected ? "text-blue-700" : "text-slate-800"}`}>{opt.label}</span>
            <span className="block text-[10px] text-slate-500 leading-tight mt-0.5">{opt.hint}</span>
          </button>
        );
      })}
    </div>
  );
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
  // Only terminals the server reads (ZKTeco, Timmy) or a Timmy that connects over WebSocket send their people.
  const showImport = deviceData.connectionMode === "PULL" || deviceData.brand === "TIMMY";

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
        <div className="sm:col-span-2">
          <Select label="Branch *" value={deviceData.branchId} required onChange={(e) => set({ branchId: e.target.value })}>
            <option value="">Select branch...</option>
            {activeBranches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
        </div>
      </FormSection>

      <FormSection title="Role" columns={1}>
        <FormField label="Device Type" required>
          <ChoiceCards options={TYPE_OPTIONS} value={deviceData.deviceType} onChange={(deviceType) => set({ deviceType })} />
        </FormField>
      </FormSection>

      <FormSection title="Punch collection" columns={1}>
        <FormField label="How are punches collected?" required>
          <ChoiceCards options={MODE_OPTIONS} value={deviceData.connectionMode} onChange={(connectionMode) => set({ connectionMode })} />
        </FormField>
        {(
          <FormField label="Device type" htmlFor="device-brand" hint="Timmy: the AI Biometric Device Management System (face terminals with a web page).">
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
        {deviceData.connectionMode === "PUSH" && deviceData.brand === "TIMMY" && (
          <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
            The device connects to this server over WebSocket. On the device, set the server address to this server and port 7788, and use the serial number above exactly as printed on the device. Only registered devices are accepted, and nothing is ever deleted on the device.
          </p>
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
        {showImport && (
          <FormField
            label="People enrolled on this device"
            hint={
              deviceData.importUsers
                ? "Someone enrolled on the device who is not an employee yet is added as an employee in the Unassigned department."
                : "Not added as employees. Their punches are still kept, without a name, until HR adds them."
            }
          >
            <ToggleGroup
              type="single"
              variant="segmented"
              value={deviceData.importUsers ? "yes" : "no"}
              onValueChange={(v) => v && set({ importUsers: v === "yes" })}
            >
              <ToggleGroupItem value="yes">Add as employees</ToggleGroupItem>
              <ToggleGroupItem value="no">Do not add</ToggleGroupItem>
            </ToggleGroup>
          </FormField>
        )}
      </FormSection>
    </FormDialog>
  );
};
