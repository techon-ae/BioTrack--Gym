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
import type { ConnectionMode, DevicePayload, DeviceType } from "../services/devices.service";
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dark={false} className="max-w-md">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit Device" : "Add Device (Area D)"}</DialogTitle>
          <DialogDescription>
            Serial number must be unique across the platform. Device name must be unique within your
            organization.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4 pt-2">
          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              Device Name *
            </label>
            <Input
              value={deviceData.name}
              onChange={(e) => onDataChange({ ...deviceData, name: e.target.value })}
              placeholder="e.g. Main Entrance Terminal"
              required
              minLength={2}
              maxLength={150}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Serial Number *
              </label>
              <Input
                value={deviceData.serialNumber}
                onChange={(e) => onDataChange({ ...deviceData, serialNumber: e.target.value })}
                placeholder="e.g. ZK-A1B2C3D4E5"
                className="font-mono"
                required
                maxLength={100}
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Device IP *
              </label>
              <Input
                value={deviceData.ipAddress}
                onChange={(e) => onDataChange({ ...deviceData, ipAddress: e.target.value })}
                placeholder="192.168.1.201"
                className="font-mono"
                required
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">Branch *</label>
            <select
              value={deviceData.branchId}
              onChange={(e) => onDataChange({ ...deviceData, branchId: e.target.value })}
              className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-xs rounded-lg px-3 py-2 font-medium"
              required
            >
              <option value="">Select branch...</option>
              {activeBranches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              Device Type *
            </label>
            <div className="grid grid-cols-3 gap-2">
              {TYPE_OPTIONS.map((opt) => {
                const selected = deviceData.deviceType === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onDataChange({ ...deviceData, deviceType: opt.value })}
                    className={`text-left rounded-lg border px-2.5 py-2 transition-colors ${
                      selected
                        ? "border-blue-500 bg-blue-50 ring-1 ring-blue-500/30"
                        : "border-slate-200 bg-white hover:bg-slate-50"
                    }`}
                  >
                    <span
                      className={`block text-xs font-bold ${
                        selected ? "text-blue-700" : "text-slate-800"
                      }`}
                    >
                      {opt.label}
                    </span>
                    <span className="block text-[10px] text-slate-500 leading-tight mt-0.5">
                      {opt.hint}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              How are punches collected? *
            </label>
            <div className="grid grid-cols-2 gap-2">
              {MODE_OPTIONS.map((opt) => {
                const selected = deviceData.connectionMode === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onDataChange({ ...deviceData, connectionMode: opt.value })}
                    className={`text-left rounded-lg border px-2.5 py-2 transition-colors ${
                      selected
                        ? "border-blue-500 bg-blue-50 ring-1 ring-blue-500/30"
                        : "border-slate-200 bg-white hover:bg-slate-50"
                    }`}
                  >
                    <span className={`block text-xs font-bold ${selected ? "text-blue-700" : "text-slate-800"}`}>
                      {opt.label}
                    </span>
                    <span className="block text-[10px] text-slate-500 leading-tight mt-0.5">{opt.hint}</span>
                  </button>
                );
              })}
            </div>
            {deviceData.connectionMode === "PULL" && (
              <div className="mt-2">
                <label className="text-xs font-semibold text-slate-700 block mb-1">Device port</label>
                <Input
                  type="number"
                  min={1}
                  max={65535}
                  value={deviceData.port}
                  onChange={(e) => onDataChange({ ...deviceData, port: Number(e.target.value) || 4370 })}
                  className="font-mono"
                />
                <p className="text-[10px] text-slate-500 mt-1">
                  The server must be able to reach this IP and port (VPN or public IP).
                </p>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <Button variant="outline" size="sm" type="button" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" type="submit" disabled={isLoading}>
              {isLoading
                ? isEdit
                  ? "Saving..."
                  : "Adding Device..."
                : isEdit
                ? "Save Changes"
                : "Add Device"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};
